# Almacenamiento Externo y Publicación (`warehouse/` y `vault/`)

Por diseño, **`warehouse/`**, **`vault/`** y **`exports/`** están excluidos de Git (`.gitignore`) para evitar inflar el repositorio con Parquet/WARCs pesados y para impedir fugas accidentales de datos personales (`whois_private`, `TLP:GREEN`).

## Mapa recomendado por destino

| Qué almacenas | Clasificación | Destino recomendado | Comando |
| :--- | :---: | :--- | :--- |
| Tablas analíticas abiertas (`.parquet` + `indicators.json`) | `TLP:CLEAR` | **Kaggle Datasets** o **Hugging Face Datasets** | `observatory-cli export-public` → `observatory-cli sync --target kaggle` (o `hf`) |
| Bóveda binaria (`.warc.gz`, `.cdx`, `.png` por `sha256`) | `TLP:CLEAR` | **Google Drive**, **Cloudflare R2** o **S3/B2** (`rclone`) | `observatory-cli sync --target rclone --source vault --remote gdrive:bolivia-web-observatory/vault` |
| WHOIS con PII (`warehouse/whois_private/`) | `TLP:GREEN` | **Solo almacenamiento privado/cifrado** (Drive privado o R2/S3 privado) | `observatory-cli sync --target rclone --source warehouse --include-private --remote gdrive:bolivia-web-observatory/private` |

## 1. Publicar en Kaggle Datasets (solo `TLP:CLEAR`)
1. Instala extras de publicación: `pip install -e ".[publish]"`
2. Exporta tus credenciales como variables de entorno (`KAGGLE_USERNAME`, `KAGGLE_KEY`) o en `~/.kaggle/kaggle.json`.
3. Genera el paquete público sanitizado (con guardia anti-PII) y súbelo:
```bash
observatory-cli export-public
# Primera vez:
observatory-cli sync --target kaggle --source public --create
# Actualizaciones periódicas:
observatory-cli sync --target kaggle --source public --message "Snapshot semanal $(date -u +%F)"
```

## 2. Sincronizar con Google Drive, Cloudflare R2 o S3 vía `rclone`
1. Instala `rclone` y crea un remoto (ej. `rclone config` → `gdrive` para Google Drive o `r2` para Cloudflare R2).
2. En GitHub Actions, guarda el contenido de `rclone.conf` en un secreto `RCLONE_CONFIG_DATA`.
3. Sincroniza `vault/` (WARCs + PNGs) y/o `warehouse/`:
```bash
# Bóveda WARC/PNG hacia Google Drive:
observatory-cli sync --target rclone --source vault --remote gdrive:bolivia-web-observatory/vault

# Warehouse público (excluye whois_private por defecto):
observatory-cli sync --target rclone --source warehouse --remote gdrive:bolivia-web-observatory/warehouse-public

# Respaldo privado completo (incluyendo whois_private, solo en bucket/carpeta privada):
observatory-cli sync --target rclone --source warehouse --include-private --remote gdrive:bolivia-web-observatory/private
```

## 3. Publicar en Hugging Face Datasets (solo `TLP:CLEAR`)
```bash
export HF_TOKEN="hf_..."
observatory-cli export-public
observatory-cli sync --target hf --source public
```
