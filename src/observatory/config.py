"""Configuration, host-resolution rules, and curated whitelist loader for bolivia-web-observatory."""

from __future__ import annotations

import shutil
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import yaml

from observatory.change_detector import ArchivingPolicy


DEFAULT_FALLBACK_PREFIXES: tuple[str, ...] = ("", "www.", "web.", "portal.", "inicio.")


@dataclass(frozen=True)
class HostResolutionConfig:
    fallback_prefixes: tuple[str, ...] = DEFAULT_FALLBACK_PREFIXES
    allow_http_fallback: bool = True

    @classmethod
    def from_dict(cls, raw: dict[str, Any] | None) -> HostResolutionConfig:
        d = raw or {}
        raw_prefixes = d.get("fallback_prefixes")
        if isinstance(raw_prefixes, list) and raw_prefixes:
            prefixes = tuple(str(p).strip().lower() for p in raw_prefixes)
        else:
            prefixes = DEFAULT_FALLBACK_PREFIXES
        return cls(
            fallback_prefixes=prefixes,
            allow_http_fallback=bool(d.get("allow_http_fallback", True)),
        )


@dataclass(frozen=True)
class WhitelistCategory:
    id: str
    label: str
    description: str = ""
    order: int = 99


@dataclass(frozen=True)
class WhitelistPortal:
    domain: str
    name: str
    category: str
    preferred_host: str = ""
    priority: int = 999
    featured: bool = True


@dataclass(frozen=True)
class WhitelistConfig:
    categories: tuple[WhitelistCategory, ...] = ()
    portals_by_domain: dict[str, WhitelistPortal] = field(default_factory=dict)

    def get_portal(self, domain: str) -> WhitelistPortal | None:
        return self.portals_by_domain.get(domain.strip().lower())

    def get_category(self, category_id: str) -> WhitelistCategory | None:
        for cat in self.categories:
            if cat.id == category_id:
                return cat
        return None

    def all_domains(self) -> list[str]:
        return sorted(self.portals_by_domain.keys())

    def candidate_hosts(
        self,
        domain: str,
        host_res: HostResolutionConfig | None = None,
    ) -> list[str]:
        """Build ordered candidate hostnames (preferred_host, apex, and fallback wildcard prefixes)."""
        clean = domain.strip().lower()
        res = host_res or HostResolutionConfig()
        candidates: list[str] = []

        def _add(h: str) -> None:
            h_clean = h.strip().lower().rstrip(".")
            if h_clean and h_clean not in candidates:
                candidates.append(h_clean)

        portal = self.get_portal(clean)
        if portal and portal.preferred_host:
            _add(portal.preferred_host)

        # Known prefixes we should never stack (e.g. avoid `web.www.example.bo`)
        known_non_empty = {p for p in res.fallback_prefixes if p}
        already_prefixed = any(clean.startswith(p) for p in known_non_empty)

        for prefix in res.fallback_prefixes:
            if not prefix:
                _add(clean)
            elif not already_prefixed:
                _add(f"{prefix}{clean}")

        if clean not in candidates:
            _add(clean)
        return candidates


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
    whitelist_file: Path
    max_workers: int
    warc_depth: int
    warc_quota_mb: int
    warc_browser_depth: int
    warc_browser_max_pages: int
    host_resolution: HostResolutionConfig
    archiving_policy: ArchivingPolicy
    publishing: dict[str, Any]


def load_whitelist(path: Path | None) -> WhitelistConfig:
    if path is None or not path.is_file():
        return WhitelistConfig()
    raw = yaml.safe_load(path.read_text(encoding="utf-8")) or {}
    cats_raw = raw.get("categories") or []
    categories: list[WhitelistCategory] = []
    for idx, c in enumerate(cats_raw):
        if isinstance(c, dict) and c.get("id"):
            categories.append(
                WhitelistCategory(
                    id=str(c["id"]).strip(),
                    label=str(c.get("label") or c["id"]).strip(),
                    description=str(c.get("description") or "").strip(),
                    order=int(c.get("order", idx + 1)),
                )
            )
    categories.sort(key=lambda c: (c.order, c.label))

    portals_raw = raw.get("portals") or []
    portals_by_domain: dict[str, WhitelistPortal] = {}
    for idx, p in enumerate(portals_raw):
        if isinstance(p, dict) and p.get("domain"):
            dom = str(p["domain"]).strip().lower()
            portals_by_domain[dom] = WhitelistPortal(
                domain=dom,
                name=str(p.get("name") or dom).strip(),
                category=str(p.get("category") or "servicios_estatales").strip(),
                preferred_host=str(p.get("preferred_host") or "").strip().lower(),
                priority=int(p.get("priority", idx + 1)),
                featured=bool(p.get("featured", True)),
            )

    return WhitelistConfig(categories=tuple(categories), portals_by_domain=portals_by_domain)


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
    host_res = HostResolutionConfig.from_dict(raw.get("host_resolution"))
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
        whitelist_file=(root_dir / paths.get("whitelist_file", "config/whitelist.yaml")).resolve(),
        max_workers=int(exe.get("max_workers", 10)),
        warc_depth=int(exe.get("warc_depth", 1)),
        warc_quota_mb=int(exe.get("warc_quota_mb", 25)),
        warc_browser_depth=int(exe.get("warc_browser_depth", 1)),
        warc_browser_max_pages=int(exe.get("warc_browser_max_pages", 10)),
        host_resolution=host_res,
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
