"""Tests for change detection, conditional archiving policy, dashboard generation, and ODKN self-validation."""

from __future__ import annotations

import datetime
import hashlib
import json
import subprocess
from pathlib import Path

from observatory.campaigns.archive_changed import run_monitor_and_conditional_archive
from observatory.campaigns.discover import run_discovery
from observatory.change_detector import (
    ArchivingPolicy,
    compute_content_fingerprint,
    compute_tech_fingerprint,
    decide_archive_action,
    load_site_state,
    save_site_state,
    update_domain_state,
)
from observatory.dashboard.builder import build_dashboard
from observatory.storage import ContentVault, Warehouse

OBS_ROOT = Path(__file__).resolve().parent.parent


def test_archiving_policy_decisions_cover_missing_change_cooldown_and_down():
    now = datetime.datetime(2026, 12, 15, 18, 0, 0, tzinfo=datetime.timezone.utc)
    policy = ArchivingPolicy(
        mode="on_change_or_missing",
        archive_on_first_seen=True,
        archive_on_content_change=True,
        archive_on_tech_change=True,
        min_days_between_saves=7,
    )

    # 1. Site down -> never waste Wayback/WARC quota
    d_down = decide_archive_action("caido.gob.bo", None, {"is_active": False, "http_status": 503}, policy, now=now)
    assert d_down.should_archive is False
    assert d_down.reasons == ["site_down"]

    # 2. Active & never archived in Wayback -> archive
    d_new = decide_archive_action(
        "nuevo.bo",
        None,
        {"is_active": True, "http_status": 200, "wb_total_snapshots": 0, "content_fingerprint": "fp1"},
        policy,
        now=now,
    )
    assert d_new.should_archive is True
    assert "never_in_wayback" in d_new.reasons

    # 3. Unchanged content & already archived -> skip
    prev = {
        "content_fingerprint": "fp1",
        "tech_fingerprint": "tf1",
        "wb_total_snapshots": 5,
        "last_archived_at": "2026-11-01T00:00:00+00:00",
    }
    d_same = decide_archive_action(
        "estable.bo",
        prev,
        {"is_active": True, "http_status": 200, "wb_total_snapshots": 5, "content_fingerprint": "fp1", "tech_fingerprint": "tf1"},
        policy,
        now=now,
    )
    assert d_same.should_archive is False
    assert d_same.reasons == ["unchanged"]

    # 4. Content & tech changed after cooldown -> archive
    d_changed = decide_archive_action(
        "cambio.bo",
        prev,
        {"is_active": True, "http_status": 200, "wb_total_snapshots": 5, "content_fingerprint": "fp2", "tech_fingerprint": "tf2"},
        policy,
        now=now,
    )
    assert d_changed.should_archive is True
    assert set(d_changed.reasons) == {"content_changed", "tech_changed"}

    # 5. Content changed inside cooldown window -> skip
    prev_recent = {**prev, "last_archived_at": "2026-12-12T00:00:00+00:00"}
    d_cool = decide_archive_action(
        "cooldown.bo",
        prev_recent,
        {"is_active": True, "http_status": 200, "wb_total_snapshots": 5, "content_fingerprint": "fp2"},
        policy,
        now=now,
    )
    assert d_cool.should_archive is False
    assert d_cool.reasons == ["cooldown_active"]


