"""Change detection, downtime tracking, and configurable archive decision engine.

Maintains a compact per-domain state dictionary (`state/site_state.json`, kept
lightweight for GitHub Actions cache / Pages artifacts — never storing PII or
binary WARCs) to:
  1. Track UP/DOWN status, consecutive failures, and `down_since` timestamps.
  2. Compute deterministic structural fingerprints (HTTP status + final URL +
     title + description + external link signature + detected tech stack) to
     avoid false positives from volatile timestamps/CSRF nonces.
  3. Decide whether to trigger Wayback Save Page Now and/or local WARC capture
     based on `archiving_policy` (mode, cooldown, max_saves_per_run, missing in
     Wayback, content changed, or tech stack changed).
"""

from __future__ import annotations

import datetime
import hashlib
import json
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any


@dataclass(frozen=True)
class ArchivingPolicy:
    mode: str = "on_change_or_missing"  # on_change_or_missing | missing_only | always | disabled
    archive_on_first_seen: bool = True
    archive_on_content_change: bool = True
    archive_on_tech_change: bool = True
    min_days_between_saves: int = 7
    max_saves_per_run: int = 50
    save_to_wayback: bool = True
    save_local_warc: bool = True
    warc_engine: str = "wget"
    warc_depth: int = 1

    @classmethod
    def from_dict(cls, raw: dict[str, Any] | None) -> ArchivingPolicy:
        d = raw or {}
        return cls(
            mode=str(d.get("mode", "on_change_or_missing")),
            archive_on_first_seen=bool(d.get("archive_on_first_seen", True)),
            archive_on_content_change=bool(d.get("archive_on_content_change", True)),
            archive_on_tech_change=bool(d.get("archive_on_tech_change", True)),
            min_days_between_saves=int(d.get("min_days_between_saves", 7)),
            max_saves_per_run=int(d.get("max_saves_per_run", 50)),
            save_to_wayback=bool(d.get("save_to_wayback", True)),
            save_local_warc=bool(d.get("save_local_warc", True)),
            warc_engine=str(d.get("warc_engine", "wget")),
            warc_depth=int(d.get("warc_depth", 1)),
        )


@dataclass(frozen=True)
class ArchiveDecision:
    domain: str
    should_archive: bool
    reasons: list[str] = field(default_factory=list)


def compute_content_fingerprint(
    *,
    http_status: int | str,
    final_url: str,
    title: str,
    description: str = "",
    server: str = "",
    external_domains: list[str] | None = None,
) -> str:
    """Stable SHA-256 fingerprint of structural page metadata (immune to CSRF/clock noise)."""
    canonical = json.dumps(
        {
            "http_status": int(http_status or 0),
            "final_url": (final_url or "").strip(),
            "title": " ".join((title or "").split()),
            "description": " ".join((description or "").split()),
            "server": (server or "").strip().lower(),
            "external_domains": sorted({d.strip().lower() for d in (external_domains or []) if d.strip()}),
        },
        sort_keys=True,
        ensure_ascii=False,
    )
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def compute_tech_fingerprint(technologies: list[str]) -> str:
    canonical = json.dumps(sorted({t.strip().lower() for t in technologies if t.strip()}), ensure_ascii=False)
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def load_site_state(path: Path) -> dict[str, dict[str, Any]]:
    if not path.is_file():
        return {}
    data = json.loads(path.read_text(encoding="utf-8"))
    return data if isinstance(data, dict) else {}


def save_site_state(path: Path, state: dict[str, dict[str, Any]]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(state, indent=2, sort_keys=True, ensure_ascii=False) + "\n", encoding="utf-8")


def _days_since(iso_ts: str | None, now: datetime.datetime) -> float | None:
    if not iso_ts:
        return None
    try:
        dt = datetime.datetime.fromisoformat(iso_ts.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=datetime.timezone.utc)
        return (now - dt).total_seconds() / 86400.0
    except ValueError:
        return None


def decide_archive_action(
    domain: str,
    prev_state: dict[str, Any] | None,
    current_obs: dict[str, Any],
    policy: ArchivingPolicy,
    *,
    now: datetime.datetime | None = None,
) -> ArchiveDecision:
    """Determine if a domain should be archived right now under `policy`."""
    now = now or datetime.datetime.now(datetime.timezone.utc)
    if policy.mode == "disabled":
        return ArchiveDecision(domain=domain, should_archive=False, reasons=["policy_disabled"])

    # Never waste Wayback/WARC quota archiving an unreachable/down host
    if not current_obs.get("is_active", False) or int(current_obs.get("http_status") or 0) >= 500:
        return ArchiveDecision(domain=domain, should_archive=False, reasons=["site_down"])

    prev = prev_state or {}
    days_since_save = _days_since(prev.get("last_archived_at"), now)
    if days_since_save is not None and days_since_save < policy.min_days_between_saves:
        return ArchiveDecision(domain=domain, should_archive=False, reasons=["cooldown_active"])

    if policy.mode == "always":
        return ArchiveDecision(domain=domain, should_archive=True, reasons=["policy_always"])

    reasons: list[str] = []

    wb_snapshots = current_obs.get("wb_total_snapshots")
    if wb_snapshots is None:
        wb_snapshots = prev.get("wb_total_snapshots")

    if policy.archive_on_first_seen and (wb_snapshots == 0 or (wb_snapshots is None and not prev.get("last_archived_at"))):
        reasons.append("never_in_wayback")

    if policy.mode == "missing_only":
        return ArchiveDecision(domain=domain, should_archive=bool(reasons), reasons=reasons or ["already_archived"])

    prev_content_fp = prev.get("content_fingerprint", "")
    curr_content_fp = current_obs.get("content_fingerprint", "")
    if policy.archive_on_content_change and prev_content_fp and curr_content_fp and prev_content_fp != curr_content_fp:
        reasons.append("content_changed")

    prev_tech_fp = prev.get("tech_fingerprint", "")
    curr_tech_fp = current_obs.get("tech_fingerprint", "")
    if policy.archive_on_tech_change and prev_tech_fp and curr_tech_fp and prev_tech_fp != curr_tech_fp:
        reasons.append("tech_changed")

    return ArchiveDecision(domain=domain, should_archive=bool(reasons), reasons=reasons or ["unchanged"])


