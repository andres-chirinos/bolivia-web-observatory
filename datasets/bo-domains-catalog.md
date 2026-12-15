---
type: Dataset
title: "Catálogo Mensual de Dominios .bo (bo-domains-catalog)"
description: "Censo incremental mensual de dominios y subdominios bolivianos descubiertos desde semillas, NIC.BO y logs de Certificate Transparency (crt.sh PostgreSQL/Web)."
resource: https://www.kaggle.com/datasets/andreschirinos/bolivia-web-observatory
tags:
  - bolivia
  - dominios-bo
  - censo
  - "TLP:CLEAR"
status: stable
generated:
  by: antigravity/odkn-v0.4
  at: "2026-12-15T19:58:00Z"
x-odkn:
  coverage:
    temporal:
      start: "2026-12-01"
      accrual_periodicity: P1M
  labels:
    pref_label:
      es: Catálogo mensual de dominios .bo
      en: Monthly .bo domains catalog
  metadata:
    - standard: dcat/3.0
      ref: https://github.com/andres-chirinos/bolivia-web-observatory
      publisher:
        name: Andres Chirinos
        ref: https://github.com/andres-chirinos
      license: CC-BY-4.0
  contracts:
    - standard: tableschema/2.0
      path: ./bo-domains-catalog.schema.json
      sha256: 28233b82b0de94e03a33e423f6823c470ba7ddde659416c359373b2b8ac086ee
      format: parquet
  lineage:
    - relation: prov:wasDerivedFrom
      ref: recon:datasets/whois-bo
      engine: python
      job: observatory-discover
      repository: https://github.com/andres-chirinos/bolivia-web-observatory
    - relation: prov:wasDerivedFrom
      ref: recon:datasets/crtsh
      engine: python
      job: observatory-discover
      repository: https://github.com/andres-chirinos/bolivia-web-observatory
  relations:
    - predicate: skos:broader
      path: /concepts/observatorio-web-bo.md
    - predicate: dct:spatial
      ref: wikidata:Q750
---

# Catálogo Mensual de Dominios `.bo`

Almacenado externamente en `warehouse/domains_catalog/` y publicado como `domains_catalog.parquet` (`TLP:CLEAR`) en Kaggle / Hugging Face / Drive. Contrato tabular en `./bo-domains-catalog.schema.json`.