def test_monitor_and_conditional_archive_and_dashboard_build(tmp_path):
    wh = Warehouse(tmp_path / "warehouse")
    vault = ContentVault(tmp_path / "vault")
    state_file = tmp_path / "state" / "site_state.json"

    fake_warc = tmp_path / "umsa.warc.gz"
    fake_warc.write_bytes(b"warc-bytes-v1")
    warc_sha = hashlib.sha256(b"warc-bytes-v1").hexdigest()

    class MultiHostRunner:
        def run_csv(self, concept_id, params, *, resource_id=None, extra_flags_before_dd=None, extra_env=None, timeout=180):
            target = params.get("target", "")
            if "caido.gob.bo" in target:
                return [{"ok": "False", "status": "503", "error": "timeout"}]
            if concept_id == "datasets/dnslookup":
                return [{"ok": "True", "raw_output": "200.87.10.10"}]
            if concept_id == "datasets/ipguide":
                return [{"ok": "True", "ipg_location_country": "Bolivia", "ipg_network_autonomous_system_organization": "ENTEL"}]
            if concept_id == "datasets/ping":
                return [{"ok": "True", "ping_avg": "12.0"}]
            if concept_id == "datasets/site-meta":
                return [{"ok": "True", "meta_http_status": "200", "meta_title": "UMSA Oficial", "meta_server": "nginx", "meta_final_url": "https://umsa.bo/"}]
            if concept_id == "datasets/tls-audit":
                return [{"ok": "True", "tls_cert_valid": "True", "tls_version": "TLSv1.3", "tls_issuer": "Let's Encrypt", "tls_not_after": "2027-03-01T00:00:00+00:00"}]
            if concept_id == "datasets/warc-crawl":
                return [{"ok": "True", "warc_path": str(fake_warc), "warc_sha256": warc_sha, "warc_pages_captured": "3"}]
            if concept_id == "datasets/wayback-save":
                return [{"ok": "True", "status": "200", "wb_job_id": "job-1", "wb_archived_url": "https://web.archive.org/web/20261215/https://umsa.bo/"}]
            return []

    policy = ArchivingPolicy(mode="on_change_or_missing", min_days_between_saves=7, save_to_wayback=True, save_local_warc=True)
    res = run_monitor_and_conditional_archive(
        MultiHostRunner(),
        wh,
        vault,
        domains=["umsa.bo", "caido.gob.bo"],
        state_file=state_file,
        policy=policy,
    )
    assert res["up_count"] == 1
    assert res["down_count"] == 1
    assert res["archived_this_run"] == 1
    assert res["archived_domains"][0]["domain"] == "umsa.bo"

    # Build static GitHub Pages dashboard and verify outputs & zero PII
    dash_dir = tmp_path / "dashboard"
    payload = build_dashboard(state_file, dash_dir, warehouse=wh)
    assert payload["summary"]["total_sites"] == 2
    assert payload["summary"]["up_sites"] == 1
    assert payload["summary"]["down_sites"] == 1
    assert payload["down_sites"][0]["domain"] == "caido.gob.bo"
    assert (dash_dir / "index.html").is_file()
    assert (dash_dir / "styles.css").is_file()
    assert (dash_dir / "app.js").is_file()
    assert (dash_dir / "data.json").is_file()
    assert (dash_dir / ".nojekyll").is_file()
    assert "innerHTML" not in (dash_dir / "app.js").read_text(encoding="utf-8")
    assert "countries" in payload and "asns" in payload
    assert "web_graph" in payload and "nodes" in payload["web_graph"] and "edges" in payload["web_graph"]

    astro_client = Path(__file__).resolve().parent.parent / "web" / "src" / "scripts" / "observatoryClient.ts"
    assert astro_client.is_file()
    assert "innerHTML" not in astro_client.read_text(encoding="utf-8")


def test_monthly_discovery_updates_discovered_bo_seed_file(tmp_path):
    wh = Warehouse(tmp_path / "warehouse")
    seed_out = tmp_path / "seeds" / "discovered_bo.txt"
    seed_out.parent.mkdir(parents=True)
    seed_out.write_text("# header\nexistente.bo\n", encoding="utf-8")

    class StubRunner:
        def run_csv(self, concept_id, params, *, resource_id=None, **kw):
            if concept_id == "datasets/crtsh":
                return [
                    {"ok": "True", "crt_subdomain": "nuevo.umsa.bo"},
                    {"ok": "True", "crt_subdomain": "externo.com"},
                ]
            return []

    res = run_discovery(StubRunner(), wh, seed_domains=["umsa.bo"], crtsh_source="db", export_bo_seed_file=seed_out)
    assert res["bo_domains_total"] == 2
    lines = [l for l in seed_out.read_text(encoding="utf-8").splitlines() if l and not l.startswith("#")]
    assert lines == ["existente.bo", "nuevo.umsa.bo", "umsa.bo"]


def test_outage_history_lifecycle_and_subdomain_grouping(tmp_path):
    from observatory.change_detector import save_site_state, update_domain_state
    from observatory.dashboard.builder import build_dashboard_payload

    t0 = datetime.datetime(2026, 12, 14, 10, 0, tzinfo=datetime.timezone.utc)
    t1 = datetime.datetime(2026, 12, 14, 11, 30, tzinfo=datetime.timezone.utc)

    st = update_domain_state(None, {"is_active": False, "http_status": 503}, now=t0)
    assert st["status"] == "down"
    assert len(st["outage_history"]) == 1
    assert st["outage_history"][0]["ended_at"] is None
    assert st["uptime_history"][-1]["status"] == "down"

    st = update_domain_state(st, {"is_active": True, "http_status": 200}, now=t1)
    assert st["status"] == "up"
    assert st["outage_history"][0]["ended_at"] == t1.isoformat()
    assert st["outage_history"][0]["duration_minutes"] == 90
    assert st["uptime_history"][-1]["status"] == "degraded"

    wh = Warehouse(tmp_path / "warehouse")
    wh.append_rows("domains_catalog", [{"domain": "umsa.bo"}, {"domain": "sia.umsa.bo"}])
    sf = tmp_path / "state" / "site_state.json"
    sub_st = update_domain_state(None, {"is_active": True, "http_status": 200, "technologies": ["Moodle", "PHP"]}, now=t1)
    save_site_state(sf, {"umsa.bo": st, "sia.umsa.bo": sub_st})

    payload = build_dashboard_payload(sf, warehouse=wh, now=t1)
    umsa = next(s for s in payload["sites"] if s["domain"] == "umsa.bo")
    sia = next(sub for sub in umsa["subdomains"] if sub["host"] == "sia.umsa.bo")
    assert sia["parent_domain"] == "umsa.bo"
    assert sia["status"] == "up"
    assert "Moodle" in sia["technologies"]
    assert len(sia["uptime_history"]) == 1
    assert any(
        e["source"] == "umsa.bo" and e["target"] == "sia.umsa.bo" and e["relation"] == "subdomain"
        for e in payload["web_graph"]["edges"]
    )


