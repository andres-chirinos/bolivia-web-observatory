---
type: Concept
title: "Monitoreo de Disponibilidad e Incidentes Web"
description: "Detección automatizada de sitios caídos (DOWN), latencia HTTP/ICMP y postura TLS en vivo sobre infraestructura boliviana."
resource: https://github.com/andres-chirinos/bolivia-web-observatory
tags:
  - disponibilidad
  - uptime
  - monitoreo
  - "TLP:CLEAR"
status: stable
generated:
  by: antigravity/odkn-v0.4
  at: "2026-12-15T19:58:00Z"
x-odkn:
  labels:
    pref_label:
      es: Monitoreo de disponibilidad web
      en: Web uptime and outage monitoring
  relations:
    - predicate: skos:broader
      path: /concepts/observatorio-web-bo.md
    - predicate: skos:related
      ref: recon:concepts/reconocimiento-dns
---

# Monitoreo de Disponibilidad e Incidentes Web

Define el seguimiento periódico en GitHub Actions de sitios activos vs. caídos (`consecutive_failures`, `down_since`), alimentando el dashboard público en GitHub Pages.
