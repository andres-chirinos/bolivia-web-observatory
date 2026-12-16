"""Incremental NIC.BO WHOIS refresher with strict TLP:CLEAR / TLP:GREEN PII split.

Refactors the user's `whois_updater` workflow:
  - Evaluates `needs_whois_update(domain, latest_record)` (`fecha_corte <= today`)
  - Extracts registrable `.bo` root labels safely via `PublicSuffixList`
  - Invokes `datasets/whois-bo` through `ODKNToolRunner`
  - Splits non-personal registry metadata (`whois_public`, TLP:CLEAR) from
    personal titular/contact fields (`whois_private`, TLP:GREEN)
"""

from __future__ import annotations

import datetime
import re
from typing import Any

from publicsuffixlist import PublicSuffixList

from observatory.odkn_runner import ODKNToolRunner
from observatory.storage import Warehouse

_PSL = PublicSuffixList()

_BO_SUFFIXES = sorted(
    (
        "bo", "com.bo", "edu.bo", "gob.bo", "int.bo", "org.bo", "net.bo", "mil.bo", "tv.bo", "web.bo",
        "academia.bo", "agro.bo", "arte.bo", "blog.bo", "bolivia.bo", "ciencia.bo", "cooperativa.bo",
        "democracia.bo", "deporte.bo", "ecologia.bo", "economia.bo", "empresa.bo", "indigena.bo",
        "industria.bo", "info.bo", "medicina.bo", "movimiento.bo", "musica.bo", "natural.bo",
        "nombre.bo", "noticias.bo", "patria.bo", "politica.bo", "profesional.bo", "plurinacional.bo",
        "pueblo.bo", "revista.bo", "salud.bo", "tecnologia.bo", "tksat.bo", "transporte.bo",
        "wiki.bo", "ai.bo", "ia.bo",
    ),
    key=len,
    reverse=True,
)

# Public non-PII columns allowed in TLP:CLEAR exports (Kaggle / Hugging Face)
WHOIS_PUBLIC_FIELDS = (
    "updated_at",
    "domain",
    "whois_estado",
    "whois_precio",
    "whois_pais",
    "whois_ciudad",
    "whois_dns1",
    "whois_dns2",
    "whois_fecha_reserva",
    "whois_fecha_corte",
)

# Restricted PII columns stored ONLY in `whois_private` (TLP:GREEN)
WHOIS_PRIVATE_FIELDS = (
    "updated_at",
    "domain",
    "whois_titular",
    "whois_email",
    "whois_telefono",
    "whois_contacto_admin",
    "whois_contacto_tecnico",
    "whois_contacto_financiero",
    "whois_raw_json",
)


def extract_bo_root_label(domain: str) -> str:
    value = domain.strip().lower().rstrip(".")
    value = re.sub(r"^https?://", "", value).split("/")[0].split(":")[0]
    for suffix in _BO_SUFFIXES:
        token = f".{suffix}"
        if value.endswith(token):
            rem = value[: -len(token)]
            if rem:
                return rem.split(".")[-1]
    priv = _PSL.privatesuffix(value)
    if priv:
        return priv.split(".")[0]
    return value.split(".")[0]


def needs_whois_update(domain: str, latest_record: dict[str, Any] | None, *, today: datetime.date | None = None) -> bool:
    if not domain.lower().endswith(".bo"):
        return False
    if not latest_record:
        return True
    fecha_corte_str = str(latest_record.get("whois_fecha_corte") or "").strip()
    if not fecha_corte_str:
        return True
    try:
        fecha_corte = datetime.datetime.strptime(fecha_corte_str[:10], "%Y-%m-%d").date()
        ref_today = today or datetime.datetime.now(datetime.timezone.utc).date()
        return fecha_corte <= ref_today
    except ValueError:
        return True


def split_whois_row(raw_row: dict[str, Any], updated_at: str) -> tuple[dict[str, Any], dict[str, Any]]:
    domain = str(raw_row.get("whois_dominio") or raw_row.get("target") or "").strip().lower()
    enriched = dict(raw_row)
    enriched["domain"] = domain
    enriched["updated_at"] = updated_at

    pub = {k: enriched.get(k, "") for k in WHOIS_PUBLIC_FIELDS}
    priv = {k: enriched.get(k, "") for k in WHOIS_PRIVATE_FIELDS}
    return pub, priv


def run_whois_refresh(
    runner: ODKNToolRunner,
    warehouse: Warehouse,
    *,
    domains: list[str],
    today: datetime.date | None = None,
    max_roots: int | None = None,
) -> dict[str, int]:
    latest_by_domain: dict[str, dict[str, Any]] = {}
    if warehouse.has_data("whois_public"):
        rows = warehouse.query_dicts(
            """
            SELECT domain, whois_fecha_corte
            FROM (
                SELECT domain, whois_fecha_corte,
                       ROW_NUMBER() OVER (PARTITION BY domain ORDER BY updated_at DESC) AS rn
                FROM whois_public
            )
            WHERE rn = 1
            """
        )
        latest_by_domain = {str(r["domain"]).lower(): r for r in rows}

    roots_to_query = sorted(
        {
            extract_bo_root_label(d)
            for d in domains
            if needs_whois_update(d, latest_by_domain.get(d.lower()), today=today)
        }
    )
    roots_to_query = [r for r in roots_to_query if r]
    if max_roots is not None and max_roots > 0:
        roots_to_query = roots_to_query[:max_roots]

    now_iso = datetime.datetime.now(datetime.timezone.utc).isoformat()
    public_rows: list[dict[str, Any]] = []
    private_rows: list[dict[str, Any]] = []

    for root in roots_to_query:
        try:
            fetched = runner.run_csv("datasets/whois-bo", {"target": root}, timeout=45)
        except Exception:
            continue
        for item in fetched:
            if item.get("ok") != "True" or not item.get("whois_dominio"):
                continue
            estado_low = str(item.get("whois_estado") or "").strip().lower()
            if "libre" in estado_low or "disponible" in estado_low:
                continue
            pub, priv = split_whois_row(item, updated_at=now_iso)
            public_rows.append(pub)
            private_rows.append(priv)

    warehouse.append_rows("whois_public", public_rows)
    warehouse.append_rows("whois_private", private_rows)
    return {
        "roots_queried": len(roots_to_query),
        "records_saved": len(public_rows),
    }
