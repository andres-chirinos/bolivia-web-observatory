---
type: Dataset
title: "Postura TLS/SSL en Vivo .bo (bo-tls-posture)"
description: "Dataset analítico de validez de certificados X.509, versión TLS, emisor, días hasta expiración y errores de validación sobre hosts bolivianos."
resource: https://www.kaggle.com/datasets/andreschirinos/bolivia-web-observatory
tags:
  - tls
  - https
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
      es: Postura TLS/SSL de la web boliviana
      en: Bolivian web live TLS/SSL posture
  metadata:
    - standard: dcat/3.0
      ref: https://github.com/andres-chirinos/bolivia-web-observatory
      publisher:
        name: Andres Chirinos
        ref: https://github.com/andres-chirinos
      license: CC-BY-4.0
  contracts:
    - standard: tableschema/2.0
      path: ./bo-tls-posture.schema.json
      sha256: 781570f896e38000c2db505239a950706e40251ad6a8e7b64df30406726393a8
      format: parquet
  lineage:
    - relation: prov:wasDerivedFrom
      ref: recon:datasets/tls-audit
      engine: python
      job: observatory-monitor
      repository: https://github.com/andres-chirinos/bolivia-web-observatory
  relations:
    - predicate: skos:broader
      path: /concepts/monitoreo-disponibilidad.md
---

# Postura TLS/SSL en Vivo `.bo`

Captura certificados válidos, expirados y autofirmados en puerto 443. Contrato en `./bo-tls-posture.schema.json`.
