"""End-to-end and unit tests for bolivia-web-observatory."""

from __future__ import annotations

import datetime
import hashlib
import json
import subprocess
from pathlib import Path
from typing import Any

import pytest

from observatory.campaigns.archive import run_archive
from observatory.campaigns.discover import run_discovery
from observatory.campaigns.monitor import run_monitor
from observatory.campaigns.web_profile import run_web_profile
from observatory.campaigns.whois_refresh import (
    extract_bo_root_label,
    needs_whois_update,
    run_whois_refresh,
)
from observatory.exporters.public_bundle import (
    export_public_snapshot,
    publish_to_huggingface,
    publish_to_kaggle,
    sync_with_rclone,
)
from observatory.metrics.build_indicators import compute_indicators
from observatory.odkn_runner import ODKNToolRunner
from observatory.storage import ContentVault, Warehouse

OBS_ROOT = Path(__file__).resolve().parent.parent
PRODUCER_BUNDLE = (OBS_ROOT.parent / "crtsh_scanner").resolve()


class FakeRunner:
    """Deterministic stub implementing ODKNToolRunner.run_csv for campaign tests."""

    def __init__(self, responses: dict[tuple[str, str | None], list[dict[str, str]]]):
        self.responses = responses
        self.calls: list[tuple[str, dict[str, str], str | None]] = []

    def run_csv(
        self,
        concept_id: str,
        params: dict[str, str],
        *,
        resource_id: str | None = None,
        extra_flags_before_dd: list[str] | None = None,
        extra_env: dict[str, str] | None = None,
        timeout: int = 180,
    ) -> list[dict[str, str]]:
        self.calls.append((concept_id, dict(params), resource_id))
        if (concept_id, resource_id) in self.responses:
            return self.responses[(concept_id, resource_id)]
        return self.responses.get((concept_id, None), [])


@pytest.mark.skipif(not (PRODUCER_BUNDLE / "index.md").is_file(), reason="Producer crtsh_scanner bundle not present")
def test_odkn_runner_verifies_real_crtsh_scanner_bundle():
    runner = ODKNToolRunner(PRODUCER_BUNDLE, binary_path="recon-cli", min_trust="discovery")

    whois_meta = runner.verify_concept("datasets/whois-bo")
    assert whois_meta.effective_tlp == "TLP:GREEN"
    assert whois_meta.has_personal_data is True
    assert whois_meta.allow_external_llm_context is False

    argv_db, res_db = runner.build_argv("datasets/crtsh", {"target": "umsa.bo"}, resource_id="crtsh-db-csv")
    assert argv_db == ["recon-cli", "crtsh", "--source", "db", "--output-format", "csv", "--", "umsa.bo"]
    assert res_db["output_format"] == "csv"

    argv_warc, _ = runner.build_argv("datasets/warc-crawl", {"target": "https://umsa.bo", "depth": "2"})
    assert argv_warc[-3:] == ["--", "https://umsa.bo", "2"]

    with pytest.raises(ValueError):
        runner.build_argv("datasets/warc-crawl", {"target": "https://umsa.bo", "depth": "9"})


def test_whois_refresh_incremental_and_tlp_pii_split(tmp_path):
    assert extract_bo_root_label("www.umsa.edu.bo") == "umsa"
    assert extract_bo_root_label("gob.bo") == "gob"

    today = datetime.date(2026, 12, 15)
    assert needs_whois_update("umsa.bo", None, today=today) is True
    assert needs_whois_update("umsa.bo", {"whois_fecha_corte": "2026-12-10"}, today=today) is True
    assert needs_whois_update("umsa.bo", {"whois_fecha_corte": "2027-06-01"}, today=today) is False
    assert needs_whois_update("example.com", None, today=today) is False

    wh = Warehouse(tmp_path / "warehouse")
    runner = FakeRunner(
        {
            ("datasets/whois-bo", None): [
                {
                    "ok": "True",
                    "whois_dominio": "umsa.bo",
                    "whois_estado": "Activo",
                    "whois_precio": "Bs 280",
                    "whois_pais": "Bolivia",
                    "whois_ciudad": "La Paz",
                    "whois_dns1": "ns1.umsa.bo",
                    "whois_dns2": "ns2.umsa.bo",
                    "whois_fecha_reserva": "2001-01-01",
                    "whois_fecha_corte": "2027-06-01",
                    "whois_titular": "Persona Titular Privada",
                    "whois_email": "privado@umsa.bo",
                    "whois_telefono": "+591 2 2440000",
                    "whois_contacto_admin": "Admin Privado",
                    "whois_contacto_tecnico": "Tech Privado",
                    "whois_contacto_financiero": "Fin Privado",
                    "whois_raw_json": "{}",
                }
            ]
        }
    )

    stats1 = run_whois_refresh(runner, wh, domains=["www.umsa.bo", "umsa.bo"], today=today)
    assert stats1 == {"roots_queried": 1, "records_saved": 1}

    # Public table MUST NOT contain PII fields
    pub_rows = wh.query_dicts("SELECT * FROM whois_public")
    assert len(pub_rows) == 1
    assert pub_rows[0]["domain"] == "umsa.bo"
    assert "whois_email" not in pub_rows[0]
    assert "whois_titular" not in pub_rows[0]

    # Private table holds PII separately
    priv_rows = wh.query_dicts("SELECT * FROM whois_private")
    assert len(priv_rows) == 1
    assert priv_rows[0]["whois_email"] == "privado@umsa.bo"

    # Second run on same day skips umsa.bo because fecha_corte is 2027-06-01
    stats2 = run_whois_refresh(runner, wh, domains=["umsa.bo"], today=today)
    assert stats2 == {"roots_queried": 0, "records_saved": 0}


