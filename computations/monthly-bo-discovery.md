---
type: Pipeline
title: "Descubrimiento Mensual .bo y Perfilado Tecnológico"
description: "Pipeline mensual en GitHub Actions que amplía el catálogo de dominios .bo mediante NIC.BO y crt.sh PostgreSQL, perfila tecnologías/DNS/Wayback y exporta el snapshot público TLP:CLEAR."
resource: https://github.com/andres-chirinos/bolivia-web-observatory/blob/main/.github/workflows/monthly-discovery-profile.yml
tags:
  - pipeline
  - descubrimiento-mensual
  - bolivia
  - "TLP:CLEAR"
status: stable
sources:
  - id: wf-monthly
    resource: https://github.com/andres-chirinos/bolivia-web-observatory/blob/main/.github/workflows/monthly-discovery-profile.yml
    title: ".github/workflows/monthly-discovery-profile.yml"
generated:
  by: antigravity/odkn-v0.4
  at: "2026-12-15T19:58:00Z"
x-odkn:
  labels:
    pref_label:
      es: Descubrimiento mensual de dominios .bo y perfilado
      en: Monthly .bo domain discovery and tech profiling pipeline
  lineage:
    - relation: prov:used
      ref: recon:datasets/whois-bo
      engine: python
      job: monthly-discover-whois
      repository: https://github.com/andres-chirinos/bolivia-web-observatory
    - relation: prov:used
      ref: recon:datasets/crtsh
      engine: python
      job: monthly-discover-crtsh-db
      repository: https://github.com/andres-chirinos/bolivia-web-observatory
    - relation: prov:used
      ref: recon:datasets/tech-detect
      engine: python
      job: monthly-profile-tech
      repository: https://github.com/andres-chirinos/bolivia-web-observatory
    - relation: prov:used
      ref: recon:datasets/site-meta
      engine: python
      job: monthly-profile-meta
      repository: https://github.com/andres-chirinos/bolivia-web-observatory
    - relation: prov:used
      ref: recon:datasets/dns-sec
      engine: python
      job: monthly-profile-dnssec
      repository: https://github.com/andres-chirinos/bolivia-web-observatory
    - relation: prov:used
      ref: recon:datasets/wayback-cdx
      engine: python
      job: monthly-profile-wayback
      repository: https://github.com/andres-chirinos/bolivia-web-observatory
  relations:
    - predicate: skos:related
      path: /concepts/observatorio-web-bo.md
---

# Descubrimiento Mensual `.bo` y Perfilado Tecnológico

Ejecutado automáticamente el día 1 de cada mes por `.github/workflows/monthly-discovery-profile.yml`[^wf-monthly]: amplía `seeds/discovered_bo.txt`, actualiza [Catálogo `.bo`](../datasets/bo-domains-catalog.md), [Stack Tecnológico](../datasets/bo-tech-stack.md), [Higiene DNS](../datasets/bo-dns-hygiene.md) y [Grafo Web](../datasets/bo-web-graph.md), y publica los Parquets `TLP:CLEAR` a Kaggle / Hugging Face / Drive.

[^wf-monthly]: Workflow mensual en `.github/workflows/monthly-discovery-profile.yml`.
