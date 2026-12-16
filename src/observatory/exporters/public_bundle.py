"""Export TLP:CLEAR observatory snapshots and sync `warehouse/` / `vault/` to external backends.

Supported external destinations (keeping `warehouse/` and `vault/` out of Git):
  - Kaggle Datasets (`dataset-metadata.json` + consolidated Parquet files — TLP:CLEAR only)
  - Google Drive / Cloudflare R2 / S3 / B2 via `rclone` (public snapshot, private warehouse, or binary WARC vault)
  - Hugging Face Datasets (`huggingface_hub` — TLP:CLEAR only)
"""

from __future__ import annotations

import datetime
import hashlib
import json
import shutil
import subprocess
from pathlib import Path
from typing import Any

import duckdb

from observatory.metrics.build_indicators import write_indicators_json
from observatory.storage import PRIVATE_TABLES, PUBLIC_TABLES, Warehouse

FORBIDDEN_PUBLIC_COLUMNS = {
    "whois_titular",
    "whois_email",
    "whois_telefono",
    "whois_contacto_admin",
    "whois_contacto_tecnico",
    "whois_contacto_financiero",
    "whois_raw_json",
}


def _sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def export_public_snapshot(
    warehouse: Warehouse,
    out_dir: Path,
    *,
    kaggle_slug: str = "andreschirinos/bolivia-web-observatory",
    title: str = "Observatorio de la Web Boliviana (.bo)",
    license_name: str = "CC-BY-4.0",
) -> dict[str, Any]:
    """Consolidate ONLY `PUBLIC_TABLES` (TLP:CLEAR) into flat Parquet files + Kaggle metadata."""
    out_dir = Path(out_dir).resolve()
    out_dir.mkdir(parents=True, exist_ok=True)

    exported_files: list[dict[str, Any]] = []
    con = duckdb.connect(database=":memory:")
    try:
        for table_name in PUBLIC_TABLES:
            if not warehouse.has_data(table_name):
                continue
            tdir = warehouse.base_dir / table_name
            glob_pat = str(tdir / "**" / "*.parquet").replace("'", "''")
            rel = con.sql(f"SELECT * FROM read_parquet('{glob_pat}', hive_partitioning=true, union_by_name=true)")
            cols = set(rel.columns)
            leaked = cols & FORBIDDEN_PUBLIC_COLUMNS
            if leaked:
                raise RuntimeError(
                    f"PII safety guard tripped: public table {table_name!r} contains restricted columns {sorted(leaked)}"
                )

            dest_parquet = out_dir / f"{table_name}.parquet"
            dest_esc = str(dest_parquet).replace("'", "''")
            con.execute(
                f"COPY (SELECT * FROM read_parquet('{glob_pat}', hive_partitioning=true, union_by_name=true)) "
                f"TO '{dest_esc}' (FORMAT PARQUET, COMPRESSION ZSTD)"
            )
            exported_files.append(
                {
                    "table": table_name,
                    "file": dest_parquet.name,
                    "bytes": dest_parquet.stat().st_size,
                    "sha256": _sha256_file(dest_parquet),
                }
            )
    finally:
        con.close()

    # Analytical summary
    indicators_path = out_dir / "indicators.json"
    write_indicators_json(warehouse, indicators_path)

    # Kaggle Datasets metadata file (title must be 6-50 characters)
    safe_title = title.strip()[:50].strip()
    if len(safe_title) < 6:
        safe_title = "Observatorio de la Web Boliviana (.bo)"
    kaggle_meta = {
        "title": safe_title,
        "id": kaggle_slug,
        "licenses": [{"name": license_name}],
        "subtitle": "Censo, disponibilidad, tecnologías y respaldo de la web boliviana (.bo).",
        "keywords": ["bolivia", "web-observatory", "dns", "tls", "warc", "open-data", "odkn"],
    }
    (out_dir / "dataset-metadata.json").write_text(
        json.dumps(kaggle_meta, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )

    manifest = {
        "generated_at": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "tlp": "TLP:CLEAR",
        "excluded_private_tables": list(PRIVATE_TABLES),
        "tables": exported_files,
        "indicators_sha256": _sha256_file(indicators_path),
    }
    (out_dir / "manifest.json").write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return manifest


def _build_kaggle_env(base_env: dict[str, str] | None = None) -> dict[str, str]:
    import os

    env = dict(os.environ if base_env is None else base_env)
    # Kaggle CLI v1.8+ uses KAGGLE_API_TOKEN (single KGAT_* token); also accept KAGGLE_TOKEN alias.
    if not env.get("KAGGLE_API_TOKEN") and env.get("KAGGLE_TOKEN"):
        env["KAGGLE_API_TOKEN"] = env["KAGGLE_TOKEN"]
    return env


def has_kaggle_credentials(env: dict[str, str] | None = None) -> bool:
    e = _build_kaggle_env(env)
    return bool(e.get("KAGGLE_API_TOKEN") or (e.get("KAGGLE_USERNAME") and e.get("KAGGLE_KEY")))


def publish_to_kaggle(
    export_dir: Path,
    *,
    message: str = "Update Bolivia Web Observatory snapshot",
    create_new: bool = False,
    dry_run: bool = False,
) -> list[str]:
    import sys

    export_dir = Path(export_dir).resolve()
    meta_path = export_dir / "dataset-metadata.json"
    if not meta_path.is_file():
        raise FileNotFoundError(f"Missing dataset-metadata.json in {export_dir}; run export-public first.")

    # Extra safety: verify no private WHOIS files are present in export_dir
    if any("whois_private" in p.name for p in export_dir.rglob("*")):
        raise RuntimeError("Refusing Kaggle publish: whois_private artifacts detected in export directory!")

    meta = json.loads(meta_path.read_text(encoding="utf-8"))
    slug = str(meta.get("id") or "").strip()

    create_cmd = ["kaggle", "datasets", "create", "-p", str(export_dir), "--dir-mode", "zip"]
    version_cmd = ["kaggle", "datasets", "version", "-p", str(export_dir), "-m", message, "--dir-mode", "zip"]
    cmd = create_cmd if create_new else version_cmd

    if dry_run:
        return cmd

    if not shutil.which("kaggle"):
        raise RuntimeError(
            "CLI `kaggle` no instalado. Instala con `pip install .[publish]` y configura "
            "`KAGGLE_API_TOKEN` (o `KAGGLE_TOKEN`) para el token único de Kaggle."
        )

    env = _build_kaggle_env()

    def _run_checked(c: list[str]) -> subprocess.CompletedProcess[str]:
        proc = subprocess.run(c, capture_output=True, text=True, env=env)
        if proc.stdout:
            print(proc.stdout, file=sys.stderr)
        if proc.stderr:
            print(proc.stderr, file=sys.stderr)
        return proc

    if create_new:
        proc = _run_checked(create_cmd)
        if proc.returncode != 0:
            raise subprocess.CalledProcessError(proc.returncode, create_cmd, output=proc.stdout, stderr=proc.stderr)
        return create_cmd

    # Check whether dataset already exists on Kaggle before choosing version vs create
    exists = True
    if slug:
        st = subprocess.run(["kaggle", "datasets", "status", slug], capture_output=True, text=True, env=env)
        if st.returncode != 0:
            exists = False
            if st.stdout or st.stderr:
                print(f"[kaggle status {slug}]: {st.stdout.strip()} {st.stderr.strip()}", file=sys.stderr)

    chosen = version_cmd if exists else create_cmd
    proc = _run_checked(chosen)
    if proc.returncode == 0:
        return chosen

    # If version failed because the dataset doesn't exist yet, fall back once to create
    if chosen is version_cmd:
        combined = f"{proc.stdout}\n{proc.stderr}".lower()
        if any(tok in combined for tok in ("404", "not found", "does not exist", "403")):
            proc2 = _run_checked(create_cmd)
            if proc2.returncode == 0:
                return create_cmd
            raise subprocess.CalledProcessError(proc2.returncode, create_cmd, output=proc2.stdout, stderr=proc2.stderr)

    raise subprocess.CalledProcessError(proc.returncode, chosen, output=proc.stdout, stderr=proc.stderr)


def sync_with_rclone(
    source_dir: Path,
    remote: str,
    *,
    include_private: bool = False,
    dry_run: bool = False,
) -> list[str]:
    """Sync local `warehouse/`, `vault/`, or `exports/` to Google Drive, S3, Cloudflare R2, etc."""
    source_dir = Path(source_dir).resolve()
    if not source_dir.is_dir():
        raise FileNotFoundError(f"Source directory does not exist: {source_dir}")

    cmd = ["rclone", "copy", str(source_dir), remote, "--transfers", "4", "--checkers", "8"]
    if not include_private:
        cmd.extend(["--exclude", "whois_private/**"])
    if dry_run:
        cmd.append("--dry-run")
        return cmd

    if not shutil.which("rclone"):
        raise RuntimeError("Binario `rclone` no encontrado. Instala rclone y configura tu remoto (ej. `rclone config` para Google Drive/R2/S3).")
    subprocess.run(cmd, check=True)
    return cmd


def publish_to_huggingface(
    export_dir: Path,
    repo_id: str,
    *,
    commit_message: str = "Update Bolivia Web Observatory TLP:CLEAR snapshot",
    dry_run: bool = False,
) -> dict[str, Any]:
    export_dir = Path(export_dir).resolve()
    if any("whois_private" in p.name for p in export_dir.rglob("*")):
        raise RuntimeError("Refusing Hugging Face publish: whois_private artifacts detected in export directory!")

    info = {
        "repo_id": repo_id,
        "repo_type": "dataset",
        "folder_path": str(export_dir),
        "commit_message": commit_message,
        "dry_run": dry_run,
    }
    if dry_run:
        return info

    try:
        from huggingface_hub import HfApi
    except ModuleNotFoundError as exc:
        raise RuntimeError("Instala `pip install .[publish]` para subir a Hugging Face Datasets.") from exc

    api = HfApi()
    api.upload_folder(
        folder_path=str(export_dir),
        repo_id=repo_id,
        repo_type="dataset",
        commit_message=commit_message,
    )
    return info
