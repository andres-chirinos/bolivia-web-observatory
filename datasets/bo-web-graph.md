---
type: Dataset
title: "Grafo de Enlaces de la Web Boliviana (bo-web-graph)"
description: "Aristas dirigidas (source_domain -> target_domain) extraídas de páginas bolivianas para analizar comunidades e interdependencias web."
resource: https://www.kaggle.com/datasets/andreschirinos/bolivia-web-observatory
tags:
  - grafo-web
  - enlaces
  - bolivia
  - "TLP:CLEAR"
status: stable
generated:
  by: antigravity/odkn-v0.4
  at: "2026-12-15T19:58:00Z"
x-odkn:
  labels:
    pref_label:
      es: Grafo de enlaces de la web boliviana
      en: Bolivian web hyperlink graph
  metadata:
    - standard: dcat/3.0
      ref: https://github.com/andres-chirinos/bolivia-web-observatory
      publisher:
        name: Andres Chirinos
        ref: https://github.com/andres-chirinos
      license: CC-BY-4.0
  contracts:
    - standard: tableschema/2.0
      path: ./bo-web-graph.schema.json
      sha256: b97a097c7f5f7f306f1197db29da343d2da7101e80a1b2dceada15d54274e9d6
      format: parquet
  lineage:
    - relation: prov:wasDerivedFrom
      ref: recon:datasets/site-meta
      engine: python
      job: observatory-profile
      repository: https://github.com/andres-chirinos/bolivia-web-observatory
  relations:
    - predicate: skos:broader
      path: /concepts/observatorio-web-bo.md
---

# Grafo de Enlaces de la Web Boliviana

Contrato tabular en `./bo-web-graph.schema.json`.
