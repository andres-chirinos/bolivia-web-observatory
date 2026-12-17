"""Concurrent network, HTTP, and live TLS monitoring campaign.

Refactors the user's `network_monitor` script to consume `crtsh_scanner` ODKN
primitives (`dnslookup`, `ipguide`, `ping`, `site-meta`, `tls-audit`) in parallel
and append structured records to `warehouse/network_metrics/` and `warehouse/tls_audit/`.

Supports wildcard prefix fallback (`www.`, `web.`, `portal.`, `inicio.`) and
whitelist `preferred_host` overrides when a Bolivian domain serves its web
portal on a subdomain instead of the bare apex domain.
"""

from __future__ import annotations

import datetime
import ipaddress
from concurrent.futures import ThreadPoolExecutor, as_completed
from typing import Any

from observatory.config import HostResolutionConfig, WhitelistConfig
from observatory.odkn_runner import ODKNToolRunner
from observatory.storage import Warehouse


def _first_ok(rows: list[dict[str, str]]) -> dict[str, str]:
    for r in rows:
        if r.get("ok") == "True":
            return r
    return rows[0] if rows else {}


def _extract_valid_ip(raw_output: str) -> str:
    """Extract first valid IPv4/IPv6 address from dnslookup output (ignores CNAMEs and dig error lines)."""
    for line in (raw_output or "").splitlines():
        token = line.strip()
        if not token or token.startswith(";"):
            continue
        try:
            ipaddress.ip_address(token)
            return token
        except ValueError:
            continue
    return ""


def _probe_site_meta(
    runner: ODKNToolRunner,
    cand: str,
    *,
    allow_http_fallback: bool,
) -> tuple[bool, int, str, str, str]:
    schemes = ("https", "http") if allow_http_fallback else ("https",)
    best_fail: tuple[bool, int, str, str, str] | None = None
    for scheme in schemes:
        try:
            meta = _first_ok(runner.run_csv("datasets/site-meta", {"target": f"{scheme}://{cand}"}))
            if meta.get("ok") == "True":
                status = int(meta.get("meta_http_status") or 0)
                result = (
                    True,
                    status,
                    meta.get("meta_server", ""),
                    meta.get("meta_title", ""),
                    meta.get("meta_final_url", ""),
                )
                if status == 0 or status < 500:
                    return result
                best_fail = best_fail or result
        except Exception:
            continue
    return best_fail or (False, 0, "", "", "")


