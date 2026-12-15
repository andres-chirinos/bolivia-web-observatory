---
type: Dataset
title: "Higiene DNS y Correo .bo (bo-dns-hygiene)"
description: "Dataset de adopción de SPF, DMARC, CAA y DNSSEC en dominios bolivianos."
resource: https://www.kaggle.com/datasets/andreschirinos/bolivia-web-observatory
tags:
  - dnssec
  - spf
  - dmarc
  - seguridad
  - bolivia
  - "TLP:CLEAR"
status: stable
generated:
  by: antigravity/odkn-v0.4
  at: "2026-12-15T19:58:00Z"
x-odkn:
  labels:
    pref_label:
      es: Higiene DNS y correo .bo
      en: Bolivian web DNS and email hygiene
  metadata:
    - standard: dcat/3.0
      ref: https://github.com/andres-chirinos/bolivia-web-observatory
      publisher:
        name: Andres Chirinos
        ref: https://github.com/andres-chirinos
      license: CC-BY-4.0
  contracts:
    - standard: tableschema/2.0
      path: ./bo-dns-hygiene.schema.json
      sha256: 326eb8c75c9479c78e9cbbb67d30ff23d21b8f5dfc36fb9b7de428312cf8ec25
      format: parquet
  lineage:
    - relation: prov:wasDerivedFrom
      ref: recon:datasets/dns-sec
      engine: python
      job: observatory-profile
      repository: https://github.com/andres-chirinos/bolivia-web-observatory
  relations:
    - predicate: skos:broader
      path: /concepts/observatorio-web-bo.md
---

# Higiene DNS y Correo `.bo`

Contrato tabular en `./bo-dns-hygiene.schema.json`.
