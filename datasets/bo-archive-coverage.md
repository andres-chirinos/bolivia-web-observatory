---
type: Dataset
title: "Cobertura Archive y Manifiestos WARC .bo (bo-archive-coverage)"
description: "Registro verificable por SHA-256 de archivos ISO 28500 .warc.gz almacenados en bóveda externa (Drive/R2) y capturas disparadas por cambios en Wayback Machine."
resource: https://www.kaggle.com/datasets/andreschirinos/bolivia-web-observatory
tags:
  - warc
  - wayback
  - preservacion-web
  - bolivia
  - "TLP:CLEAR"
status: stable
generated:
  by: antigravity/odkn-v0.4
  at: "2026-12-15T19:58:00Z"
x-odkn:
  labels:
    pref_label:
      es: Cobertura Archive y manifiestos WARC .bo
      en: Bolivian web archive coverage and WARC manifests
  metadata:
    - standard: dcat/3.0
      ref: https://github.com/andres-chirinos/bolivia-web-observatory
      publisher:
        name: Andres Chirinos
        ref: https://github.com/andres-chirinos
      license: CC-BY-4.0
  contracts:
    - standard: tableschema/2.0
      path: ./bo-archive-coverage.schema.json
      sha256: b05e232ea66adcfa5a920339f6223e915e4a75da255f5c0fa65b655e237578ea
      format: parquet
  lineage:
    - relation: prov:wasDerivedFrom
      ref: recon:datasets/wayback-cdx
      engine: python
      job: observatory-archive
      repository: https://github.com/andres-chirinos/bolivia-web-observatory
    - relation: prov:wasDerivedFrom
      ref: recon:datasets/wayback-save
      engine: python
      job: observatory-archive
      repository: https://github.com/andres-chirinos/bolivia-web-observatory
    - relation: prov:wasDerivedFrom
      ref: recon:datasets/warc-crawl
      engine: python
      job: observatory-archive
      repository: https://github.com/andres-chirinos/bolivia-web-observatory
    - relation: prov:wasDerivedFrom
      ref: recon:datasets/warc-browser
      engine: python
      job: observatory-archive
      repository: https://github.com/andres-chirinos/bolivia-web-observatory
  relations:
    - predicate: skos:broader
      path: /concepts/preservacion-cambios-web.md
---

# Cobertura Archive y Manifiestos WARC `.bo`

Los archivos binarios `.warc.gz` y `.cdx` residen fuera de Git en `vault/sha256/...` (sincronizados vía `rclone` a Google Drive / R2 / S3), mientras que sus manifiestos verificables (`warc_sha256`, `warc_bytes`, `pages_captured`) siguen el contrato `./bo-archive-coverage.schema.json`.
