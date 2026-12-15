"""Concurrent network, HTTP, and live TLS monitoring campaign.

Refactors the user's `network_monitor` script to consume `crtsh_scanner` ODKN
primitives (`dnslookup`, `ipguide`, `ping`, `site-meta`, `tls-audit`) in parallel
and append structured records to `warehouse/network_metrics/` and `warehouse/tls_audit/`.
"""

from __future__ import annotations

import datetime
from concurrent.futures import ThreadPoolExecutor, as_completed
from typing import Any

from observatory.odkn_runner import ODKNToolRunner
from observatory.storage import Warehouse


def _first_ok(rows: list[dict[str, str]]) -> dict[str, str]:
    for r in rows:
        if r.get("ok") == "True":
            return r
    return rows[0] if rows else {}


def monitor_single_host(runner: ODKNToolRunner, host: str) -> tuple[dict[str, Any], dict[str, Any] | None]:
    now_iso = datetime.datetime.now(datetime.timezone.utc).isoformat()

    # 1. DNS A lookup
    ip = ""
    try:
        dns_row = _first_ok(runner.run_csv("datasets/dnslookup", {"target": host, "record_type": "A"}))
        if dns_row.get("ok") == "True" and dns_row.get("raw_output"):
            ip = dns_row["raw_output"].splitlines()[0].strip()
    except Exception:
        pass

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

    # 3. ICMP Ping
    ping_avg: float = -1.0
    ping_ok = False
    try:
        p = _first_ok(runner.run_csv("datasets/ping", {"target": host}))
        if p.get("ok") == "True" and p.get("ping_avg"):
            ping_avg = float(p["ping_avg"])
            ping_ok = True
    except Exception:
        pass

    # 4. Site metadata (HTTP status, server, title, security headers)
    http_status, server, title, final_url = 0, "", "", ""
    http_ok = False
    try:
        meta = _first_ok(runner.run_csv("datasets/site-meta", {"target": f"https://{host}"}))
        if meta.get("ok") == "True":
            http_ok = True
            http_status = int(meta.get("meta_http_status") or 0)
            server = meta.get("meta_server", "")
            title = meta.get("meta_title", "")
            final_url = meta.get("meta_final_url", "")
    except Exception:
        pass

    # 5. Live TLS inspection (including expired/self-signed)
    tls_row_out: dict[str, Any] | None = None
    ssl_expiry, ssl_issuer, tls_version = "", "", ""
    tls_cert_valid = False
    try:
        t = _first_ok(runner.run_csv("datasets/tls-audit", {"target": host}))
        if t.get("ok") == "True":
            ssl_expiry = t.get("tls_not_after", "")
            ssl_issuer = t.get("tls_issuer", "")
            tls_version = t.get("tls_version", "")
            tls_cert_valid = t.get("tls_cert_valid") == "True"
            tls_row_out = {
                "timestamp": now_iso,
                "domain": host,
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
) -> dict[str, int]:
    metrics_rows: list[dict[str, Any]] = []
    tls_rows: list[dict[str, Any]] = []

    with ThreadPoolExecutor(max_workers=max(1, max_workers)) as pool:
        futures = {pool.submit(monitor_single_host, runner, host): host for host in domains}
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
