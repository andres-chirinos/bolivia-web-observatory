#!/usr/bin/env python3
"""Command-line interface (`observatory-cli`) for bolivia-web-observatory."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from observatory.campaigns.archive import run_archive
from observatory.campaigns.archive_changed import run_monitor_and_conditional_archive
from observatory.campaigns.discover import run_discovery
from observatory.campaigns.monitor import run_monitor
from observatory.campaigns.web_profile import run_web_profile
from observatory.campaigns.whois_refresh import run_whois_refresh
from observatory.config import WhitelistConfig, load_config, load_seed_lines, load_whitelist
from observatory.dashboard.builder import build_dashboard
from observatory.exporters.public_bundle import (
    export_public_snapshot,
    publish_to_huggingface,
    publish_to_kaggle,
    sync_with_rclone,
)
from observatory.metrics.build_indicators import write_indicators_json
from observatory.odkn_runner import ODKNToolRunner
from observatory.storage import ContentVault, Warehouse


def _resolve_domains(
    args: argparse.Namespace,
    warehouse: Warehouse,
    whitelist: WhitelistConfig | None = None,
) -> list[str]:
    domains: list[str] = []
    if getattr(args, "domain", None):
        domains.extend(args.domain)
    if getattr(args, "seeds", None):
        domains.extend(load_seed_lines([Path(p) for p in args.seeds]))
        if whitelist is not None:
            domains.extend(whitelist.all_domains())
    if not domains:
        domains = warehouse.list_known_domains()
        if whitelist is not None:
            domains.extend(whitelist.all_domains())
    return sorted({d.strip().lower() for d in domains if d.strip()})


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="observatory-cli",
        description="Observatorio de la Web Boliviana — orquestador ODKN v0.4 sobre crtsh_scanner.",
    )
    parser.add_argument("--config", default=None, help="Ruta a config/campaigns.yaml")
    parser.add_argument("--bundle", default=None, help="Override ruta al bundle ODKN crtsh_scanner")
    parser.add_argument("--whitelist", default=None, help="Override ruta a config/whitelist.yaml")
    sub = parser.add_subparsers(dest="command", required=True)

    # discover
    p_disc = sub.add_parser("discover", help="Descubre dominios desde seeds + NIC.BO + crt.sh (db/web)")
    p_disc.add_argument("--seeds", nargs="+", required=True, help="Archivo(s) de dominios semilla")
    p_disc.add_argument("--keywords", nargs="+", default=None, help="Archivo(s) de palabras clave NIC.BO")
    p_disc.add_argument("--crtsh-source", choices=("db", "web"), default=None)
    p_disc.add_argument("--export-bo-seeds", default=None, help="Actualiza archivo .txt de dominios .bo descubiertos")
    p_disc.add_argument("--max-per-root", type=int, default=12, help="Máximo de subdominios exportados por raíz")
    p_disc.add_argument("--max-export", type=int, default=None, help="Tope total de dominios en el archivo exportado")
    p_disc.add_argument("--verify-dns", action="store_true", help="Verifica DNS activo antes de exportar a discovered_bo.txt")

    # whois-refresh
    p_whois = sub.add_parser("whois-refresh", help="Refresca WHOIS .bo vencidos (fecha_corte <= hoy) con split TLP")
    p_whois.add_argument("--domain", nargs="+", default=None)
    p_whois.add_argument("--seeds", nargs="+", default=None)
    p_whois.add_argument("--max-roots", type=int, default=None, help="Tope de etiquetas raíz NIC.BO por corrida")

    # monitor
    p_mon = sub.add_parser("monitor", help="Monitoreo concurrente DNS/IP/Ping/HTTP/TLS")
    p_mon.add_argument("--domain", nargs="+", default=None)
    p_mon.add_argument("--seeds", nargs="+", default=None)
    p_mon.add_argument("--workers", type=int, default=None)

    # monitor-and-archive (change-aware monitoring + conditional Wayback/WARC)
    p_ma = sub.add_parser(
        "monitor-and-archive",
        help="Monitorea sitios, detecta caídas/cambios y archiva en Wayback/WARC según archiving_policy",
    )
    p_ma.add_argument("--domain", nargs="+", default=None)
    p_ma.add_argument("--seeds", nargs="+", default=None)
    p_ma.add_argument("--workers", type=int, default=None)
    p_ma.add_argument("--state-file", default=None)
    p_ma.add_argument("--no-local-warc", action="store_true", help="Desactiva captura WARC local en esta corrida")
    p_ma.add_argument("--max-saves", type=int, default=None, help="Override del tope de archivados por corrida")
    p_ma.add_argument("--prune-unlisted", action="store_true", help="Elimina de site_state.json dominios que ya no están en seeds/whitelist")

    # profile
    p_prof = sub.add_parser("profile", help="Perfila stack (tech-detect), metadatos/grafo, dns-sec y wayback-cdx")
    p_prof.add_argument("--domain", nargs="+", default=None)
    p_prof.add_argument("--seeds", nargs="+", default=None)
    p_prof.add_argument("--workers", type=int, default=None)
    p_prof.add_argument("--state-file", default=None)
    p_prof.add_argument("--only-missing", action="store_true", help="Perfila solo sitios sin tecnologías/Wayback en estado")

    # archive
    p_arch = sub.add_parser("archive", help="Archiva sitios en WARC (wget o browser) + bóveda SHA-256 + opcional Wayback Save")
    p_arch.add_argument("--domain", nargs="+", default=None)
    p_arch.add_argument("--seeds", nargs="+", default=None)
    p_arch.add_argument("--engine", choices=("wget", "browser"), default="wget")
    p_arch.add_argument("--depth", type=int, default=1)
    p_arch.add_argument("--snapshot", action="store_true")
    p_arch.add_argument("--wayback-save", action="store_true")

    # build-dashboard
    p_dash = sub.add_parser("build-dashboard", help="Genera dashboard estático HTML/CSS/JS + data.json para GitHub Pages")
    p_dash.add_argument("--state-file", default=None)
    p_dash.add_argument("--out-dir", default=None)
    p_dash.add_argument("--astro-data-out", default=None, help="Escribe también el payload JSON para el dashboard Astro")

    # indicators
    p_ind = sub.add_parser("indicators", help="Calcula indicadores agregados DuckDB (TLP:CLEAR)")
    p_ind.add_argument("--out", default=None)

    # export-public
    p_exp = sub.add_parser("export-public", help="Exporta tablas TLP:CLEAR + dataset-metadata.json para Kaggle/HF")
    p_exp.add_argument("--out-dir", default=None)

    # sync
    p_sync = sub.add_parser("sync", help="Publica o sincroniza hacia Kaggle, Google Drive/R2/S3 (rclone) o Hugging Face")
    p_sync.add_argument("--target", choices=("kaggle", "rclone", "hf"), required=True)
    p_sync.add_argument("--source", choices=("public", "warehouse", "vault"), default="public")
    p_sync.add_argument("--remote", default=None)
    p_sync.add_argument("--include-private", action="store_true")
    p_sync.add_argument("--create", action="store_true")
    p_sync.add_argument("--message", default="Update Bolivia Web Observatory snapshot")
    p_sync.add_argument("--dry-run", action="store_true")

    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)

    cfg = load_config(Path(args.config) if args.config else None)
    wl_path = Path(args.whitelist).resolve() if args.whitelist else cfg.whitelist_file
    whitelist = load_whitelist(wl_path)
    bundle_path = Path(args.bundle).resolve() if args.bundle else cfg.bundle_path

    warehouse = Warehouse(cfg.warehouse_dir)
    vault = ContentVault(cfg.vault_dir)
    runner = ODKNToolRunner(bundle_path, binary_path=cfg.binary_path, min_trust=cfg.min_trust)

    if args.command == "discover":
        seed_domains = load_seed_lines([Path(p) for p in args.seeds])
        nic_kw = load_seed_lines([Path(p) for p in args.keywords]) if args.keywords else []
        res = run_discovery(
            runner,
            warehouse,
            seed_domains=seed_domains,
            nic_keywords=nic_kw,
            crtsh_source=args.crtsh_source or cfg.crtsh_source,
            export_bo_seed_file=args.export_bo_seeds,
            max_per_root=args.max_per_root,
            max_export_domains=args.max_export,
            verify_dns=bool(args.verify_dns),
        )
        print(json.dumps(res, indent=2))
        return 0

    if args.command == "whois-refresh":
        domains = _resolve_domains(args, warehouse, whitelist)
        res = run_whois_refresh(runner, warehouse, domains=domains, max_roots=args.max_roots)
        print(json.dumps(res, indent=2))
        return 0

    if args.command == "monitor":
        domains = _resolve_domains(args, warehouse, whitelist)
        res = run_monitor(
            runner,
            warehouse,
            domains=domains,
            max_workers=args.workers or cfg.max_workers,
            whitelist=whitelist,
            host_resolution=cfg.host_resolution,
        )
        print(json.dumps(res, indent=2))
        return 0

    if args.command == "monitor-and-archive":
        from dataclasses import replace

        domains = _resolve_domains(args, warehouse, whitelist)
        sf = Path(args.state_file) if args.state_file else cfg.state_file
        policy = cfg.archiving_policy
        if getattr(args, "no_local_warc", False):
            policy = replace(policy, save_local_warc=False)
        if getattr(args, "max_saves", None) is not None:
            policy = replace(policy, max_saves_per_run=args.max_saves)
        res = run_monitor_and_conditional_archive(
            runner,
            warehouse,
            vault,
            domains=domains,
            state_file=sf,
            policy=policy,
            max_workers=args.workers or cfg.max_workers,
            whitelist=whitelist,
            host_resolution=cfg.host_resolution,
            prune_unlisted=bool(args.prune_unlisted),
        )
        print(json.dumps(res, indent=2))
        return 0

    if args.command == "profile":
        domains = _resolve_domains(args, warehouse, whitelist)
        sf = Path(args.state_file) if args.state_file else cfg.state_file
        res = run_web_profile(
            runner,
            warehouse,
            domains=domains,
            max_workers=args.workers or cfg.max_workers,
            state_file=sf,
            whitelist=whitelist,
            only_missing=bool(args.only_missing),
        )
        print(json.dumps(res, indent=2))
        return 0

    if args.command == "archive":
        domains = _resolve_domains(args, warehouse, whitelist)
        res = run_archive(
            runner,
            warehouse,
            vault,
            domains=domains,
            engine=args.engine,
            depth=args.depth,
            include_snapshot=args.snapshot,
            submit_wayback=args.wayback_save,
        )
        print(json.dumps(res, indent=2))
        return 0

    if args.command == "build-dashboard":
        sf = Path(args.state_file) if args.state_file else cfg.state_file
        out_dir = Path(args.out_dir) if args.out_dir else cfg.dashboard_dir
        payload = build_dashboard(sf, out_dir, warehouse=warehouse, whitelist=whitelist)
        astro_out = None
        if args.astro_data_out:
            astro_path = Path(args.astro_data_out)
            astro_path.parent.mkdir(parents=True, exist_ok=True)
            astro_path.write_text(json.dumps(payload, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
            astro_out = str(astro_path)
        print(json.dumps({"dashboard_dir": str(out_dir), "astro_data_out": astro_out, "summary": payload["summary"]}, indent=2))
        return 0

    if args.command == "indicators":
        out_path = Path(args.out) if args.out else (cfg.exports_dir / "indicators.json")
        data = write_indicators_json(warehouse, out_path)
        print(json.dumps(data, indent=2, default=str))
        return 0

    if args.command == "export-public":
        out_dir = Path(args.out_dir) if args.out_dir else (cfg.exports_dir / "public_snapshot")
        kcfg = cfg.publishing.get("kaggle") or {}
        manifest = export_public_snapshot(
            warehouse,
            out_dir,
            kaggle_slug=str(kcfg.get("dataset_slug", "andreschirinos/bolivia-web-observatory")),
            title=str(kcfg.get("title", "Observatorio de la Web Boliviana (Datos Públicos TLP:CLEAR)")),
            license_name=str(kcfg.get("license", "CC-BY-4.0")),
        )
        print(json.dumps(manifest, indent=2))
        return 0

    if args.command == "sync":
        public_dir = cfg.exports_dir / "public_snapshot"
        if args.target == "kaggle":
            if args.source != "public":
                raise SystemExit("Kaggle solo acepta --source public (TLP:CLEAR sin PII).")
            cmd = publish_to_kaggle(public_dir, message=args.message, create_new=args.create, dry_run=args.dry_run)
            print(json.dumps({"target": "kaggle", "dry_run": args.dry_run, "command": cmd}, indent=2))
            return 0

        if args.target == "hf":
            if args.source != "public":
                raise SystemExit("Hugging Face solo acepta --source public (TLP:CLEAR sin PII).")
            repo_id = str((cfg.publishing.get("huggingface") or {}).get("repo_id", "andreschirinos/bolivia-web-observatory"))
            info = publish_to_huggingface(public_dir, repo_id=repo_id, commit_message=args.message, dry_run=args.dry_run)
            print(json.dumps(info, indent=2))
            return 0

        if args.target == "rclone":
            rcfg = cfg.publishing.get("rclone") or {}
            src_map = {
                "public": (public_dir, rcfg.get("public_remote", "gdrive:bolivia-web-observatory/public")),
                "warehouse": (cfg.warehouse_dir, rcfg.get("private_remote", "gdrive:bolivia-web-observatory/private")),
                "vault": (cfg.vault_dir, rcfg.get("vault_remote", "gdrive:bolivia-web-observatory/vault")),
            }
            src_dir, default_remote = src_map[args.source]
            remote = args.remote or default_remote
            cmd = sync_with_rclone(
                src_dir,
                remote=remote,
                include_private=args.include_private,
                dry_run=args.dry_run,
            )
            print(json.dumps({"target": "rclone", "dry_run": args.dry_run, "command": cmd}, indent=2))
            return 0

    return 2


if __name__ == "__main__":
    raise SystemExit(main())
