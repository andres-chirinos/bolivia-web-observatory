"""Change-aware monitoring + conditional Wayback/WARC archiving campaign.

Designed to run on a schedule in GitHub Actions:
  1. Loads `state/site_state.json` (restored via cache / Pages artifact).
  2. Monitors target domains (DNS, IP/ASN, Ping, HTTP metadata, live TLS) and
     computes each site's structural `content_fingerprint`.
  3. Evaluates `ArchivingPolicy` per domain: archives to Wayback Save Page Now
     and/or local WARC (`vault/`) ONLY if the site is UP, outside cooldown, and
     either missing from Wayback or changed since the last observation.
  4. Saves updated `state/site_state.json` (including downtime duration,
     consecutive failures, change log, and latest archive links) ready for the
     GitHub Pages dashboard builder.
"""

from __future__ import annotations

import datetime
from pathlib import Path
from typing import Any

from observatory.campaigns.archive import run_archive
from observatory.campaigns.monitor import monitor_single_host
from observatory.change_detector import (
    ArchivingPolicy,
    compute_content_fingerprint,
    decide_archive_action,
    load_site_state,
    save_site_state,
    update_domain_state,
)
from observatory.config import HostResolutionConfig, WhitelistConfig
from observatory.odkn_runner import ODKNToolRunner
from observatory.storage import ContentVault, Warehouse


def run_monitor_and_conditional_archive(
    runner: ODKNToolRunner,
    warehouse: Warehouse,
    vault: ContentVault,
    *,
    domains: list[str],
    state_file: Path,
    policy: ArchivingPolicy,
    max_workers: int = 10,
    now: datetime.datetime | None = None,
    whitelist: WhitelistConfig | None = None,
    host_resolution: HostResolutionConfig | None = None,
    prune_unlisted: bool = False,
) -> dict[str, Any]:
    from concurrent.futures import ThreadPoolExecutor, as_completed

    now = now or datetime.datetime.now(datetime.timezone.utc)
    state = load_site_state(state_file)
    if prune_unlisted:
        keep_set = {d.strip().lower() for d in domains}
        state = {k: v for k, v in state.items() if k in keep_set}

    metrics_rows: list[dict[str, Any]] = []
    tls_rows: list[dict[str, Any]] = []
    to_archive: list[tuple[str, list[str]]] = []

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
            host = futures[fut]
            try:
                m_row, t_row = fut.result()
            except Exception:
                continue

            metrics_rows.append(m_row)
            if t_row is not None:
                tls_rows.append(t_row)

            cfp = compute_content_fingerprint(
                http_status=m_row.get("http_status", 0),
                final_url=m_row.get("final_url", ""),
                title=m_row.get("title", ""),
                server=m_row.get("server", ""),
            )
            obs = {**m_row, "content_fingerprint": cfp}
            if t_row:
                obs["tls_cipher"] = t_row.get("tls_cipher", "")
                obs["tls_days_to_expiry"] = t_row.get("tls_days_to_expiry")
                if t_row.get("tls_issuer"):
                    obs["ssl_issuer"] = t_row["tls_issuer"]
            prev = state.get(host)

            decision = decide_archive_action(host, prev, obs, policy, now=now)
            updated = update_domain_state(prev, obs, now=now)
            updated["last_archive_decision"] = {
                "checked_at": now.isoformat(),
                "should_archive": decision.should_archive,
                "reasons": decision.reasons,
            }
            state[host] = updated

            if decision.should_archive:
                to_archive.append((host, decision.reasons))

    warehouse.append_rows("network_metrics", metrics_rows)
    warehouse.append_rows("tls_audit", tls_rows)

    # Cap saves per run to respect Wayback Machine SPN rate limits
    archived_domains: list[dict[str, Any]] = []
    capped = to_archive[: max(0, policy.max_saves_per_run)]
    if policy.save_local_warc or policy.save_to_wayback:
        for host, reasons in capped:
            archive_target = str(state[host].get("final_url") or state[host].get("resolved_host") or host)
            arch_stats = run_archive(
                runner,
                warehouse,
                vault,
                domains=[archive_target],
                engine=policy.warc_engine,
                depth=policy.warc_depth,
                include_snapshot=False,
                submit_wayback=policy.save_to_wayback,
                save_warc=policy.save_local_warc,
            )
            if arch_stats["warcs_archived"] > 0 or arch_stats["wayback_submitted"] > 0:
                state[host]["last_archived_at"] = now.isoformat()
                state[host]["last_archive_reasons"] = reasons
                state[host]["archive_runs_count"] = int(state[host].get("archive_runs_count") or 0) + 1
                archived_domains.append({"domain": host, "reasons": reasons, **arch_stats})

    save_site_state(state_file, state)

    down_count = sum(1 for d in domains if state.get(d, {}).get("status") == "down")
    up_count = len(domains) - down_count
    return {
        "checked_at": now.isoformat(),
        "hosts_checked": len(metrics_rows),
        "up_count": up_count,
        "down_count": down_count,
        "archive_candidates": len(to_archive),
        "archived_this_run": len(archived_domains),
        "archived_domains": archived_domains,
    }