def test_cli_build_dashboard_astro_data_out_and_policy_flags(tmp_path):
    from observatory.change_detector import save_site_state, update_domain_state
    from observatory.cli import build_parser, main

    sf = tmp_path / "site_state.json"
    out_dir = tmp_path / "dash"
    astro_json = tmp_path / "web" / "public" / "data" / "observatory.json"
    st = update_domain_state(None, {"is_active": True, "http_status": 200, "title": "AGETIC"})
    save_site_state(sf, {"agetic.gob.bo": st})

    rc = main(
        [
            "build-dashboard",
            "--state-file",
            str(sf),
            "--out-dir",
            str(out_dir),
            "--astro-data-out",
            str(astro_json),
        ]
    )
    assert rc == 0
    assert astro_json.is_file()
    payload = json.loads(astro_json.read_text(encoding="utf-8"))
    assert payload["summary"]["total_sites"] == 1

    parsed = build_parser().parse_args(["monitor-and-archive", "--no-local-warc", "--max-saves", "5"])
    assert parsed.no_local_warc is True
    assert parsed.max_saves == 5


def test_wildcard_prefix_fallback_and_whitelist_priority(tmp_path):
    from observatory.campaigns.monitor import monitor_single_host
    from observatory.change_detector import save_site_state, update_domain_state
    from observatory.config import HostResolutionConfig, load_whitelist
    from observatory.dashboard.builder import build_dashboard_payload

    wl = load_whitelist(OBS_ROOT / "config" / "whitelist.yaml")
    assert wl.get_portal("bcb.gob.bo") is not None
    assert wl.get_portal("ine.gob.bo").preferred_host == "www.ine.gob.bo"

    # Candidate ordering puts preferred_host first, then apex & wildcard prefixes without double prefixing
    cands = wl.candidate_hosts("uajms.edu.bo", HostResolutionConfig())
    assert cands[0] == "www.uajms.edu.bo"
    assert "uajms.edu.bo" in cands and "web.uajms.edu.bo" in cands and "portal.uajms.edu.bo" in cands

    # Generic domain with apex NXDOMAIN falls back to `web.` wildcard prefix
    class FallbackRunner:
        def run_csv(self, concept_id, params, **kw):
            target = params.get("target", "")
            if concept_id == "datasets/dnslookup":
                if target == "web.ejemplo.bo":
                    return [{"ok": "True", "raw_output": "190.10.20.30"}]
                return [{"ok": "False", "raw_output": ""}]
            if concept_id == "datasets/site-meta":
                if target == "https://web.ejemplo.bo":
                    return [{"ok": "True", "meta_http_status": "200", "meta_title": "Portal Ejemplo", "meta_server": "nginx", "meta_final_url": "https://web.ejemplo.bo/"}]
                return [{"ok": "False"}]
            if concept_id == "datasets/ipguide":
                return [{"ok": "True", "ipg_location_country": "Bolivia", "ipg_network_autonomous_system_organization": "ENTEL"}]
            if concept_id == "datasets/ping":
                return [{"ok": "True", "ping_avg": "14.2"}]
            if concept_id == "datasets/tls-audit":
                return [{"ok": "True", "tls_cert_valid": "True", "tls_version": "TLSv1.3", "tls_issuer": "Let's Encrypt"}]
            return []

    m_row, _ = monitor_single_host(FallbackRunner(), "ejemplo.bo", whitelist=wl, host_resolution=HostResolutionConfig())
    assert m_row["domain"] == "ejemplo.bo"
    assert m_row["resolved_host"] == "web.ejemplo.bo"
    assert m_row["is_active"] is True
    assert m_row["http_status"] == 200

    # Dashboard orders whitelisted portals first by priority and exposes categories
    sf = tmp_path / "site_state.json"
    st_gob = update_domain_state(None, {"is_active": True, "http_status": 200, "resolved_host": "www.gob.bo"})
    st_misc = update_domain_state(None, {"is_active": True, "http_status": 200, "resolved_host": "web.ejemplo.bo"})
    save_site_state(sf, {"ejemplo.bo": st_misc, "gob.bo": st_gob})

    payload = build_dashboard_payload(sf, whitelist=wl)
    assert payload["sites"][0]["domain"] == "gob.bo"
    assert payload["sites"][0]["featured"] is True
    assert payload["sites"][0]["category_id"] == "servicios_estatales"
    assert payload["sites"][0]["display_name"] == "Portal del Estado Plurinacional"
    assert payload["sites"][1]["domain"] == "ejemplo.bo"
    assert payload["sites"][1]["featured"] is False
    assert payload["sites"][1]["resolved_host"] == "web.ejemplo.bo"
    assert payload["summary"]["featured_sites"] == 1
    assert any(c["id"] == "servicios_estatales" for c in payload["categories"])


