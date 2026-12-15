# Observatorio de la Web Boliviana (`bolivia-web-observatory`)

Repositorio consumidor que orquesta campañas periódicas de descubrimiento, monitoreo, auditoría de seguridad y preservación web de la web boliviana (`.bo`, `.gob.bo`, `.edu.bo`, `.com.bo`) consumiendo las 18 utilidades sin estado de [**andres-chirinos/crtsh_scanner**](https://github.com/andres-chirinos/crtsh_scanner) a través de su **bundle ODKN v0.4** (`odkn verify` + `cli-sandbox` + `recon-cli`).

## Principios de arquitectura
1. **Consumo verificado vía ODKN (`ODKNToolRunner`):** cada ejecución valida el concepto en el bundle `crtsh_scanner` mediante `odkn verify --concept <id> --json`, valida parámetros tipados (`pattern`/`enum` tras `--`) y ejecuta `recon-cli` en entorno limpio.
2. **Almacenamiento fuera de Git (`warehouse/` y `vault/`):** las tablas Parquet/DuckDB (`warehouse/`), los archivos ISO 28500 `.warc.gz`/`.cdx` y capturas `.png` indexados por `sha256` (`vault/`) **no se suben a Git** (`.gitignore`). Se sincronizan hacia **Kaggle Datasets**, **Google Drive / Cloudflare R2 / S3** (vía `rclone`) o **Hugging Face Datasets**. Ver [`docs/storage_publishing.md`](docs/storage_publishing.md).
3. **Frontera estricta de privacidad (`TLP:CLEAR` vs `TLP:GREEN`):** `whois_refresh` separa automáticamente los metadatos registrales abiertos (`whois_public`, `TLP:CLEAR`) de los campos personales de titular/contacto (`whois_private`, `TLP:GREEN`). Los exportadores públicos (`export-public`, Kaggle, Hugging Face) bloquean por código cualquier columna PII o tabla privada.

## Instalación
```bash
# 1. Instalar el toolkit productor (`crtsh_scanner`) y el SDK `odkn`
pip install "git+https://github.com/andres-chirinos/crtsh_scanner.git"
pip install "git+https://github.com/andres-chirinos/odkn.git#subdirectory=usecases/odkn/python"

# 2. Instalar el observatorio
pip install -e ".[dev]"
# Opcional: para publicar en Kaggle / Hugging Face
pip install -e ".[publish]"
```

## Uso rápido (`observatory-cli`)
```bash
# 1. Descubrimiento de dominios y subdominios (NIC.BO + crt.sh PostgreSQL/Web)
observatory-cli discover --seeds seeds/edu_bo.txt --keywords seeds/keywords_nic_bo.txt --crtsh-source db

# 2. Refresco incremental WHOIS .bo (solo dominios con fecha_corte <= hoy; split público/privado)
observatory-cli whois-refresh --seeds seeds/edu_bo.txt

# 3. Monitoreo concurrente (DNS + IP/ASN + Ping + HTTP + TLS en vivo)
observatory-cli monitor --seeds seeds/edu_bo.txt --workers 10

# 4. Perfilado tecnológico, metadatos/grafo de enlaces, higiene DNS y Wayback CDX
observatory-cli profile --seeds seeds/edu_bo.txt

# 5. Preservación WARC (wget liviano o browser SPA) + bóveda SHA-256 + opcional Wayback Save
observatory-cli archive --seeds seeds/edu_bo.txt --engine wget --depth 1 --wayback-save

# 6. Indicadores agregados DuckDB y exportación pública (Kaggle / Drive / Hugging Face)
observatory-cli indicators
observatory-cli export-public
observatory-cli sync --target kaggle --source public --dry-run
observatory-cli sync --target rclone --source vault --remote gdrive:bolivia-web-observatory/vault --dry-run
```

## Pruebas
```bash
pytest -v
```
