"""Web archiving campaign: WARC (wget or Playwright browser), PNG snapshots, SHA-256 vault ingest, and optional Wayback Save."""

from __future__ import annotations

import datetime
import os
import tempfile
from pathlib import Path
from typing import Any

from observatory.odkn_runner import ODKNToolRunner
from observatory.storage import ContentVault, Warehouse


def run_archive(
    runner: ODKNToolRunner,
    warehouse: Warehouse,
    vault: ContentVault,
    *,
    domains: list[str],
    engine: str = "wget",
    depth: int = 1,
    include_snapshot: bool = False,
    submit_wayback: bool = False,
    save_warc: bool = True,
    warc_timeout: int = 90,
) -> dict[str, int]:
    now_iso = datetime.datetime.now(datetime.timezone.utc).isoformat()
    warc_rows: list[dict[str, Any]] = []
    snap_rows: list[dict[str, Any]] = []
    wb_rows: list[dict[str, Any]] = []

    with tempfile.TemporaryDirectory(prefix="obs-archive-") as tmp_dir:
        tmp_path = Path(tmp_dir)

        for host in domains:
            url = host if host.startswith(("http://", "https://")) else f"https://{host}"

            # 1. WARC capture (wget lightweight or Playwright JS/SPA)
            if save_warc:
                try:
                    if engine == "browser":
                        rows = runner.run_csv(
                            "datasets/warc-browser",
                            {"target": url, "depth": str(depth)},
                            extra_flags_before_dd=["--out-dir", str(tmp_path / "warc-browser")],
                            timeout=warc_timeout,
                        )
                        if rows and rows[0].get("ok") == "True" and rows[0].get("wb_warc_path"):
                            r = rows[0]
                            v_warc = vault.ingest(
                                Path(r["wb_warc_path"]),
                                expected_sha256=r.get("wb_warc_sha256") or None,
                                suffix=".warc.gz",
                                move=True,
                            )
                            cdx_rel = ""
                            if r.get("wb_cdx_path") and Path(r["wb_cdx_path"]).is_file():
                                v_cdx = vault.ingest(Path(r["wb_cdx_path"]), suffix=".cdx", move=True)
                                cdx_rel = v_cdx["vault_rel_path"]
                            warc_rows.append(
                                {
                                    "archived_at": now_iso,
                                    "domain": host,
                                    "engine": "browser",
                                    "depth": depth,
                                    "warc_sha256": v_warc["sha256"],
                                    "warc_bytes": v_warc["bytes"],
                                    "vault_warc_rel": v_warc["vault_rel_path"],
                                    "vault_cdx_rel": cdx_rel,
                                    "pages_captured": int(r.get("wb_pages_captured") or 0),
                                    "resources_captured": int(r.get("wb_resources_captured") or 0),
                                }
                            )
                    else:
                        rows = runner.run_csv(
                            "datasets/warc-crawl",
                            {"target": url, "depth": str(depth)},
                            extra_flags_before_dd=["--out-dir", str(tmp_path / "warc-wget")],
                            timeout=warc_timeout,
                        )
                        if rows and rows[0].get("ok") == "True" and rows[0].get("warc_path"):
                            r = rows[0]
                            v_warc = vault.ingest(
                                Path(r["warc_path"]),
                                expected_sha256=r.get("warc_sha256") or None,
                                suffix=".warc.gz",
                                move=True,
                            )
                            cdx_rel = ""
                            if r.get("warc_cdx_path") and Path(r["warc_cdx_path"]).is_file():
                                v_cdx = vault.ingest(Path(r["warc_cdx_path"]), suffix=".cdx", move=True)
                                cdx_rel = v_cdx["vault_rel_path"]
                            warc_rows.append(
                                {
                                    "archived_at": now_iso,
                                    "domain": host,
                                    "engine": "wget",
                                    "depth": depth,
                                    "warc_sha256": v_warc["sha256"],
                                    "warc_bytes": v_warc["bytes"],
                                    "vault_warc_rel": v_warc["vault_rel_path"],
                                    "vault_cdx_rel": cdx_rel,
                                    "pages_captured": int(r.get("warc_pages_captured") or 0),
                                    "resources_captured": int(r.get("warc_pages_captured") or 0),
                                }
                            )
                except Exception:
                    pass

            # 2. Optional Playwright visual snapshot + third-party dependency capture
            if include_snapshot:
                try:
                    rows = runner.run_csv(
                        "datasets/web-snapshot",
                        {"target": url},
                        extra_flags_before_dd=["--out-dir", str(tmp_path / "snapshots")],
                        timeout=120,
                    )
                    if rows and rows[0].get("ok") == "True" and rows[0].get("snap_screenshot_path"):
                        r = rows[0]
                        v_png = vault.ingest(
                            Path(r["snap_screenshot_path"]),
                            expected_sha256=r.get("snap_screenshot_sha256") or None,
                            suffix=".png",
                            move=True,
                        )
                        snap_rows.append(
                            {
                                "captured_at": now_iso,
                                "domain": host,
                                "snap_final_url": r.get("snap_final_url", ""),
                                "snap_rendered_title": r.get("snap_rendered_title", ""),
                                "snap_requests_count": int(r.get("snap_requests_count") or 0),
                                "snap_third_party_count": int(r.get("snap_third_party_count") or 0),
                                "snap_third_party_domains": r.get("snap_third_party_domains", ""),
                                "vault_png_rel": v_png["vault_rel_path"],
                                "screenshot_sha256": v_png["sha256"],
                                "screenshot_bytes": v_png["bytes"],
                            }
                        )
                except Exception:
                    pass

            # 3. Optional Wayback Save Page Now submission (operator credentials out-of-band)
            if submit_wayback:
                try:
                    ia_env = {}
                    if os.environ.get("IA_ACCESS_KEY") and os.environ.get("IA_SECRET_KEY"):
                        ia_env = {
                            "IA_ACCESS_KEY": os.environ["IA_ACCESS_KEY"],
                            "IA_SECRET_KEY": os.environ["IA_SECRET_KEY"],
                        }
                    rows = runner.run_csv("datasets/wayback-save", {"target": url}, extra_env=ia_env, timeout=30)
                    if rows:
                        wb_rows.append({"submitted_at": now_iso, "domain": host, **rows[0]})
                except Exception:
                    pass

    warehouse.append_rows("warc_manifests", warc_rows)
    warehouse.append_rows("web_snapshots", snap_rows)
    warehouse.append_rows("wayback_saves", wb_rows)
    return {
        "warcs_archived": len(warc_rows),
        "snapshots_captured": len(snap_rows),
        "wayback_submitted": len(wb_rows),
    }