def test_kaggle_single_token_env_and_discovery_noise_filter(tmp_path):
    from observatory.exporters.public_bundle import _build_kaggle_env, has_kaggle_credentials

    env_alias = _build_kaggle_env({"KAGGLE_TOKEN": "KGAT_test_token"})
    assert env_alias["KAGGLE_API_TOKEN"] == "KGAT_test_token"
    assert has_kaggle_credentials({"KAGGLE_TOKEN": "KGAT_test_token"}) is True
    assert has_kaggle_credentials({"KAGGLE_API_TOKEN": "KGAT_official"}) is True
    assert has_kaggle_credentials({}) is False

    wh = Warehouse(tmp_path / "warehouse")
    seed_out = tmp_path / "seeds" / "discovered_bo.txt"

    class NoiseRunner:
        def run_csv(self, concept_id, params, **kw):
            if concept_id == "datasets/crtsh":
                return [
                    {"ok": "True", "crt_subdomain": "sia.umsa.bo"},
                    {"ok": "True", "crt_subdomain": "autodiscover.umsa.bo"},
                    {"ok": "True", "crt_subdomain": "cpanel.umsa.bo"},
                    {"ok": "True", "crt_subdomain": "bad host with spaces.bo"},
                ]
            return []

    res = run_discovery(NoiseRunner(), wh, seed_domains=["umsa.bo"], export_bo_seed_file=seed_out)
    assert res["bo_domains_total"] == 4  # full catalog keeps valid hostnames (including cpanel/autodiscover)
    exported = [l for l in seed_out.read_text(encoding="utf-8").splitlines() if l and not l.startswith("#")]
    assert "sia.umsa.bo" in exported
    assert "autodiscover.umsa.bo" not in exported
    assert "cpanel.umsa.bo" not in exported


def test_dns_ip_validation_and_nxdomain_dashboard_filter(tmp_path):
    from observatory.campaigns.monitor import _extract_valid_ip
    from observatory.change_detector import save_site_state, update_domain_state
    from observatory.config import load_whitelist
    from observatory.dashboard.builder import build_dashboard_payload

    assert _extract_valid_ip("abi.bo.\n190.181.17.110\n") == "190.181.17.110"
    assert _extract_valid_ip("abi.bo.\n") == ""
    assert _extract_valid_ip(";; communications error to 127.0.0.53#53: timed out\n") == ""

    wl = load_whitelist(OBS_ROOT / "config" / "whitelist.yaml")
    sf = tmp_path / "site_state.json"
    st_dead_sub = update_domain_state(None, {"is_active": False, "dns_active": False, "ip": "", "http_status": 0})
    st_real_down = update_domain_state(None, {"is_active": False, "dns_active": True, "ip": "131.0.2.36", "http_status": 0})
    st_featured_nodns = update_domain_state(None, {"is_active": False, "dns_active": False, "ip": "", "http_status": 0})
    assert st_dead_sub["outage_history"][0]["reason"] == "Sin registro DNS activo"
    save_site_state(
        sf,
        {
            "anticipada2024.ine.gob.bo": st_dead_sub,
            "archivohistorico.lapaz.bo": st_real_down,
            "lapaz.bo": st_featured_nodns,
        },
    )

    payload = build_dashboard_payload(sf, whitelist=wl)
    shown = {s["domain"] for s in payload["sites"]}
    assert "anticipada2024.ine.gob.bo" not in shown  # retired non-whitelisted NXDOMAIN filtered out
    assert "archivohistorico.lapaz.bo" in shown      # active DNS server that is down stays visible
    assert "lapaz.bo" in shown                       # whitelisted portal always stays visible


def test_observatory_is_itself_a_valid_odkn_v04_bundle():
    proc = subprocess.run(
        ["odkn", "validate", str(OBS_ROOT), "--strict", "--json"],
        capture_output=True,
        text=True,
        check=False,
    )
    assert proc.returncode == 0, proc.stdout + proc.stderr
    assert json.loads(proc.stdout) == []