def update_domain_state(
    prev: dict[str, Any] | None,
    obs: dict[str, Any],
    *,
    now: datetime.datetime | None = None,
) -> dict[str, Any]:
    """Merge a new observation into a domain's persistent state entry."""
    now = now or datetime.datetime.now(datetime.timezone.utc)
    now_iso = now.isoformat()
    entry = dict(prev or {})
    entry.setdefault("first_seen_at", now_iso)
    entry["last_checked_at"] = now_iso

    is_active = bool(obs.get("is_active", False))
    http_status = int(obs.get("http_status") or 0)
    considered_up = is_active and (http_status == 0 or http_status < 500)
    prev_status = entry.get("status")

    outages: list[dict[str, Any]] = [dict(o) for o in (entry.get("outage_history") or [])]

    has_dns = obs.get("dns_active")
    if has_dns is None and "ip" in obs:
        has_dns = bool(obs.get("ip"))

    def _plain_outage_reason(code: int) -> str:
        if has_dns is False:
            return "Sin registro DNS activo"
        if code == 503:
            return "Servidor sobrecargado o en mantenimiento"
        if code == 502 or code == 504:
            return "Fallo de enlace con el servidor de origen"
        if code >= 500:
            return "Error interno del servidor"
        return "Sin respuesta de red"

    if considered_up:
        # Close any currently open outage incident
        if prev_status == "down" and outages and not outages[0].get("ended_at"):
            start_iso = outages[0].get("started_at")
            dur_min = 0
            if start_iso:
                try:
                    dt0 = datetime.datetime.fromisoformat(str(start_iso).replace("Z", "+00:00"))
                    if dt0.tzinfo is None:
                        dt0 = dt0.replace(tzinfo=datetime.timezone.utc)
                    dur_min = max(1, int(round((now - dt0).total_seconds() / 60.0)))
                except ValueError:
                    dur_min = 0
            outages[0]["ended_at"] = now_iso
            outages[0]["duration_minutes"] = dur_min
        entry["status"] = "up"
        entry["consecutive_failures"] = 0
        entry["down_since"] = None
        entry["last_up_at"] = now_iso
    else:
        entry["status"] = "down"
        entry["consecutive_failures"] = int(entry.get("consecutive_failures") or 0) + 1
        if not entry.get("down_since"):
            entry["down_since"] = now_iso
        if not outages or outages[0].get("ended_at"):
            outages.insert(
                0,
                {
                    "started_at": entry["down_since"],
                    "ended_at": None,
                    "duration_minutes": None,
                    "http_status": http_status,
                    "reason": _plain_outage_reason(http_status),
                },
            )
        else:
            outages[0]["http_status"] = http_status
            outages[0]["reason"] = _plain_outage_reason(http_status)

    entry["outage_history"] = outages[:20]

    # Rolling 30-day daily uptime summary
    day_key = now.strftime("%Y-%m-%d")
    history: list[dict[str, Any]] = [dict(h) for h in (entry.get("uptime_history") or [])]
    if history and history[-1].get("date") == day_key:
        bucket = history[-1]
        bucket["checks"] = int(bucket.get("checks") or 0) + 1
        bucket["failures"] = int(bucket.get("failures") or 0) + (0 if considered_up else 1)
    else:
        bucket = {"date": day_key, "checks": 1, "failures": 0 if considered_up else 1, "status": "up"}
        history.append(bucket)
    if bucket["failures"] == 0:
        bucket["status"] = "up"
    elif bucket["failures"] >= bucket["checks"]:
        bucket["status"] = "down"
    else:
        bucket["status"] = "degraded"
    entry["uptime_history"] = history[-30:]

    if has_dns is not None:
        entry["dns_active"] = bool(has_dns)
        if not has_dns:
            entry["ip"] = ""

    for key in (
        "resolved_host",
        "http_status",
        "final_url",
        "title",
        "server",
        "ip",
        "asn",
        "isp",
        "org",
        "country",
        "ping_ms",
        "traceroute_hops",
        "tls_version",
        "tls_cipher",
        "tls_cert_valid",
        "tls_days_to_expiry",
        "ssl_expiry",
        "ssl_issuer",
        "technologies",
        "external_domains",
        "subdomains",
        "dns_has_spf",
        "dns_has_dmarc",
        "dns_has_caa",
        "dns_has_dnssec",
        "wb_total_snapshots",
        "wb_first_capture",
        "wb_last_capture",
        "wb_latest_archive_url",
    ):
        if key in obs and obs[key] not in (None, ""):
            entry[key] = obs[key]

    new_cfp = obs.get("content_fingerprint")
    if new_cfp:
        if entry.get("content_fingerprint") and entry["content_fingerprint"] != new_cfp:
            entry["last_changed_at"] = now_iso
            entry["change_count"] = int(entry.get("change_count") or 0) + 1
        entry["content_fingerprint"] = new_cfp

    new_tfp = obs.get("tech_fingerprint")
    if new_tfp:
        if entry.get("tech_fingerprint") and entry["tech_fingerprint"] != new_tfp:
            entry["last_tech_changed_at"] = now_iso
        entry["tech_fingerprint"] = new_tfp

    return entry
