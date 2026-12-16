---
okf_version: "0.3"
title: "Observatorio de la Web Boliviana (.bo) — Bundle ODKN v0.4"
description: "Catálogo federado ODKN v0.4 (TLP:CLEAR) de disponibilidad, seguridad TLS/DNS, stack tecnológico, grafo de enlaces y preservación WARC/Wayback de la web boliviana, derivado del bundle productor crtsh_scanner."
license: CC-BY-4.0
x-odkn:
  base_uri: https://github.com/andres-chirinos/bolivia-web-observatory/odkn/
  tlp_ceiling: "TLP:CLEAR"
  prefixes:
    obs: https://github.com/andres-chirinos/bolivia-web-observatory/odkn/
    recon: https://github.com/andres-chirinos/crtsh_scanner/odkn/
    dcat: http://www.w3.org/ns/dcat#
    dct: http://purl.org/dc/terms/
    prov: http://www.w3.org/ns/prov#
    skos: http://www.w3.org/2004/02/skos/core#
    wikidata: https://www.wikidata.org/wiki/
---

# Observatorio de la Web Boliviana (`.bo`)

Bundle federado **OKF v0.3 / ODKN v0.4** (`TLP:CLEAR`) que documenta los datasets abiertos, contratos tabulares y pipelines automatizados en GitHub Actions que consumen las utilidades de [`andres-chirinos/crtsh_scanner`](https://github.com/andres-chirinos/crtsh_scanner).

* [Conceptos](concepts/index.md) - Taxonomía SKOS del observatorio web boliviano.
* [Datasets](datasets/index.md) - Tablas analíticas abiertas (`TLP:CLEAR`) exportadas en Parquet hacia Kaggle / Hugging Face / Drive.
* [Cómputos y Pipelines](computations/index.md) - Flujos mensuales de descubrimiento `.bo` y archivado automático disparado por cambios.
