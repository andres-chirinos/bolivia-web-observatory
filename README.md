# Observatorio de la Web Boliviana (`bolivia-web-observatory`)

Repositorio **consumidor y productor federado [ODKN v0.4 / OKF v0.3](https://github.com/andres-chirinos/odkn)** que monitorea automáticamente la web boliviana (`.bo`) mediante **GitHub Actions**, publica un **dashboard público en GitHub Pages** (sitios caídos, crecimiento mensual `.bo`, tecnologías, salud TLS/DNS y cobertura en Internet Archive), archiva automáticamente cuando detecta cambios y sincroniza `warehouse/` y `vault/` hacia almacenamiento externo (**Kaggle**, **Google Drive / R2 / S3 vía `rclone`**, **Hugging Face**).

## Arquitectura Federada ODKN v0.4
- **Productor upstream:** [`andres-chirinos/crtsh_scanner`](https://github.com/andres-chirinos/crtsh_scanner) (18 utilidades CLI sin estado verificadas con `odkn verify`).
- **Bundle ODKN propio (`TLP:CLEAR`):** [`index.md`](index.md), [`concepts/`](concepts/index.md), [`datasets/`](datasets/index.md) (7 datasets analíticos con contratos `tableschema/2.0` + `sha256` y linaje `prov:wasDerivedFrom` hacia `recon:*`), [`computations/`](computations/index.md), [`.odkn/access/`](.odkn/access/) y [`.odkn/policy/`](.odkn/policy/).
- **Datos fuera de Git:** `warehouse/`, `vault/`, `exports/`, `state/` y `dashboard/` están excluidos en [`.gitignore`](.gitignore). Ver [`docs/storage_publishing.md`](docs/storage_publishing.md).

## Automatización en GitHub Actions
1. **Monitoreo + Archivado condicional + Dashboard ([`.github/workflows/monitor-and-dashboard.yml`](.github/workflows/monitor-and-dashboard.yml)):**
   - Corre cada 6 horas (`0 */6 * * *`) o bajo demanda (`workflow_dispatch`).
   - Verifica qué sitios están **activos (UP)** o **caídos (DOWN)**, calcula fingerprints estructurales y evalúa `archiving_policy` en [`config/campaigns.yaml`](config/campaigns.yaml).
   - Solo archiva en **Wayback Machine** (`wayback-save`) y/o **WARC local** (`warc-crawl`) cuando el sitio está activo, cumple el cooldown (`min_days_between_saves: 7`) y **nunca fue archivado** o **cambió su contenido/tecnología**.
   - Genera `dashboard/` y lo despliega automáticamente en **GitHub Pages** *(habilita **Settings → Pages → Source: GitHub Actions**)*.
2. **Descubrimiento mensual `.bo` y perfilado ([`.github/workflows/monthly-discovery-profile.yml`](.github/workflows/monthly-discovery-profile.yml)):**
   - Corre el día 1 de cada mes (`0 6 1 * *`).
   - Expande el listado público [`seeds/discovered_bo.txt`](seeds/discovered_bo.txt) con NIC.BO + `crt.sh` PostgreSQL (`--source db`), refresca WHOIS vencidos (`fecha_corte <= hoy`, separando PII a `whois_private`), perfila tecnologías (`tech-detect`), DNS (`dns-sec`) y cobertura histórica (`wayback-cdx`), y exporta a Kaggle / Hugging Face / `rclone`.

## Configuración de política de archivado por cambios (`config/campaigns.yaml`)
```yaml
archiving_policy:
  mode: "on_change_or_missing"   # on_change_or_missing | missing_only | always | disabled
  archive_on_first_seen: true
  archive_on_content_change: true
  archive_on_tech_change: true
  min_days_between_saves: 7
  max_saves_per_run: 50
  save_to_wayback: true
  save_local_warc: true
```

## Validación y pruebas locales
```bash
odkn validate . --strict --json
odkn verify . --all --min-trust discovery --no-default-trust-config --json
pytest -v
```
