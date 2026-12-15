"""Web profiling campaign: tech-detect, site-meta (+ web_graph_edges), dns-sec, and wayback-cdx."""

from __future__ import annotations

import datetime
from concurrent.futures import ThreadPoolExecutor, as_completed
from typing import Any

from observatory.odkn_runner import ODKNToolRunner
from observatory.storage import Warehouse


def _profile_single_host(runner: ODKNToolRunner, host: str) -> dict[str, list[dict[str, Any]]]:
    now_iso = datetime.datetime.now(datetime.timezone.utc).isoformat()
    out: dict[str, list[dict[str, Any]]] = {
        "tech_stack": [],
        "site_meta": [],
        "web_graph_edges": [],
        "dns_sec": [],
        "wayback_cdx": [],
    }

    # 1. Technology detection (Wappalyzer-style)
    try:
        for r in runner.run_csv("datasets/tech-detect", {"target": f"https://{host}"}):
            if r.get("ok") == "True" and r.get("tech_name"):
                out["tech_stack"].append(
                    {
                        "timestamp": now_iso,
                        "domain": host,
                        "tech_name": r["tech_name"],
                        "tech_category": r.get("tech_category", ""),
                        "tech_version": r.get("tech_version", ""),
                        "tech_evidence": r.get("tech_evidence", ""),
                    }
                )
    except Exception:
        pass

    # 2. Site metadata + hyperlink graph edges
    try:
        rows = runner.run_csv("datasets/site-meta", {"target": f"https://{host}"})
        if rows and rows[0].get("ok") == "True":
            m = rows[0]
            out["site_meta"].append({"observed_at": now_iso, "domain": host, **m})
            ext_str = m.get("meta_external_domains") or ""
            for target_dom in [d.strip() for d in ext_str.split(";") if d.strip()]:
                out["web_graph_edges"].append(
                    {
                        "observed_at": now_iso,
                        "source_domain": host,
                        "target_domain": target_dom,
                        "target_is_bo": target_dom.endswith(".bo"),
                    }
                )
    except Exception:
        pass

    # 3. DNS security & email hygiene (SPF, DMARC, CAA, DNSSEC)
    try:
        rows = runner.run_csv("datasets/dns-sec", {"target": host})
        if rows and rows[0].get("ok") == "True":
            out["dns_sec"].append({"observed_at": now_iso, "domain": host, **rows[0]})
    except Exception:
        pass

    # 4. Wayback Machine historical coverage (CDX read-only)
    try:
        rows = runner.run_csv("datasets/wayback-cdx", {"target": host})
        if rows and rows[0].get("ok") == "True":
            out["wayback_cdx"].append({"observed_at": now_iso, "domain": host, **rows[0]})
    except Exception:
        pass

    return out


def run_web_profile(
    runner: ODKNToolRunner,
    warehouse: Warehouse,
    *,
    domains: list[str],
    max_workers: int = 8,
) -> dict[str, int]:
    agg: dict[str, list[dict[str, Any]]] = {
        "tech_stack": [],
        "site_meta": [],
        "web_graph_edges": [],
        "dns_sec": [],
        "wayback_cdx": [],
    }

    with ThreadPoolExecutor(max_workers=max(1, max_workers)) as pool:
        futures = [pool.submit(_profile_single_host, runner, host) for host in domains]
        for fut in as_completed(futures):
            try:
                part = fut.result()
                for k, rows in part.items():
                    agg[k].extend(rows)
            except Exception:
                continue

    for table_name, rows in agg.items():
        warehouse.append_rows(table_name, rows)

    return {k: len(v) for k, v in agg.items()}
