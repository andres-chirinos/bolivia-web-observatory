"""Discovery campaign: seed keywords/domains -> NIC.BO WHOIS + crt.sh (db/web) -> domains_catalog."""

from __future__ import annotations

import datetime
import re
from typing import Any

from observatory.odkn_runner import ODKNToolRunner
from observatory.storage import Warehouse

_HOSTNAME_RE = re.compile(
    r"^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$"
)

# Infrastructure-only or duplicate labels excluded from active web monitoring seeds
_NOISE_PREFIXES = (
    "www.",
    "www1.",
    "www2.",
    "autodiscover.",
    "cpanel.",
    "cpcalendars.",
    "cpcontacts.",
    "webdisk.",
    "whm.",
    "ftp.",
    "smtp.",
    "pop.",
    "pop3.",
    "imap.",
    "mail.",
    "webmail.",
    "owa.",
    "mx.",
    "mx1.",
    "mx2.",
    "ns.",
    "ns1.",
    "ns2.",
    "ns3.",
    "ns4.",
    "dns.",
    "dns1.",
    "dns2.",
    "dev.",
    "test.",
    "testing.",
    "staging.",
    "beta.",
    "pre-",
    "lyncdiscover.",
    "dialin.",
    "sip.",
    "lsrp.",
    "localhost.",
)

# Public second-level .bo zones that should not be queried as a single wildcard root in crt.sh
_PUBLIC_BO_ZONES = {"bo", "gob.bo", "edu.bo", "com.bo", "org.bo", "net.bo", "mil.bo", "int.bo"}


def _is_valid_hostname(name: str) -> bool:
    return bool(name and len(name) <= 253 and _HOSTNAME_RE.match(name))


def _is_registered_whois(row: dict[str, Any]) -> bool:
    estado = str(row.get("whois_estado") or "").strip().lower()
    if not estado:
        return True
    if "libre" in estado or "disponible" in estado:
        return False
    return True


def _is_web_monitor_candidate(domain: str) -> bool:
    if not domain.endswith(".bo"):
        return False
    if any(domain.startswith(p) for p in _NOISE_PREFIXES):
        return False
    # Skip overly deep internal hostnames (e.g. a.b.c.d.umsa.bo) for active HTTP monitoring
    if domain.count(".") > 3:
        return False
    return True


def has_active_dns(domain: str) -> bool:
    """Return True if `domain` or `www.<domain>` currently resolves to an IP address in DNS."""
    import socket

    clean = domain.strip().lower().rstrip(".")
    targets = [clean] if clean.startswith("www.") else [clean, f"www.{clean}"]
    for host in targets:
        try:
            infos = socket.getaddrinfo(host, None, type=socket.SOCK_STREAM)
            if infos:
                return True
        except OSError:
            continue
    return False


