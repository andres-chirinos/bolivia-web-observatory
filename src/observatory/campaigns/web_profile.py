"""Web profiling campaign: tech-detect, site-meta (+ web_graph_edges), dns-sec, and wayback-cdx."""

from __future__ import annotations

import datetime
from concurrent.futures import ThreadPoolExecutor, as_completed
from typing import Any

from observatory.config import WhitelistConfig
from observatory.odkn_runner import ODKNToolRunner
from observatory.storage import Warehouse


def _profile_single_host(
    runner: ODKNToolRunner,
    host: str,
    *,
    effective_host: str | None = None,
) -> dict[str, list[dict[str, Any]]]:
    now_iso = datetime.datetime.now(datetime.timezone.utc).isoformat()
    probe_host = (effective_host or host).strip().lower()
    out: dict[str, list[dict[str, Any]]] = {
        "tech_stack": [],
        "site_meta": [],
        "web_graph_edges": [],
        "dns_sec": [],
        "wayback_cdx": [],
    }

    # 1. Technology detection (Wappalyzer-style)
    try:
        for r in runner.run_csv("datasets/tech-detect", {"target": f"https://{probe_host}"}):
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
        rows = runner.run_csv("datasets/site-meta", {"target": f"https://{probe_host}"})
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

    # 3. DNS security & email hygiene (SPF, DMARC, CAA, DNSSEC — always checked on canonical domain)
    try:
        rows = runner.run_csv("datasets/dns-sec", {"target": host})
        if rows and rows[0].get("ok") == "True":
            out["dns_sec"].append({"observed_at": now_iso, "domain": host, **rows[0]})
    except Exception:
        pass

    # 4. Wayback Machine historical coverage (CDX read-only — query canonical host or resolved host)
    try:
        rows = runner.run_csv("datasets/wayback-cdx", {"target": probe_host})
        if (not rows or rows[0].get("ok") != "True") and probe_host != host:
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
    state_file: Any = None,
    whitelist: WhitelistConfig | None = None,
    only_missing: bool = False,
) -> dict[str, int]:
    from pathlib import Path
    from observatory.change_detector import (
        compute_tech_fingerprint,
        load_site_state,
        save_site_state,
        update_domain_state,
    )

    agg: dict[str, list[dict[str, Any]]] = {
        "tech_stack": [],
        "site_meta": [],
        "web_graph_edges": [],
        "dns_sec": [],
        "wayback_cdx": [],
    }
    per_host: dict[str, dict[str, list[dict[str, Any]]]] = {}

    existing_state = load_site_state(Path(state_file)) if state_file is not None else {}

    target_domains: list[str] = []
    for host in domains:
        prev = existing_state.get(host) or {}
        if prev.get("dns_active") is False:
            continue
        if only_missing and (prev.get("technologies") or prev.get("wb_total_snapshots") is not None):
            continue
        target_domains.append(host)

    def _effective_for(host: str) -> str:
        prev_resolved = str((existing_state.get(host) or {}).get("resolved_host") or "").strip().lower()
        if prev_resolved:
            return prev_resolved
        if whitelist is not None:
            p = whitelist.get_portal(host)
            if p and p.preferred_host:
                return p.preferred_host
        return host

    with ThreadPoolExecutor(max_workers=max(1, max_workers)) as pool:
        futures = {
            pool.submit(_profile_single_host, runner, host, effective_host=_effective_for(host)): host
            for host in target_domains
        }
        for fut in as_completed(futures):
            host = futures[fut]
            try:
                part = fut.result()
                per_host[host] = part
                for k, rows in part.items():
                    agg[k].extend(rows)
            except Exception:
                continue

    for table_name, rows in agg.items():
        warehouse.append_rows(table_name, rows)

    if state_file is not None:
        sf = Path(state_file)
        state = load_site_state(sf)
        for host, part in per_host.items():
            obs: dict[str, Any] = {}
            techs = sorted({r["tech_name"] for r in part["tech_stack"] if r.get("tech_name")})
            if techs:
                obs["technologies"] = techs
                obs["tech_fingerprint"] = compute_tech_fingerprint(techs)
            ext_domains = sorted({r["target_domain"] for r in part["web_graph_edges"] if r.get("target_domain")})
            if ext_domains:
                obs["external_domains"] = ext_domains[:40]
            if part["dns_sec"]:
                d = part["dns_sec"][0]
                obs["dns_has_spf"] = str(d.get("dns_has_spf")) == "True"
                obs["dns_has_dmarc"] = str(d.get("dns_has_dmarc")) == "True"
                obs["dns_has_caa"] = str(d.get("dns_has_caa")) == "True"
                obs["dns_has_dnssec"] = str(d.get("dns_has_dnssec")) == "True"
            if part["wayback_cdx"]:
                w = part["wayback_cdx"][0]
                obs["wb_total_snapshots"] = int(w.get("wb_total_snapshots") or 0)
                obs["wb_first_capture"] = w.get("wb_first_capture", "")
                obs["wb_last_capture"] = w.get("wb_last_capture", "")
                obs["wb_latest_archive_url"] = w.get("wb_latest_archive_url", "")
            # Preserve existing UP/DOWN status when profiling
            prev = state.get(host) or {}
            obs["is_active"] = prev.get("status", "up") == "up"
            state[host] = update_domain_state(prev, obs)
        save_site_state(sf, state)

    return {k: len(v) for k, v in agg.items()}