def test_full_pipeline_warehouse_vault_indicators_and_exporters(tmp_path):
    wh = Warehouse(tmp_path / "warehouse")
    vault = ContentVault(tmp_path / "vault")

    fake_warc = tmp_path / "sample.warc.gz"
    fake_warc.write_bytes(b"warc-binary-payload")
    warc_sha = hashlib.sha256(b"warc-binary-payload").hexdigest()

    fake_png = tmp_path / "sample.png"
    fake_png.write_bytes(b"\x89PNG-fake")
    png_sha = hashlib.sha256(b"\x89PNG-fake").hexdigest()

    runner = FakeRunner(
        {
            ("datasets/crtsh", "crtsh-db-csv"): [
                {"ok": "True", "crt_subdomain": "portal.umsa.bo"},
            ],
            ("datasets/dnslookup", None): [{"ok": "True", "raw_output": "200.87.10.10"}],
            ("datasets/ipguide", None): [
                {
                    "ok": "True",
                    "ipg_network_cidr": "200.87.0.0/16",
                    "ipg_network_autonomous_system_asn": "6568",
                    "ipg_network_autonomous_system_organization": "ENTEL S.A.",
                    "ipg_location_country": "Bolivia",
                    "ipg_location_city": "La Paz",
                }
            ],
            ("datasets/ping", None): [{"ok": "True", "ping_avg": "14.5"}],
            ("datasets/site-meta", None): [
                {
                    "ok": "True",
                    "meta_http_status": "200",
                    "meta_server": "nginx",
                    "meta_title": "UMSA",
                    "meta_final_url": "https://umsa.bo/",
                    "meta_external_domains": "agetic.gob.bo;fonts.googleapis.com",
                }
            ],
            ("datasets/tls-audit", None): [
                {
                    "ok": "True",
                    "tls_version": "TLSv1.3",
                    "tls_cipher": "TLS_AES_256_GCM_SHA384",
                    "tls_cert_valid": "True",
                    "tls_validation_error": "",
                    "tls_subject_cn": "umsa.bo",
                    "tls_issuer": "Let's Encrypt",
                    "tls_not_before": "2026-11-01T00:00:00+00:00",
                    "tls_not_after": "2027-02-01T00:00:00+00:00",
                    "tls_days_to_expiry": "48",
                    "tls_san_count": "2",
                }
            ],
            ("datasets/tech-detect", None): [
                {
                    "ok": "True",
                    "tech_name": "WordPress",
                    "tech_category": "CMS",
                    "tech_version": "6.5",
                    "tech_evidence": "meta:generator",
                }
            ],
            ("datasets/dns-sec", None): [
                {
                    "ok": "True",
                    "dns_has_spf": "True",
                    "dns_has_dmarc": "True",
                    "dns_has_caa": "False",
                    "dns_has_dnssec": "False",
                }
            ],
            ("datasets/wayback-cdx", None): [
                {"ok": "True", "wb_total_snapshots": "42", "wb_first_capture": "20150101000000"}
            ],
            ("datasets/warc-crawl", None): [
                {
                    "ok": "True",
                    "warc_path": str(fake_warc),
                    "warc_sha256": warc_sha,
                    "warc_pages_captured": "5",
                }
            ],
            ("datasets/web-snapshot", None): [
                {
                    "ok": "True",
                    "snap_final_url": "https://umsa.bo/",
                    "snap_rendered_title": "UMSA",
                    "snap_requests_count": "12",
                    "snap_third_party_count": "2",
                    "snap_third_party_domains": "fonts.googleapis.com;cdn.jsdelivr.net",
                    "snap_screenshot_path": str(fake_png),
                    "snap_screenshot_sha256": png_sha,
                }
            ],
        }
    )

    disc = run_discovery(runner, wh, seed_domains=["umsa.bo"], crtsh_source="db")
    assert disc["discovered_total"] == 2

    mon = run_monitor(runner, wh, domains=["umsa.bo"], max_workers=2)
    assert mon == {"hosts_checked": 1, "tls_audited": 1}

    prof = run_web_profile(runner, wh, domains=["umsa.bo"], max_workers=2)
    assert prof["tech_stack"] == 1
    assert prof["web_graph_edges"] == 2

    arch = run_archive(runner, wh, vault, domains=["umsa.bo"], engine="wget", depth=1, include_snapshot=True)
    assert arch == {"warcs_archived": 1, "snapshots_captured": 1, "wayback_submitted": 0}
    assert (tmp_path / "vault" / "sha256" / warc_sha[:2] / f"{warc_sha}.warc.gz").is_file()
    assert (tmp_path / "vault" / "sha256" / png_sha[:2] / f"{png_sha}.png").is_file()

    # Add private WHOIS row and verify public export NEVER leaks it
    wh.append_rows("whois_private", [{"domain": "umsa.bo", "whois_email": "secret@umsa.bo"}])

    indicators = compute_indicators(wh)
    assert indicators["catalog"]["bo_domains"] == 2
    assert indicators["network_sovereignty"]["hosted_in_bolivia"] == 1
    assert indicators["archiving"]["total_warcs"] == 1

    export_dir = tmp_path / "exports" / "public_snapshot"
    manifest = export_public_snapshot(wh, export_dir)
    assert manifest["tlp"] == "TLP:CLEAR"
    assert not any(t["table"] == "whois_private" for t in manifest["tables"])
    assert (export_dir / "dataset-metadata.json").is_file()
    assert not (export_dir / "whois_private.parquet").exists()

    # Dry-run checks for Kaggle, rclone (Google Drive / R2 / S3), and Hugging Face
    kaggle_cmd = publish_to_kaggle(export_dir, dry_run=True)
    assert kaggle_cmd[:3] == ["kaggle", "datasets", "version"]

    rclone_cmd = sync_with_rclone(tmp_path / "warehouse", "gdrive:bolivia-web-observatory/public", dry_run=True)
    assert "--exclude" in rclone_cmd and "whois_private/**" in rclone_cmd

    rclone_priv_cmd = sync_with_rclone(
        tmp_path / "warehouse", "gdrive:bolivia-web-observatory/private", include_private=True, dry_run=True
    )
    assert "whois_private/**" not in rclone_priv_cmd

    hf_info = publish_to_huggingface(export_dir, "andreschirinos/bolivia-web-observatory", dry_run=True)
    assert hf_info["repo_type"] == "dataset" and hf_info["dry_run"] is True


def test_vault_rejects_corrupted_sha256(tmp_path):
    vault = ContentVault(tmp_path / "vault")
    f = tmp_path / "bad.warc.gz"
    f.write_bytes(b"actual-data")
    with pytest.raises(ValueError, match="SHA-256 mismatch"):
        vault.ingest(f, expected_sha256="0" * 64)


def test_gitignore_excludes_warehouse_and_vault():
    proc = subprocess.run(
        [
            "git",
            "check-ignore",
            "warehouse/test.parquet",
            "vault/sha256/ab/test.warc.gz",
            "exports/public_snapshot/a.parquet",
            "state/site_state.json",
            "dashboard/index.html",
        ],
        cwd=OBS_ROOT,
        capture_output=True,
        text=True,
        check=False,
    )
    assert proc.returncode == 0
    ignored = proc.stdout.splitlines()
    assert len(ignored) == 5

    src_proc = subprocess.run(
        ["git", "check-ignore", "src/observatory/dashboard/builder.py"],
        cwd=OBS_ROOT,
        capture_output=True,
        text=True,
        check=False,
    )
    assert src_proc.returncode != 0