def run_discovery(
    runner: ODKNToolRunner,
    warehouse: Warehouse,
    *,
    seed_domains: list[str],
    nic_keywords: list[str] | None = None,
    crtsh_source: str = "db",
    export_bo_seed_file: Any = None,
    max_per_root: int = 12,
    max_export_domains: int | None = None,
    verify_dns: bool = False,
) -> dict[str, int]:
    from concurrent.futures import ThreadPoolExecutor, as_completed
    from pathlib import Path

    now_iso = datetime.datetime.now(datetime.timezone.utc).isoformat()
    discovered: dict[str, dict[str, Any]] = {}

    def _record(domain: str, source: str, root: str) -> None:
        clean = domain.strip().lower().lstrip("*.").rstrip(".")
        if not _is_valid_hostname(clean):
            return
        if clean not in discovered:
            discovered[clean] = {
                "discovered_at": now_iso,
                "domain": clean,
                "source": source,
                "seed_root": root,
                "is_bo": clean.endswith(".bo"),
            }

    for dom in seed_domains:
        _record(dom, "seed", dom)

    # Optional NIC.BO keyword expansion (only registered domains — ignore "libre para registrarse")
    for kw in nic_keywords or []:
        try:
            rows = runner.run_csv("datasets/whois-bo", {"target": kw}, timeout=60)
        except Exception:
            continue
        for r in rows:
            if r.get("ok") == "True" and r.get("whois_dominio") and _is_registered_whois(r):
                _record(r["whois_dominio"], "whois_bo", kw)

    # Subdomain enumeration via crt.sh (db with error-only fallback to web, bounded concurrency)
    primary_res = "crtsh-db-csv" if crtsh_source == "db" else "crtsh-web-csv"
    fallback_res = "crtsh-web-csv" if crtsh_source == "db" else "crtsh-db-csv"
    seed_set = {d.strip().lower().lstrip("*.").rstrip(".") for d in seed_domains}
    base_roots = sorted(
        {
            d
            for d in seed_set
            if _is_valid_hostname(d) and d.count(".") <= 2 and d not in _PUBLIC_BO_ZONES
        }
    )[:35]

    def _query_crtsh(root: str) -> tuple[str, str, list[dict[str, str]]]:
        used_source = crtsh_source
        errored = False
        rows: list[dict[str, str]] = []
        try:
            rows = runner.run_csv("datasets/crtsh", {"target": root}, resource_id=primary_res, timeout=30)
            if rows and all(r.get("ok") == "False" for r in rows):
                errored = True
        except Exception:
            errored = True
        if errored:
            try:
                rows = runner.run_csv("datasets/crtsh", {"target": root}, resource_id=fallback_res, timeout=30)
                used_source = "web" if crtsh_source == "db" else "db"
            except Exception:
                rows = []
        return root, used_source, rows

    with ThreadPoolExecutor(max_workers=4) as pool:
        futs = [pool.submit(_query_crtsh, root) for root in base_roots]
        for fut in as_completed(futs):
            try:
                root, used_source, rows = fut.result()
            except Exception:
                continue
            for r in rows:
                if r.get("ok") == "True" and r.get("crt_subdomain"):
                    _record(r["crt_subdomain"], f"crtsh_{used_source}", root)

    catalog_rows = list(discovered.values())
    warehouse.append_rows("domains_catalog", catalog_rows)

    bo_domains = sorted(d for d in discovered if d.endswith(".bo"))
    exported_count = len(bo_domains)
    pruned_no_dns = 0
    if export_bo_seed_file is not None:
        seed_out = Path(export_bo_seed_file)
        existing: set[str] = set()
        if seed_out.is_file():
            existing = {
                line.strip().lower()
                for line in seed_out.read_text(encoding="utf-8").splitlines()
                if line.strip() and not line.strip().startswith("#")
            }

        # Select clean web-monitorable .bo domains while keeping per-root balance
        selected: set[str] = {d for d in existing if _is_web_monitor_candidate(d)}
        per_root_added: dict[str, int] = {}

        # Always keep seed & WHOIS-discovered base .bo domains first
        for d in bo_domains:
            row = discovered[d]
            if not _is_web_monitor_candidate(d):
                continue
            if row["source"] in ("seed", "whois_bo"):
                selected.add(d)

        # Optionally verify live DNS across candidates so dead historical crt.sh certs never pollute seeds
        candidates_for_subs = [d for d in bo_domains if d not in selected and _is_web_monitor_candidate(d)]
        dns_ok_set: set[str] | None = None
        if verify_dns:
            to_check = sorted(selected | set(candidates_for_subs[:400]))
            dns_ok_set = set()
            with ThreadPoolExecutor(max_workers=24) as dns_pool:
                dns_futs = {dns_pool.submit(has_active_dns, d): d for d in to_check}
                for df in as_completed(dns_futs):
                    dom = dns_futs[df]
                    try:
                        if df.result():
                            dns_ok_set.add(dom)
                    except Exception:
                        continue
            before_sel = len(selected)
            selected = {d for d in selected if d in dns_ok_set or d in seed_set}
            pruned_no_dns = before_sel - len(selected)

        # Then add balanced web-relevant subdomains per root (up to max_per_root each)
        for d in candidates_for_subs:
            if dns_ok_set is not None and d not in dns_ok_set:
                continue
            root = str(discovered[d].get("seed_root") or "")
            if max_per_root > 0 and per_root_added.get(root, 0) >= max_per_root:
                continue
            selected.add(d)
            per_root_added[root] = per_root_added.get(root, 0) + 1

        merged = sorted(selected)
        if max_export_domains is not None and max_export_domains > 0 and len(merged) > max_export_domains:
            preserved = sorted(d for d in existing if d in selected)
            extras = [d for d in merged if d not in existing]
            extras.sort(key=lambda d: (d.count("."), len(d), d))
            merged = sorted(set(preserved) | set(extras[: max(0, max_export_domains - len(preserved))]))

        exported_count = len(merged)
        seed_out.parent.mkdir(parents=True, exist_ok=True)
        seed_out.write_text(
            "# Dominios .bo descubiertos mensualmente (auto-actualizado por monthly-discovery-profile.yml)\n"
            + "\n".join(merged)
            + ("\n" if merged else ""),
            encoding="utf-8",
        )

    return {
        "discovered_total": len(catalog_rows),
        "bo_domains_total": len(bo_domains),
        "bo_domains_exported": exported_count,
        "pruned_no_dns": pruned_no_dns,
        "crtsh_roots_queried": len(base_roots),
    }
