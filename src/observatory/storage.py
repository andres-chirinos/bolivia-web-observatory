"""DuckDB + partitioned Parquet warehouse and content-addressed SHA-256 vault.

All files under `warehouse/` and `vault/` are intentionally excluded from Git
(`.gitignore`) and designed to be synced to external storage (Kaggle for
TLP:CLEAR datasets; Google Drive / Cloudflare R2 / S3 via rclone for full
warehouse + private WHOIS + binary WARC/PNG vault).
"""

from __future__ import annotations

import datetime
import hashlib
import shutil
import uuid
from pathlib import Path
from typing import Any

import duckdb
import pyarrow as pa
import pyarrow.parquet as pq

# Strict classification boundary between open (TLP:CLEAR) and restricted (TLP:GREEN) tables
PUBLIC_TABLES = (
    "domains_catalog",
    "whois_public",
    "network_metrics",
    "tls_audit",
    "tech_stack",
    "site_meta",
    "dns_sec",
    "wayback_cdx",
    "wayback_saves",
    "warc_manifests",
    "web_snapshots",
    "web_graph_edges",
)

PRIVATE_TABLES = (
    "whois_private",  # TLP:GREEN — contains NIC.BO titular/email/phone/contact PII
)


def _utc_date_partition(dt: datetime.date | None = None) -> str:
    d = dt or datetime.datetime.now(datetime.timezone.utc).date()
    return d.isoformat()


class Warehouse:
    """Parquet-backed analytical store queryable with DuckDB."""

    def __init__(self, base_dir: Path) -> None:
        self.base_dir = Path(base_dir).resolve()
        self.base_dir.mkdir(parents=True, exist_ok=True)

    def table_dir(self, table_name: str) -> Path:
        if table_name not in PUBLIC_TABLES and table_name not in PRIVATE_TABLES:
            raise ValueError(f"Unknown warehouse table: {table_name!r}")
        d = self.base_dir / table_name
        d.mkdir(parents=True, exist_ok=True)
        return d

    def append_rows(
        self,
        table_name: str,
        rows: list[dict[str, Any]],
        *,
        partition_date: datetime.date | None = None,
    ) -> Path | None:
        if not rows:
            return None
        part_dir = self.table_dir(table_name) / f"dt={_utc_date_partition(partition_date)}"
        part_dir.mkdir(parents=True, exist_ok=True)

        # Normalize all keys across batch to preserve consistent PyArrow schema
        all_keys: list[str] = []
        for row in rows:
            for k in row.keys():
                if k not in all_keys:
                    all_keys.append(k)
        normalized = [{k: row.get(k) for k in all_keys} for row in rows]

        table = pa.Table.from_pylist(normalized)
        out_path = part_dir / f"part-{uuid.uuid4().hex[:12]}.parquet"
        pq.write_table(table, out_path, compression="zstd")
        return out_path

    def has_data(self, table_name: str) -> bool:
        tdir = self.base_dir / table_name
        return tdir.is_dir() and any(tdir.rglob("*.parquet"))

    def query_df(self, sql: str):
        con = duckdb.connect(database=":memory:")
        try:
            for t in (*PUBLIC_TABLES, *PRIVATE_TABLES):
                tdir = self.base_dir / t
                if tdir.is_dir() and any(tdir.rglob("*.parquet")):
                    glob_pat = str(tdir / "**" / "*.parquet").replace("'", "''")
                    con.execute(
                        f"CREATE VIEW {t} AS SELECT * FROM read_parquet('{glob_pat}', hive_partitioning=true, union_by_name=true)"
                    )
            return con.execute(sql).fetchdf()
        finally:
            con.close()

    def query_dicts(self, sql: str) -> list[dict[str, Any]]:
        df = self.query_df(sql)
        return df.to_dict(orient="records")

    def list_known_domains(self) -> list[str]:
        if not self.has_data("domains_catalog"):
            return []
        rows = self.query_dicts("SELECT DISTINCT domain FROM domains_catalog WHERE domain IS NOT NULL AND domain <> '' ORDER BY domain")
        return [str(r["domain"]) for r in rows]


class ContentVault:
    """Content-addressed storage (`vault/sha256/<ab>/<sha256><ext>`) for WARCs, CDX, and PNGs."""

    def __init__(self, base_dir: Path) -> None:
        self.base_dir = Path(base_dir).resolve()
        self.base_dir.mkdir(parents=True, exist_ok=True)

    @staticmethod
    def sha256_file(path: Path) -> str:
        h = hashlib.sha256()
        with path.open("rb") as f:
            for chunk in iter(lambda: f.read(65536), b""):
                h.update(chunk)
        return h.hexdigest()

    def ingest(
        self,
        source_path: Path,
        *,
        expected_sha256: str | None = None,
        suffix: str | None = None,
        move: bool = False,
    ) -> dict[str, Any]:
        src = Path(source_path)
        if not src.is_file():
            raise FileNotFoundError(f"Vault source file not found: {src}")

        digest = self.sha256_file(src)
        if expected_sha256 and digest.lower() != expected_sha256.lower():
            raise ValueError(f"SHA-256 mismatch for {src}: expected {expected_sha256}, got {digest}")

        ext = suffix if suffix is not None else "".join(src.suffixes)
        dest = self.base_dir / "sha256" / digest[:2] / f"{digest}{ext}"
        dest.parent.mkdir(parents=True, exist_ok=True)

        if not dest.exists():
            if move:
                shutil.move(str(src), str(dest))
            else:
                shutil.copy2(str(src), str(dest))
        elif move and src.resolve() != dest.resolve():
            src.unlink(missing_ok=True)

        rel = dest.relative_to(self.base_dir).as_posix()
        return {
            "vault_rel_path": rel,
            "vault_abs_path": str(dest),
            "sha256": digest,
            "bytes": dest.stat().st_size,
        }