def monitor_single_host(
    runner: ODKNToolRunner,
    host: str,
    *,
    whitelist: WhitelistConfig | None = None,
    host_resolution: HostResolutionConfig | None = None,
) -> tuple[dict[str, Any], dict[str, Any] | None]:
    now_iso = datetime.datetime.now(datetime.timezone.utc).isoformat()
    wl = whitelist or WhitelistConfig()
    res_cfg = host_resolution or HostResolutionConfig()
    candidates = wl.candidate_hosts(host, res_cfg)

    # 1 & 4. Resolve DNS A + HTTP metadata across preferred_host, apex, and fallback prefixes
    resolved_host = candidates[0] if candidates else host
    ip = ""
    http_status, server, title, final_url = 0, "", "", ""
    http_ok = False

    first_dns: tuple[str, str] | None = None
    best_degraded: tuple[str, str, int, str, str, str] | None = None

    for cand in candidates:
        cand_ip = ""
        try:
            dns_row = _first_ok(runner.run_csv("datasets/dnslookup", {"target": cand, "record_type": "A"}))
            if dns_row.get("ok") == "True" and dns_row.get("raw_output"):
                cand_ip = _extract_valid_ip(dns_row["raw_output"])
        except Exception:
            cand_ip = ""

        if not cand_ip:
            continue

        if first_dns is None:
            first_dns = (cand, cand_ip)

        ok, status, srv, ttl, f_url = _probe_site_meta(
            runner,
            cand,
            allow_http_fallback=res_cfg.allow_http_fallback,
        )
        if ok and (status == 0 or status < 500):
            resolved_host = cand
            ip = cand_ip
            http_ok = True
            http_status = status
            server = srv
            title = ttl
            final_url = f_url
            break
        if ok and best_degraded is None:
            best_degraded = (cand, cand_ip, status, srv, ttl, f_url)

    if not http_ok:
        if best_degraded is not None:
            resolved_host, ip, http_status, server, title, final_url = best_degraded
            http_ok = True
        elif first_dns is not None:
            resolved_host, ip = first_dns

    dns_active = bool(ip)

    # 2. IP / ASN enrichment via ip.guide (HTTPS)
    asn, org, country, city, cidr = "", "", "", "", ""
    if ip:
        try:
            ipg = _first_ok(runner.run_csv("datasets/ipguide", {"target": ip}))
            if ipg.get("ok") == "True":
                asn = ipg.get("ipg_network_autonomous_system_asn", "")
                org = ipg.get("ipg_network_autonomous_system_organization", "") or ipg.get(
                    "ipg_network_autonomous_system_name", ""
                )
                country = ipg.get("ipg_location_country", "")
                city = ipg.get("ipg_location_city", "")
                cidr = ipg.get("ipg_network_cidr", "")
        except Exception:
            pass

    # 3. ICMP Ping against effective host (only when DNS resolves)
    ping_avg: float = -1.0
    ping_ok = False
    if dns_active:
        try:
            p = _first_ok(runner.run_csv("datasets/ping", {"target": resolved_host}))
            if p.get("ok") == "True" and p.get("ping_avg"):
                ping_avg = float(p["ping_avg"])
                ping_ok = True
        except Exception:
            pass

    # 5. Live TLS inspection against effective host (only when DNS resolves)
    tls_row_out: dict[str, Any] | None = None
    ssl_expiry, ssl_issuer, tls_version = "", "", ""
    tls_cert_valid = False
    if dns_active:
        try:
            t = _first_ok(runner.run_csv("datasets/tls-audit", {"target": resolved_host}))
            if t.get("ok") == "True":
                ssl_expiry = t.get("tls_not_after", "")
                ssl_issuer = t.get("tls_issuer", "")
                tls_version = t.get("tls_version", "")
                tls_cert_valid = t.get("tls_cert_valid") == "True"
                tls_row_out = {
                    "timestamp": now_iso,
                    "domain": host,
                    "resolved_host": resolved_host,
                    "tls_version": tls_version,
                    "tls_cipher": t.get("tls_cipher", ""),
                    "tls_cert_valid": tls_cert_valid,
                    "tls_validation_error": t.get("tls_validation_error", ""),
                    "tls_subject_cn": t.get("tls_subject_cn", ""),
                    "tls_issuer": ssl_issuer,
                    "tls_not_before": t.get("tls_not_before", ""),
                    "tls_not_after": ssl_expiry,
                    "tls_days_to_expiry": int(t["tls_days_to_expiry"]) if t.get("tls_days_to_expiry") else None,
                    "tls_san_count": int(t["tls_san_count"]) if t.get("tls_san_count") else 0,
                }
        except Exception:
            pass

    metric_row = {
        "timestamp": now_iso,
        "domain": host,
        "resolved_host": resolved_host,
        "dns_active": dns_active,
        "is_active": bool(ping_ok or http_ok),
        "ip": ip,
        "cidr": cidr,
        "asn": asn,
        "org": org,
        "country": country,
        "city": city,
        "ping_ms": ping_avg,
        "http_status": http_status,
        "final_url": final_url,
        "server": server,
        "title": title,
        "tls_version": tls_version,
        "tls_cert_valid": tls_cert_valid,
        "ssl_expiry": ssl_expiry,
        "ssl_issuer": ssl_issuer,
    }
    return metric_row, tls_row_out


def run_monitor(
    runner: ODKNToolRunner,
    warehouse: Warehouse,
    *,
    domains: list[str],
    max_workers: int = 10,
    whitelist: WhitelistConfig | None = None,
    host_resolution: HostResolutionConfig | None = None,
) -> dict[str, int]:
    metrics_rows: list[dict[str, Any]] = []
    tls_rows: list[dict[str, Any]] = []

    with ThreadPoolExecutor(max_workers=max(1, max_workers)) as pool:
        futures = {
            pool.submit(
                monitor_single_host,
                runner,
                host,
                whitelist=whitelist,
                host_resolution=host_resolution,
            ): host
            for host in domains
        }
        for fut in as_completed(futures):
            try:
                m_row, t_row = fut.result()
                metrics_rows.append(m_row)
                if t_row is not None:
                    tls_rows.append(t_row)
            except Exception:
                continue

    warehouse.append_rows("network_metrics", metrics_rows)
    warehouse.append_rows("tls_audit", tls_rows)
    return {
        "hosts_checked": len(metrics_rows),
        "tls_audited": len(tls_rows),
    }
