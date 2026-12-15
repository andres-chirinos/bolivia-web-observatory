"""Build public TLP:CLEAR observatory indicators using DuckDB over Parquet warehouse."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from observatory.storage import Warehouse


def compute_indicators(warehouse: Warehouse) -> dict[str, Any]:
    summary: dict[str, Any] = {}

    if warehouse.has_data("domains_catalog"):
        summary["catalog"] = warehouse.query_dicts(
            """
            SELECT
                COUNT(DISTINCT domain) AS total_domains,
                COUNT(DISTINCT CASE WHEN is_bo THEN domain END) AS bo_domains
            FROM domains_catalog
            """
        )[0]

    if warehouse.has_data("network_metrics"):
        summary["network_sovereignty"] = warehouse.query_dicts(
            """
            WITH latest AS (
                SELECT *, ROW_NUMBER() OVER (PARTITION BY domain ORDER BY timestamp DESC) AS rn
                FROM network_metrics
            )
            SELECT
                COUNT(*) AS hosts_monitored,
                SUM(CASE WHEN is_active THEN 1 ELSE 0 END) AS active_hosts,
                SUM(CASE WHEN tls_cert_valid THEN 1 ELSE 0 END) AS valid_tls_hosts,
                SUM(CASE WHEN LOWER(COALESCE(country, '')) LIKE '%bolivia%' THEN 1 ELSE 0 END) AS hosted_in_bolivia
            FROM latest
            WHERE rn = 1
            """
        )[0]

    if warehouse.has_data("tech_stack"):
        summary["top_technologies"] = warehouse.query_dicts(
            """
            SELECT tech_category, tech_name, COUNT(DISTINCT domain) AS domains
            FROM tech_stack
            GROUP BY 1, 2
            ORDER BY domains DESC, tech_name ASC
            LIMIT 25
            """
        )

    if warehouse.has_data("dns_sec"):
        summary["dns_hygiene"] = warehouse.query_dicts(
            """
            SELECT
                COUNT(DISTINCT domain) AS audited_domains,
                SUM(CASE WHEN CAST(dns_has_spf AS VARCHAR) IN ('True', 'true', '1') THEN 1 ELSE 0 END) AS with_spf,
                SUM(CASE WHEN CAST(dns_has_dmarc AS VARCHAR) IN ('True', 'true', '1') THEN 1 ELSE 0 END) AS with_dmarc,
                SUM(CASE WHEN CAST(dns_has_caa AS VARCHAR) IN ('True', 'true', '1') THEN 1 ELSE 0 END) AS with_caa,
                SUM(CASE WHEN CAST(dns_has_dnssec AS VARCHAR) IN ('True', 'true', '1') THEN 1 ELSE 0 END) AS with_dnssec
            FROM dns_sec
            """
        )[0]

    if warehouse.has_data("warc_manifests"):
        summary["archiving"] = warehouse.query_dicts(
            """
            SELECT
                COUNT(*) AS total_warcs,
                COUNT(DISTINCT domain) AS archived_domains,
                COALESCE(SUM(warc_bytes), 0) AS total_warc_bytes,
                COALESCE(SUM(pages_captured), 0) AS total_pages_captured
            FROM warc_manifests
            """
        )[0]

    if warehouse.has_data("web_graph_edges"):
        summary["top_linked_domains"] = warehouse.query_dicts(
            """
            SELECT target_domain, target_is_bo, COUNT(DISTINCT source_domain) AS inbound_sites
            FROM web_graph_edges
            GROUP BY 1, 2
            ORDER BY inbound_sites DESC, target_domain ASC
            LIMIT 25
            """
        )

    return summary


def write_indicators_json(warehouse: Warehouse, out_path: Path) -> dict[str, Any]:
    data = compute_indicators(warehouse)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(data, indent=2, ensure_ascii=False, default=str) + "\n", encoding="utf-8")
    return data
