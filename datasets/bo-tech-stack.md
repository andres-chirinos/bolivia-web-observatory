---
type: Dataset
title: "Stack Tecnológico de la Web Boliviana (bo-tech-stack)"
description: "Distribución mensual de CMS, frameworks, servidores web, CDNs y analítica detectados en dominios bolivianos."
resource: https://www.kaggle.com/datasets/andreschirinos/bolivia-web-observatory
tags:
  - wappalyzer
  - tecnologias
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
      accrual_periodicity: P1M
  labels:
    pref_label:
      es: Stack tecnológico de la web boliviana
      en: Bolivian web technology stack
  metadata:
    - standard: dcat/3.0
      ref: https://github.com/andres-chirinos/bolivia-web-observatory
      publisher:
        name: Andres Chirinos
        ref: https://github.com/andres-chirinos
      license: CC-BY-4.0
  contracts:
    - standard: tableschema/2.0
      path: ./bo-tech-stack.schema.json
      sha256: f4e6472ba1c6548d122530a6cf902d9a53bbdd9dd596758a207eaba21ba26eae
      format: parquet
  lineage:
    - relation: prov:wasDerivedFrom
      ref: recon:datasets/tech-detect
      engine: python
      job: observatory-profile
      repository: https://github.com/andres-chirinos/bolivia-web-observatory
  relations:
    - predicate: skos:broader
      path: /concepts/observatorio-web-bo.md
---

# Stack Tecnológico de la Web Boliviana

Derivado mensualmente de `recon:datasets/tech-detect` (WordPress, Moodle, OJS, CKAN, Joomla, Drupal, Nginx, Cloudflare, etc.). Contrato en `./bo-tech-stack.schema.json`.
