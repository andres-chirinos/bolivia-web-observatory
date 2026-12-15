"""Configuration loader for bolivia-web-observatory."""

from __future__ import annotations

import shutil
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import yaml

from observatory.change_detector import ArchivingPolicy


@dataclass(frozen=True)
class ObservatoryConfig:
    root_dir: Path
    bundle_path: Path
    binary_path: str
    min_trust: str
    crtsh_source: str
    warehouse_dir: Path
    vault_dir: Path
    exports_dir: Path
    state_file: Path
    dashboard_dir: Path
    max_workers: int
    warc_depth: int
    warc_quota_mb: int
    warc_browser_depth: int
    warc_browser_max_pages: int
    archiving_policy: ArchivingPolicy
    publishing: dict[str, Any]


def load_config(config_path: Path | None = None) -> ObservatoryConfig:
    if config_path is None:
        root_dir = Path.cwd()
        candidate = root_dir / "config" / "campaigns.yaml"
    else:
        candidate = config_path.resolve()
        root_dir = candidate.parent.parent if candidate.parent.name == "config" else candidate.parent

    raw: dict[str, Any] = {}
    if candidate.is_file():
        raw = yaml.safe_load(candidate.read_text(encoding="utf-8")) or {}

    tk = raw.get("toolkit") or {}
    paths = raw.get("paths") or {}
    exe = raw.get("execution") or {}
    pub = raw.get("publishing") or {}
    arch_pol = ArchivingPolicy.from_dict(raw.get("archiving_policy"))

    bundle_rel = tk.get("bundle_path", "../crtsh_scanner")
    bundle_path = (root_dir / bundle_rel).resolve()

    bin_name = str(tk.get("binary_id", "recon-cli"))
    binary_path = shutil.which(bin_name) or bin_name

    return ObservatoryConfig(
        root_dir=root_dir,
        bundle_path=bundle_path,
        binary_path=binary_path,
        min_trust=str(tk.get("min_trust", "discovery")),
        crtsh_source=str(tk.get("crtsh_source", "db")),
        warehouse_dir=(root_dir / paths.get("warehouse_dir", "warehouse")).resolve(),
        vault_dir=(root_dir / paths.get("vault_dir", "vault")).resolve(),
        exports_dir=(root_dir / paths.get("exports_dir", "exports")).resolve(),
        state_file=(root_dir / paths.get("state_file", "state/site_state.json")).resolve(),
        dashboard_dir=(root_dir / paths.get("dashboard_dir", "dashboard")).resolve(),
        max_workers=int(exe.get("max_workers", 10)),
        warc_depth=int(exe.get("warc_depth", 1)),
        warc_quota_mb=int(exe.get("warc_quota_mb", 25)),
        warc_browser_depth=int(exe.get("warc_browser_depth", 1)),
        warc_browser_max_pages=int(exe.get("warc_browser_max_pages", 10)),
        archiving_policy=arch_pol,
        publishing=pub,
    )


def load_seed_lines(seed_files: list[Path]) -> list[str]:
    seen: set[str] = set()
    items: list[str] = []
    for path in seed_files:
        if not path.is_file():
            continue
        for line in path.read_text(encoding="utf-8").splitlines():
            clean = line.strip()
            if clean and not clean.startswith("#") and clean not in seen:
                seen.add(clean)
                items.append(clean)
    return items
