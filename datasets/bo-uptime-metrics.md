---
type: Dataset
title: "Métricas de Disponibilidad y Red .bo (bo-uptime-metrics)"
description: "Serie temporal de disponibilidad (UP/DOWN), IP/ASN/país de alojamiento, latencia ICMP, estado HTTP y resumen TLS de sitios bolivianos."
resource: https://www.kaggle.com/datasets/andreschirinos/bolivia-web-observatory
tags:
  - uptime
  - disponibilidad
  - bolivia
  - "TLP:CLEAR"
status: stable
generated:
  by: antigravity/odkn-v0.4
  at: "2026-12-15T19:58:00Z"
x-odkn:
  coverage:
    temporal:
      start: "2026-12-01"
      accrual_periodicity: PT6H
  labels:
    pref_label:
      es: Métricas de disponibilidad y red .bo
      en: Bolivian web uptime and network metrics
  metadata:
    - standard: dcat/3.0
      ref: https://github.com/andres-chirinos/bolivia-web-observatory
      publisher:
        name: Andres Chirinos
        ref: https://github.com/andres-chirinos
      license: CC-BY-4.0
  contracts:
    - standard: tableschema/2.0
      path: ./bo-uptime-metrics.schema.json
      sha256: c411f41e26e8642c440fc478d50ece0d410c8c12ffc955211cd8cb43966b6c0f
      format: parquet
  lineage:
    - relation: prov:wasDerivedFrom
      ref: recon:datasets/dnslookup
      engine: python
      job: observatory-monitor
      repository: https://github.com/andres-chirinos/bolivia-web-observatory
    - relation: prov:wasDerivedFrom
      ref: recon:datasets/ipguide
      engine: python
      job: observatory-monitor
      repository: https://github.com/andres-chirinos/bolivia-web-observatory
    - relation: prov:wasDerivedFrom
      ref: recon:datasets/ping
      engine: python
      job: observatory-monitor
      repository: https://github.com/andres-chirinos/bolivia-web-observatory
    - relation: prov:wasDerivedFrom
      ref: recon:datasets/site-meta
      engine: python
      job: observatory-monitor
      repository: https://github.com/andres-chirinos/bolivia-web-observatory
    - relation: prov:wasDerivedFrom
      ref: recon:datasets/tls-audit
      engine: python
      job: observatory-monitor
      repository: https://github.com/andres-chirinos/bolivia-web-observatory
  relations:
    - predicate: skos:broader
      path: /concepts/monitoreo-disponibilidad.md
    - predicate: dct:spatial
      ref: wikidata:Q750
---

# Métricas de Disponibilidad y Red `.bo`

Alimenta la sección de **Sitios Caídos** y soberanía de alojamiento del dashboard de GitHub Pages. Contrato en `./bo-uptime-metrics.schema.json`.
