"""Discovery campaign: seed keywords/domains -> NIC.BO WHOIS + crt.sh (db/web) -> domains_catalog."""

from __future__ import annotations

import datetime
from typing import Any

from observatory.odkn_runner import ODKNToolRunner
from observatory.storage import Warehouse


def run_discovery(
    runner: ODKNToolRunner,
    warehouse: Warehouse,
    *,
    seed_domains: list[str],
    nic_keywords: list[str] | None = None,
    crtsh_source: str = "db",
    export_bo_seed_file: Any = None,
) -> dict[str, int]:
    from pathlib import Path

    now_iso = datetime.datetime.now(datetime.timezone.utc).isoformat()
    discovered: dict[str, dict[str, Any]] = {}

    def _record(domain: str, source: str, root: str) -> None:
        clean = domain.strip().lower().lstrip("*.")
        if not clean or "." not in clean:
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

    # Optional NIC.BO keyword expansion (also records discovered domains)
    for kw in nic_keywords or []:
        try:
            rows = runner.run_csv("datasets/whois-bo", {"target": kw})
        except Exception:
            continue
        for r in rows:
            if r.get("ok") == "True" and r.get("whois_dominio"):
                _record(r["whois_dominio"], "whois_bo", kw)

    # Subdomain enumeration via crt.sh (db or web)
    resource_id = "crtsh-db-csv" if crtsh_source == "db" else "crtsh-web-csv"
    base_roots = sorted({d for d in discovered if d.count(".") <= 2})
    for root in base_roots:
        try:
            rows = runner.run_csv("datasets/crtsh", {"target": root}, resource_id=resource_id)
        except Exception:
            continue
        for r in rows:
            if r.get("ok") == "True" and r.get("crt_subdomain"):
                _record(r["crt_subdomain"], f"crtsh_{crtsh_source}", root)

    catalog_rows = list(discovered.values())
    warehouse.append_rows("domains_catalog", catalog_rows)

    bo_domains = sorted(d for d in discovered if d.endswith(".bo"))
    if export_bo_seed_file is not None:
        seed_out = Path(export_bo_seed_file)
        existing: set[str] = set()
        if seed_out.is_file():
            existing = {
                line.strip().lower()
                for line in seed_out.read_text(encoding="utf-8").splitlines()
                if line.strip() and not line.strip().startswith("#")
            }
        merged = sorted(existing | set(bo_domains))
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
        "crtsh_roots_queried": len(base_roots),
    }
