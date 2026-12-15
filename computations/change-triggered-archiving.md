---
type: Pipeline
title: "Monitoreo Periódico, Archivado por Cambios y Dashboard"
description: "Pipeline recurrente en GitHub Actions que detecta sitios caídos, compara fingerprints de contenido/stack, dispara archivado condicional en Wayback/WARC y publica el dashboard en GitHub Pages."
resource: https://github.com/andres-chirinos/bolivia-web-observatory/blob/main/.github/workflows/monitor-and-dashboard.yml
tags:
  - pipeline
  - monitoreo
  - archivado-condicional
  - dashboard
  - "TLP:CLEAR"
status: stable
sources:
  - id: wf-monitor
    resource: https://github.com/andres-chirinos/bolivia-web-observatory/blob/main/.github/workflows/monitor-and-dashboard.yml
    title: ".github/workflows/monitor-and-dashboard.yml"
generated:
  by: antigravity/odkn-v0.4
  at: "2026-12-15T19:58:00Z"
x-odkn:
  labels:
    pref_label:
      es: Monitoreo y archivado disparado por cambios
      en: Change-triggered monitoring and archiving pipeline
  lineage:
    - relation: prov:used
      path: /datasets/bo-uptime-metrics.md
      engine: python
      job: monitor-uptime
      repository: https://github.com/andres-chirinos/bolivia-web-observatory
    - relation: prov:used
      path: /datasets/bo-archive-coverage.md
      engine: python
      job: conditional-archive
      repository: https://github.com/andres-chirinos/bolivia-web-observatory
    - relation: prov:used
      ref: recon:datasets/wayback-save
      engine: python
      job: wayback-spn-submit
      repository: https://github.com/andres-chirinos/bolivia-web-observatory
    - relation: prov:used
      ref: recon:datasets/warc-crawl
      engine: python
      job: warc-snapshot
      repository: https://github.com/andres-chirinos/bolivia-web-observatory
  relations:
    - predicate: skos:related
      path: /concepts/monitoreo-disponibilidad.md
    - predicate: skos:related
      path: /concepts/preservacion-cambios-web.md
---

# Monitoreo Periódico, Archivado por Cambios y Dashboard

Ejecutado cada 6 horas por `.github/workflows/monitor-and-dashboard.yml`[^wf-monitor]: actualiza el estado UP/DOWN y los fingerprints en `state/site_state.json`, archiva solo sitios activos con cambios o sin cobertura previa en Archive respetando `archiving_policy`, y despliega `dashboard/` en GitHub Pages.

[^wf-monitor]: Workflow recurrente en `.github/workflows/monitor-and-dashboard.yml`.
