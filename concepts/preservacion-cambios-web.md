---
type: Concept
title: "Preservación Web Disparada por Cambios"
description: "Política de preservación digital que verifica cobertura en Internet Archive y archiva sitios .bo cuando no existen capturas o cambia su contenido/tecnología."
resource: https://web.archive.org/
tags:
  - preservacion-web
  - warc
  - wayback
  - deteccion-cambios
  - "TLP:CLEAR"
status: stable
generated:
  by: antigravity/odkn-v0.4
  at: "2026-12-15T19:58:00Z"
x-odkn:
  labels:
    pref_label:
      es: Preservación web disparada por cambios
      en: Change-triggered web preservation
  relations:
    - predicate: skos:broader
      path: /concepts/observatorio-web-bo.md
    - predicate: skos:related
      ref: recon:concepts/preservacion-web
---

# Preservación Web Disparada por Cambios

Combina fingerprints estructurales inmunes a ruido dinámico (`change_detector.py`) con cooldown configurable (`archiving_policy`) para enviar URLs a Wayback Machine Save Page Now y/o generar archivos ISO 28500 `.warc.gz` en `vault/`.
