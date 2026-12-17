"""Build a static, accessible, zero-backend GitHub Pages dashboard from site_state.json + warehouse.

Outputs into `dashboard_dir`:
  - `index.html` (semantic markup, `<meta name="color-scheme" content="light dark">`)
  - `styles.css` (responsive `@container` tables, `light-dark()` with media-query fallback)
  - `app.js` (strict DOM creation via `createElement` + `textContent`, zero `innerHTML` sinks)
  - `data.json` (TLP:CLEAR public dashboard payload, zero PII)
  - `.nojekyll` (for clean GitHub Pages serving)
"""

from __future__ import annotations

import collections
import datetime
import json
from pathlib import Path
from typing import Any

from observatory.change_detector import load_site_state
from observatory.config import WhitelistConfig
from observatory.storage import Warehouse


def _classify_sector(domain: str) -> str:
    d = domain.lower()
    for suffix, label in (
        (".gob.bo", ".gob.bo (Estado)"),
        (".edu.bo", ".edu.bo (Educación)"),
        (".org.bo", ".org.bo (Organizaciones)"),
        (".com.bo", ".com.bo (Empresas)"),
        (".net.bo", ".net.bo (Redes)"),
        (".mil.bo", ".mil.bo (Militar)"),
        (".bo", ".bo (General)"),
    ):
        if d.endswith(suffix):
            return label
    return "Otros dominios"


def _default_category(domain: str) -> tuple[str, str]:
    d = domain.lower()
    if d.endswith(".gob.bo"):
        return "servicios_estatales", "Servicios estatales"
    if d.endswith(".edu.bo"):
        return "universidades", "Universidades"
    return "otros", "Otros sitios"


def build_dashboard_payload(
    state_file: Path,
    warehouse: Warehouse | None = None,
    *,
    now: datetime.datetime | None = None,
    whitelist: WhitelistConfig | None = None,
) -> dict[str, Any]:
    now = now or datetime.datetime.now(datetime.timezone.utc)
    state = load_site_state(state_file)
    wl = whitelist or WhitelistConfig()

    sites: list[dict[str, Any]] = []
    tech_counter: collections.Counter[str] = collections.Counter()
    sector_counter: collections.Counter[str] = collections.Counter()
    category_counts: collections.Counter[str] = collections.Counter()
    category_featured_counts: collections.Counter[str] = collections.Counter()
    category_labels: dict[str, str] = {c.id: c.label for c in wl.categories}
    category_descs: dict[str, str] = {c.id: c.description for c in wl.categories}
    category_order: dict[str, int] = {c.id: c.order for c in wl.categories}
    monthly_discovery: collections.Counter[str] = collections.Counter()
    country_counter: collections.Counter[str] = collections.Counter()
    asn_meta: dict[str, dict[str, Any]] = {}
    graph_edges_set: set[tuple[str, str]] = set()

    up_count = 0
    down_count = 0
    valid_tls_count = 0
    archived_in_wayback = 0
    hosted_in_bolivia = 0
    changed_recently = 0
    featured_count = 0

    for domain in sorted(state.keys()):
        entry = state[domain]
        portal = wl.get_portal(domain)
        is_featured = bool(portal.featured) if portal else False
        status = entry.get("status", "unknown")
        dns_active = entry.get("dns_active")
        if dns_active is None:
            dns_active = bool(entry.get("ip")) or status == "up"
        # Do not clutter the live dashboard with retired non-whitelisted subdomains that have no active DNS record
        if wl.portals_by_domain and not is_featured and status == "down" and not dns_active:
            continue

        if status == "up":
            up_count += 1
        elif status == "down":
            down_count += 1

        tls_valid = bool(entry.get("tls_cert_valid", False))
        if tls_valid:
            valid_tls_count += 1

        wb_snaps = entry.get("wb_total_snapshots")
        has_archive = bool((isinstance(wb_snaps, int) and wb_snaps > 0) or entry.get("last_archived_at"))
        if has_archive:
            archived_in_wayback += 1

        country = str(entry.get("country") or "")
        is_bo_hosted = "bolivia" in country.lower()
        if is_bo_hosted:
            hosted_in_bolivia += 1
        if country:
            country_counter[country] += 1

        asn = str(entry.get("asn") or "")
        org = str(entry.get("org") or entry.get("isp") or "")
        if asn or org:
            asn_key = asn or org
            if asn_key not in asn_meta:
                asn_meta[asn_key] = {
                    "asn": asn or "—",
                    "org": org or asn,
                    "country": country or "Desconocido",
                    "is_bolivia": is_bo_hosted,
                    "count": 0,
                }
            asn_meta[asn_key]["count"] += 1

        techs = list(entry.get("technologies") or [])
        for t in techs:
            tech_counter[str(t)] += 1

        ext_domains = list(entry.get("external_domains") or [])
        for target_dom in ext_domains:
            td = str(target_dom).strip().lower()
            if td and td != domain:
                graph_edges_set.add((domain, td))

        sector = _classify_sector(domain)
        sector_counter[sector] += 1

        priority = portal.priority if portal else 9999
        display_name = portal.name if portal else ""
        if portal:
            cat_id = portal.category
            cat_obj = wl.get_category(cat_id)
            cat_label = cat_obj.label if cat_obj else category_labels.get(cat_id, cat_id.replace("_", " ").title())
        else:
            cat_id, cat_label = _default_category(domain)
        category_labels.setdefault(cat_id, cat_label)
        category_counts[cat_id] += 1
        if is_featured:
            featured_count += 1
            category_featured_counts[cat_id] += 1

        resolved_host = str(entry.get("resolved_host") or (portal.preferred_host if portal and portal.preferred_host else "") or domain)

        first_seen = str(entry.get("first_seen_at") or "")
        if len(first_seen) >= 7:
            monthly_discovery[first_seen[:7]] += 1

        last_changed = entry.get("last_changed_at")
        if last_changed:
            changed_recently += 1

        sites.append(
            {
                "domain": domain,
                "resolved_host": resolved_host,
                "dns_active": bool(dns_active),
                "display_name": display_name,
                "featured": is_featured,
                "priority": priority,
                "category_id": cat_id,
                "category_label": cat_label,
                "sector": sector,
                "status": status,
                "http_status": entry.get("http_status", 0),
                "ping_ms": entry.get("ping_ms", -1),
                "final_url": str(entry.get("final_url") or f"https://{resolved_host}/"),
                "title": str(entry.get("title") or ""),
                "server": str(entry.get("server") or ""),
                "ip": str(entry.get("ip") or ""),
                "asn": asn,
                "isp": str(entry.get("isp") or org),
                "org": org,
                "country": country,
                "is_hosted_in_bolivia": is_bo_hosted,
                "traceroute_hops": list(entry.get("traceroute_hops") or []),
                "tls_cert_valid": tls_valid,
                "tls_version": str(entry.get("tls_version") or ""),
                "tls_cipher": str(entry.get("tls_cipher") or ""),
                "tls_days_to_expiry": entry.get("tls_days_to_expiry"),
                "ssl_expiry": str(entry.get("ssl_expiry") or ""),
                "ssl_issuer": str(entry.get("ssl_issuer") or ""),
                "technologies": techs,
                "external_domains": ext_domains,
                "subdomains": list(entry.get("subdomains") or []),
                "dns_has_spf": bool(entry.get("dns_has_spf", False)),
                "dns_has_dmarc": bool(entry.get("dns_has_dmarc", False)),
                "dns_has_caa": bool(entry.get("dns_has_caa", False)),
                "dns_has_dnssec": bool(entry.get("dns_has_dnssec", False)),
                "wb_total_snapshots": wb_snaps if isinstance(wb_snaps, int) else 0,
                "wb_latest_archive_url": str(entry.get("wb_latest_archive_url") or ""),
                "consecutive_failures": int(entry.get("consecutive_failures") or 0),
                "down_since": entry.get("down_since"),
                "last_up_at": entry.get("last_up_at"),
                "last_checked_at": entry.get("last_checked_at"),
                "last_changed_at": last_changed,
                "change_count": int(entry.get("change_count") or 0),
                "last_archived_at": entry.get("last_archived_at"),
                "last_archive_reasons": list(entry.get("last_archive_reasons") or []),
                "uptime_history": list(entry.get("uptime_history") or []),
                "outage_history": list(entry.get("outage_history") or []),
            }
        )

    sites.sort(key=lambda s: (0 if s["featured"] else 1, s["priority"], s["domain"]))
    site_by_domain = {s["domain"]: s for s in sites}

    # Merge discovered subdomains from warehouse `domains` table and sibling entries
    discovered_all: set[str] = set(site_by_domain.keys())
    if warehouse is not None:
        try:
            dom_rows = warehouse.query_dicts("SELECT DISTINCT domain FROM domains_catalog LIMIT 5000")
            for row in dom_rows:
                d = str(row.get("domain") or "").strip().lower()
                if d:
                    discovered_all.add(d)
        except Exception:
            pass
        try:
            wg_rows = warehouse.query_dicts(
                "SELECT DISTINCT source_domain, target_domain FROM web_graph_edges LIMIT 2000"
            )
            for row in wg_rows:
                src = str(row.get("source_domain") or "").strip().lower()
                dst = str(row.get("target_domain") or "").strip().lower()
                if src and dst and src != dst:
                    graph_edges_set.add((src, dst))
        except Exception:
            pass

    subdomain_edges_set: set[tuple[str, str]] = set()
    subdomain_node_ids: set[str] = set()
    for s in sites:
        parent = s["domain"]
        existing_subs: dict[str, dict[str, Any]] = {}
        def _hydrate_sub(h: str, base_sub: dict[str, Any]) -> dict[str, Any]:
            sib = site_by_domain.get(h)
            country = str(base_sub.get("country") or (sib["country"] if sib else s["country"]) or "")
            return {
                "host": h,
                "parent_domain": parent,
                "role": str(base_sub.get("role") or (sib["title"] if sib and sib.get("title") else "Subdominio")),
                "status": str(base_sub.get("status") or (sib["status"] if sib else "unknown")),
                "http_status": base_sub.get("http_status", sib["http_status"] if sib else 0),
                "ping_ms": base_sub.get("ping_ms", sib["ping_ms"] if sib else -1),
                "ip": str(base_sub.get("ip") or (sib["ip"] if sib else "")),
                "asn": str(base_sub.get("asn") or (sib["asn"] if sib else s["asn"])),
                "org": str(base_sub.get("org") or (sib["org"] if sib else s["org"])),
                "country": country,
                "is_hosted_in_bolivia": "bolivia" in country.lower(),
                "tls_cert_valid": bool(base_sub.get("tls_cert_valid", sib["tls_cert_valid"] if sib else False)),
                "tls_version": str(base_sub.get("tls_version") or (sib["tls_version"] if sib else "")),
                "ssl_issuer": str(base_sub.get("ssl_issuer") or (sib["ssl_issuer"] if sib else "")),
                "ssl_expiry": str(base_sub.get("ssl_expiry") or (sib["ssl_expiry"] if sib else "")),
                "technologies": list(base_sub.get("technologies") or (sib["technologies"] if sib else [])),
                "connects_to": list(base_sub.get("connects_to") or (sib["external_domains"] if sib else [parent])),
                "uptime_history": list(base_sub.get("uptime_history") or (sib["uptime_history"] if sib else [])),
                "outage_history": list(base_sub.get("outage_history") or (sib["outage_history"] if sib else [])),
                "wb_total_snapshots": int(base_sub.get("wb_total_snapshots", sib["wb_total_snapshots"] if sib else 0) or 0),
                "wb_latest_archive_url": str(base_sub.get("wb_latest_archive_url") or (sib["wb_latest_archive_url"] if sib else "")),
            }

        for item in s["subdomains"]:
            if isinstance(item, dict) and item.get("host"):
                h = str(item["host"]).strip().lower()
                existing_subs[h] = _hydrate_sub(h, item)
            elif isinstance(item, str) and item.strip():
                h = item.strip().lower()
                existing_subs[h] = _hydrate_sub(h, {"host": h})
        suffix = f".{parent}"
        for cand in sorted(discovered_all):
            if cand != parent and cand.endswith(suffix) and cand not in existing_subs:
                existing_subs[cand] = _hydrate_sub(cand, {"host": cand, "role": "Subdominio detectado"})
        s["subdomains"] = list(existing_subs.values())[:25]
        for sub in s["subdomains"]:
            sh = str(sub.get("host") or "").strip().lower()
            if sh and sh != parent:
                subdomain_node_ids.add(sh)
                subdomain_edges_set.add((parent, sh))
                for target in sub.get("connects_to") or []:
                    td = str(target).strip().lower()
                    if td and td != sh and td != parent:
                        graph_edges_set.add((sh, td))

    in_degree: collections.Counter[str] = collections.Counter()
    out_degree: collections.Counter[str] = collections.Counter()
    edges_list: list[dict[str, Any]] = []
    for src, dst in sorted(graph_edges_set):
        out_degree[src] += 1
        in_degree[dst] += 1
        edges_list.append(
            {
                "source": src,
                "target": dst,
                "internal_bo": dst.endswith(".bo"),
                "relation": "link",
            }
        )
    for parent, sub in sorted(subdomain_edges_set):
        out_degree[parent] += 1
        in_degree[sub] += 1
        edges_list.append(
            {
                "source": parent,
                "target": sub,
                "internal_bo": True,
                "relation": "subdomain",
            }
        )

    node_ids = (
        set(site_by_domain.keys())
        | subdomain_node_ids
        | {e["source"] for e in edges_list}
        | {e["target"] for e in edges_list}
    )
    nodes_list: list[dict[str, Any]] = []
    for nid in sorted(node_ids):
        site_info = site_by_domain.get(nid)
        is_sub = nid in subdomain_node_ids and site_info is None
        nodes_list.append(
            {
                "id": nid,
                "is_monitored": site_info is not None,
                "is_bo": nid.endswith(".bo"),
                "is_subdomain": is_sub,
                "sector": (
                    site_info["sector"]
                    if site_info
                    else ("Subdominio .bo" if is_sub else ("Externo (.bo)" if nid.endswith(".bo") else "Terceros"))
                ),
                "status": site_info["status"] if site_info else ("subdomain" if is_sub else "external"),
                "in_degree": in_degree[nid],
                "out_degree": out_degree[nid],
            }
        )

    total = len(sites)
    down_sites = [s for s in sites if s["status"] == "down"]
    down_sites.sort(key=lambda s: (0 if s["featured"] else 1, s["priority"], -s["consecutive_failures"], s["domain"]))

    recent_changes = [s for s in sites if s["last_changed_at"] or s["last_archived_at"]]
    recent_changes.sort(
        key=lambda s: str(s["last_archived_at"] or s["last_changed_at"] or ""),
        reverse=True,
    )

    categories_series = [
        {
            "id": cid,
            "label": category_labels.get(cid, cid.replace("_", " ").title()),
            "description": category_descs.get(cid, ""),
            "count": cnt,
            "featured_count": category_featured_counts.get(cid, 0),
        }
        for cid, cnt in sorted(
            category_counts.items(),
            key=lambda kv: (category_order.get(kv[0], 999), -kv[1], kv[0]),
        )
    ]

    monthly_series = [{"month": m, "new_domains": c} for m, c in sorted(monthly_discovery.items())]
    countries_series = [
        {"country": c, "count": cnt, "is_bolivia": "bolivia" in c.lower()}
        for c, cnt in country_counter.most_common(12)
    ]
    asns_series = sorted(asn_meta.values(), key=lambda a: (-a["count"], a["asn"]))[:15]

    return {
        "generated_at": now.isoformat(),
        "tlp": "TLP:CLEAR",
        "summary": {
            "total_sites": total,
            "featured_sites": featured_count,
            "up_sites": up_count,
            "down_sites": down_count,
            "uptime_pct": round((up_count / total) * 100.0, 1) if total else 0.0,
            "valid_tls_sites": valid_tls_count,
            "valid_tls_pct": round((valid_tls_count / total) * 100.0, 1) if total else 0.0,
            "archived_sites": archived_in_wayback,
            "archived_pct": round((archived_in_wayback / total) * 100.0, 1) if total else 0.0,
            "hosted_in_bolivia": hosted_in_bolivia,
            "hosted_in_bolivia_pct": round((hosted_in_bolivia / total) * 100.0, 1) if total else 0.0,
            "sites_with_detected_changes": changed_recently,
            "graph_nodes": len(nodes_list),
            "graph_edges": len(edges_list),
        },
        "categories": categories_series,
        "top_technologies": [{"name": k, "count": v} for k, v in tech_counter.most_common(15)],
        "sectors": [{"sector": k, "count": v} for k, v in sector_counter.most_common()],
        "countries": countries_series,
        "asns": asns_series,
        "monthly_discovery": monthly_series,
        "web_graph": {
            "nodes": nodes_list,
            "edges": edges_list,
        },
        "down_sites": down_sites,
        "recent_changes": recent_changes[:30],
        "sites": sites,
    }


INDEX_HTML = """<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light dark">
  <title>Observatorio de la Web Boliviana (.bo) — Estado, Tecnologías y Archivo</title>
  <link rel="stylesheet" href="styles.css">
</head>
<body>
  <header class="site-header">
    <div class="container header-inner">
      <div>
        <p class="eyebrow">ODKN v0.4 · TLP:CLEAR · Monitoreo Automatizado</p>
        <h1>Observatorio de la Web Boliviana (<code>.bo</code>)</h1>
        <p class="subtitle">Disponibilidad en vivo, sitios caídos, stack tecnológico y preservación en Internet Archive / WARC.</p>
      </div>
      <div class="meta-badge">
        <span>Última actualización</span>
        <strong id="generated-at">Cargando…</strong>
      </div>
    </div>
  </header>

  <main class="container">
    <section aria-label="Indicadores principales" class="kpi-grid" id="kpi-grid"></section>

    <section class="panel alert-panel" id="down-section" aria-labelledby="down-heading">
      <div class="panel-header">
        <h2 id="down-heading">Sitios Caídos / Incidentes Activos</h2>
        <span class="pill pill-danger" id="down-badge">0 caídos</span>
      </div>
      <p class="panel-desc">Sitios con fallo HTTP ≥ 500 o sin respuesta en el último chequeo. Si existe respaldo histórico, se enlaza su última captura en Wayback Machine.</p>
      <div tabindex="0" role="region" aria-labelledby="down-heading" class="table-wrapper">
        <table class="data-table down-table">
          <caption class="sr-only">Listado de sitios bolivianos actualmente caídos</caption>
          <thead>
            <tr>
              <th scope="col">Dominio</th>
              <th scope="col">Sector</th>
              <th scope="col">HTTP</th>
              <th scope="col">Fallos seguidos</th>
              <th scope="col">Caído desde</th>
              <th scope="col">Último respaldo Archive</th>
            </tr>
          </thead>
          <tbody id="down-tbody"></tbody>
        </table>
      </div>
    </section>

    <section class="two-col">
      <article class="panel" aria-labelledby="tech-heading">
        <h2 id="tech-heading">Tecnologías más usadas</h2>
        <div id="tech-bars" class="bar-list"></div>
      </article>
      <article class="panel" aria-labelledby="sector-heading">
        <h2 id="sector-heading">Distribución por sector y crecimiento mensual</h2>
        <div id="sector-bars" class="bar-list"></div>
        <h3 class="sub-heading">Descubrimiento mensual (.bo)</h3>
        <div id="monthly-bars" class="bar-list"></div>
      </article>
    </section>

    <section class="panel" aria-labelledby="catalog-heading">
      <div class="panel-header">
        <h2 id="catalog-heading">Catálogo Completo de Sitios Monitoreados</h2>
        <span class="pill" id="filtered-count">0 sitios</span>
      </div>

      <form class="filters" id="filter-form" onsubmit="return false;">
        <label class="filter-field">
          <span>Buscar dominio, título o tecnología</span>
          <input type="search" id="search-input" placeholder="ej. umsa.bo, WordPress, gob.bo…">
        </label>
        <label class="filter-field">
          <span>Estado</span>
          <select id="status-filter">
            <option value="all">Todos</option>
            <option value="down">Solo caídos (DOWN)</option>
            <option value="up">Solo activos (UP)</option>
            <option value="tls_invalid">TLS inválido / sin HTTPS</option>
            <option value="no_archive">Sin respaldo en Archive</option>
            <option value="changed">Con cambios detectados</option>
          </select>
        </label>
        <label class="filter-field">
          <span>Sector</span>
          <select id="sector-filter">
            <option value="all">Todos los sectores</option>
          </select>
        </label>
        <label class="filter-field">
          <span>Tecnología</span>
          <select id="tech-filter">
            <option value="all">Todas las tecnologías</option>
          </select>
        </label>
      </form>

      <div tabindex="0" role="region" aria-labelledby="catalog-heading" class="table-wrapper">
        <table class="data-table catalog-table">
          <caption class="sr-only">Catálogo monitoreado de sitios web bolivianos</caption>
          <thead>
            <tr>
              <th scope="col">Dominio</th>
              <th scope="col">Estado</th>
              <th scope="col">HTTP / RTT</th>
              <th scope="col">TLS</th>
              <th scope="col">Tecnologías</th>
              <th scope="col">DNS (SPF/DMARC)</th>
              <th scope="col">Archive / Cambios</th>
            </tr>
          </thead>
          <tbody id="catalog-tbody"></tbody>
        </table>
      </div>
    </section>

    <section class="panel" aria-labelledby="changes-heading">
      <h2 id="changes-heading">Últimos Cambios Detectados y Archivados Automáticos</h2>
      <div tabindex="0" role="region" aria-labelledby="changes-heading" class="table-wrapper">
        <table class="data-table changes-table">
          <caption class="sr-only">Registro de cambios detectados y envíos a Wayback Machine / WARC</caption>
          <thead>
            <tr>
              <th scope="col">Dominio</th>
              <th scope="col">Último cambio</th>
              <th scope="col">Último archivado</th>
              <th scope="col">Motivo</th>
              <th scope="col">Capturas Archive</th>
            </tr>
          </thead>
          <tbody id="changes-tbody"></tbody>
        </table>
      </div>
    </section>
  </main>

  <footer class="site-footer container">
    <p>Datos públicos <code>TLP:CLEAR</code> generados mediante <strong>ODKN v0.4</strong> consumiendo <code>crtsh_scanner</code>. Los registros privados de WHOIS (<code>TLP:GREEN</code>) nunca se exponen en este panel.</p>
  </footer>

  <script src="app.js" defer></script>
</body>
</html>
"""

STYLES_CSS = """/* Modern Web Guidance: color-scheme + light-dark() with prefers-color-scheme fallback */
:root {
  --bg-light: #f6f8fa;
  --bg-dark: #0d1117;
  --surface-light: #ffffff;
  --surface-dark: #161b22;
  --border-light: #d0d7de;
  --border-dark: #30363d;
  --text-light: #1f2328;
  --text-dark: #e6edf3;
  --muted-light: #59636e;
  --muted-dark: #8b949e;
  --accent-light: #0969da;
  --accent-dark: #58a6ff;
  --ok-light: #1a7f37;
  --ok-dark: #3fb950;
  --danger-light: #cf222e;
  --danger-dark: #f85149;
  --warn-light: #9a6700;
  --warn-dark: #d29922;

  --bg: var(--bg-light);
  --surface: var(--surface-light);
  --border: var(--border-light);
  --text: var(--text-light);
  --muted: var(--muted-light);
  --accent: var(--accent-light);
  --ok: var(--ok-light);
  --danger: var(--danger-light);
  --warn: var(--warn-light);

  color-scheme: light dark;
}

@media (prefers-color-scheme: dark) {
  :root {
    --bg: var(--bg-dark);
    --surface: var(--surface-dark);
    --border: var(--border-dark);
    --text: var(--text-dark);
    --muted: var(--muted-dark);
    --accent: var(--accent-dark);
    --ok: var(--ok-dark);
    --danger: var(--danger-dark);
    --warn: var(--warn-dark);
  }
}

@supports (color: light-dark(white, black)) {
  :root {
    --bg: light-dark(var(--bg-light), var(--bg-dark));
    --surface: light-dark(var(--surface-light), var(--surface-dark));
    --border: light-dark(var(--border-light), var(--border-dark));
    --text: light-dark(var(--text-light), var(--text-dark));
    --muted: light-dark(var(--muted-light), var(--muted-dark));
    --accent: light-dark(var(--accent-light), var(--accent-dark));
    --ok: light-dark(var(--ok-light), var(--ok-dark));
    --danger: light-dark(var(--danger-light), var(--danger-dark));
    --warn: light-dark(var(--warn-light), var(--warn-dark));
  }
}

* { box-sizing: border-box; }

body {
  margin: 0;
  font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  background: var(--bg);
  color: var(--text);
  line-height: 1.5;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  border: 0;
}

.container {
  max-inline-size: 1280px;
  margin-inline: auto;
  padding-inline: 1.25rem;
}

.site-header {
  background: var(--surface);
  border-block-end: 1px solid var(--border);
  padding-block: 1.5rem;
  margin-block-end: 1.5rem;
}

.header-inner {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
}

.eyebrow {
  margin: 0 0 0.25rem;
  font-size: 0.78rem;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--accent);
  font-weight: 600;
}

h1 { margin: 0; font-size: clamp(1.4rem, 2.5vw, 2rem); }
.subtitle { margin: 0.35rem 0 0; color: var(--muted); }

.meta-badge {
  display: flex;
  flex-direction: column;
  padding: 0.65rem 1rem;
  border: 1px solid var(--border);
  border-radius: 0.65rem;
  background: var(--bg);
  font-size: 0.85rem;
}

.kpi-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 1rem;
  margin-block-end: 1.5rem;
}

.kpi-card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 0.75rem;
  padding: 1rem 1.2rem;
}

.kpi-label { font-size: 0.82rem; color: var(--muted); margin: 0; }
.kpi-value { font-size: 1.75rem; font-weight: 700; margin: 0.25rem 0 0; }
.kpi-sub { font-size: 0.8rem; color: var(--muted); margin: 0.2rem 0 0; }
.kpi-card.danger .kpi-value { color: var(--danger); }
.kpi-card.ok .kpi-value { color: var(--ok); }

.panel {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 0.85rem;
  padding: 1.25rem;
  margin-block-end: 1.5rem;
}

.alert-panel { border-inline-start: 4px solid var(--danger); }
.panel-header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.75rem; }
.panel h2 { margin: 0 0 0.5rem; font-size: 1.15rem; }
.sub-heading { margin: 1.25rem 0 0.5rem; font-size: 0.95rem; color: var(--muted); }
.panel-desc { margin: 0 0 1rem; font-size: 0.9rem; color: var(--muted); }

.two-col {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
  gap: 1.25rem;
}

.pill {
  display: inline-block;
  padding: 0.2rem 0.65rem;
  border-radius: 999px;
  font-size: 0.78rem;
  font-weight: 600;
  border: 1px solid var(--border);
}

.pill-up { color: var(--ok); border-color: var(--ok); }
.pill-danger { color: var(--danger); border-color: var(--danger); }
.pill-warn { color: var(--warn); border-color: var(--warn); }

.filters {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
  gap: 0.75rem;
  margin-block-end: 1rem;
}

.filter-field { display: flex; flex-direction: column; gap: 0.25rem; font-size: 0.82rem; color: var(--muted); }
.filter-field input,
.filter-field select {
  padding: 0.5rem 0.65rem;
  border: 1px solid var(--border);
  border-radius: 0.5rem;
  background: var(--bg);
  color: var(--text);
  font: inherit;
}

.bar-list { display: flex; flex-direction: column; gap: 0.55rem; }
.bar-row { display: grid; grid-template-columns: minmax(120px, 1fr) 2fr auto; align-items: center; gap: 0.65rem; font-size: 0.86rem; }
.bar-track { block-size: 0.6rem; border-radius: 999px; background: var(--bg); border: 1px solid var(--border); overflow: hidden; }
.bar-fill { block-size: 100%; background: var(--accent); border-radius: 999px; }

/* Responsive data table with container queries & sticky headers */
.table-wrapper {
  overflow: auto;
  max-inline-size: 100%;
  max-block-size: min(560px, 75vh);
  container-type: inline-size;
  border: 1px solid var(--border);
  border-radius: 0.6rem;
}

.data-table {
  width: 100%;
  border-collapse: separate;
  border-spacing: 0;
  font-size: 0.88rem;
}

.data-table thead {
  position: sticky;
  inset-block-start: 0;
  z-index: 2;
  background: var(--bg);
}

.data-table th,
.data-table td {
  padding: 0.6rem 0.75rem;
  text-align: start;
  border-block-end: 1px solid var(--border);
  vertical-align: top;
}

.data-table tbody th {
  position: sticky;
  inset-inline-start: 0;
  z-index: 1;
  background: var(--surface);
  font-weight: 600;
}

.data-table a { color: var(--accent); text-decoration: none; }
.data-table a:hover { text-decoration: underline; }

.tag-list { display: flex; flex-wrap: wrap; gap: 0.25rem; }
.tag {
  font-size: 0.74rem;
  padding: 0.1rem 0.45rem;
  border-radius: 0.35rem;
  background: var(--bg);
  border: 1px solid var(--border);
}

.empty-cell { text-align: center; color: var(--muted); padding: 1.5rem; }

@container (width < 680px) {
  .data-table, .data-table thead, .data-table tbody, .data-table tr, .data-table th, .data-table td {
    display: block;
  }
  .data-table thead { display: none; }
  .data-table tr { margin-block-end: 0.75rem; border-block-end: 2px solid var(--border); }
  .data-table tbody th {
    position: sticky;
    inset-block-start: 0;
    z-index: 2;
    background: var(--bg);
  }
  .data-table td::before {
    content: attr(data-label) ": ";
    font-weight: 600;
    color: var(--muted);
  }
}

.site-footer {
  padding-block: 1.5rem 2.5rem;
  font-size: 0.82rem;
  color: var(--muted);
  text-align: center;
}
"""

APP_JS = """/* Strict XSS-safe DOM rendering using createElement/textContent and validated http(s) links only. */
(function () {
  "use strict";

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function safeExternalLink(url, label) {
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
        return el("span", "", label);
      }
      const a = el("a", "", label);
      a.href = parsed.href;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      return a;
    } catch {
      return el("span", "", label);
    }
  }

  function fmtDate(iso) {
    if (!iso) return "—";
    try {
      return new Intl.DateTimeFormat("es-BO", {
        dateStyle: "short",
        timeStyle: "short",
      }).format(new Date(iso));
    } catch {
      return String(iso).slice(0, 16);
    }
  }

  function renderKpis(summary) {
    const grid = document.getElementById("kpi-grid");
    grid.replaceChildren();
    const cards = [
      { label: "Sitios .bo monitoreados", value: summary.total_sites, sub: `${summary.hosted_in_bolivia} alojados en Bolivia`, cls: "" },
      { label: "Activos (UP)", value: summary.up_sites, sub: `${summary.uptime_pct}% disponibilidad`, cls: "ok" },
      { label: "Caídos (DOWN)", value: summary.down_sites, sub: "Requieren revisión / respaldo", cls: summary.down_sites > 0 ? "danger" : "ok" },
      { label: "TLS válido", value: `${summary.valid_tls_pct}%`, sub: `${summary.valid_tls_sites} certificados válidos`, cls: "" },
      { label: "Preservados en Archive", value: `${summary.archived_pct}%`, sub: `${summary.archived_sites} sitios con captura`, cls: "" },
      { label: "Con cambios detectados", value: summary.sites_with_detected_changes, sub: "Elegibles para archivado automático", cls: "" },
    ];
    for (const c of cards) {
      const card = el("article", `kpi-card ${c.cls}`.trim());
      card.append(el("p", "kpi-label", c.label), el("p", "kpi-value", c.value), el("p", "kpi-sub", c.sub));
      grid.appendChild(card);
    }
  }

  function renderBars(containerId, items, labelKey, countKey) {
    const box = document.getElementById(containerId);
    box.replaceChildren();
    if (!items || !items.length) {
      box.appendChild(el("p", "panel-desc", "Sin datos todavía."));
      return;
    }
    const maxVal = Math.max(...items.map((x) => x[countKey] || 0), 1);
    for (const item of items) {
      const row = el("div", "bar-row");
      const track = el("div", "bar-track");
      const fill = el("div", "bar-fill");
      fill.style.width = `${Math.max(4, Math.round((item[countKey] / maxVal) * 100))}%`;
      track.appendChild(fill);
      row.append(el("span", "", item[labelKey]), track, el("strong", "", item[countKey]));
      box.appendChild(row);
    }
  }

  function renderDownTable(downSites) {
    const tbody = document.getElementById("down-tbody");
    const badge = document.getElementById("down-badge");
    badge.textContent = `${downSites.length} caído(s)`;
    badge.className = downSites.length > 0 ? "pill pill-danger" : "pill pill-up";
    tbody.replaceChildren();

    if (!downSites.length) {
      const tr = el("tr");
      const td = el("td", "empty-cell", "Todos los sitios monitoreados respondieron correctamente en la última corrida.");
      td.colSpan = 6;
      tr.appendChild(td);
      tbody.appendChild(tr);
      return;
    }

    for (const s of downSites) {
      const tr = el("tr");
      const th = el("th");
      th.scope = "row";
      th.appendChild(safeExternalLink(`https://${s.domain}`, s.domain));
      tr.appendChild(th);

      const tdSector = el("td", "", s.sector);
      tdSector.dataset.label = "Sector";
      const tdHttp = el("td", "", s.http_status ? String(s.http_status) : "Sin respuesta");
      tdHttp.dataset.label = "HTTP";
      const tdFail = el("td", "", String(s.consecutive_failures));
      tdFail.dataset.label = "Fallos seguidos";
      const tdSince = el("td", "", fmtDate(s.down_since));
      tdSince.dataset.label = "Caído desde";
      const tdWb = el("td");
      tdWb.dataset.label = "Último respaldo Archive";
      if (s.wb_latest_archive_url) {
        tdWb.appendChild(safeExternalLink(s.wb_latest_archive_url, `Ver en Wayback (${s.wb_total_snapshots})`));
      } else {
        tdWb.textContent = "Sin captura conocida";
      }
      tr.append(tdSector, tdHttp, tdFail, tdSince, tdWb);
      tbody.appendChild(tr);
    }
  }

  function renderCatalog(sites) {
    const tbody = document.getElementById("catalog-tbody");
    const countPill = document.getElementById("filtered-count");
    countPill.textContent = `${sites.length} sitio(s)`;
    tbody.replaceChildren();

    if (!sites.length) {
      const tr = el("tr");
      const td = el("td", "empty-cell", "Ningún sitio coincide con los filtros actuales.");
      td.colSpan = 7;
      tr.appendChild(td);
      tbody.appendChild(tr);
      return;
    }

    for (const s of sites) {
      const tr = el("tr");
      const th = el("th");
      th.scope = "row";
      th.appendChild(safeExternalLink(`https://${s.domain}`, s.domain));
      if (s.title) {
        th.appendChild(el("div", "kpi-sub", s.title.slice(0, 70)));
      }
      tr.appendChild(th);

      const tdStatus = el("td");
      tdStatus.dataset.label = "Estado";
      const pill = el("span", s.status === "down" ? "pill pill-danger" : "pill pill-up", s.status.toUpperCase());
      tdStatus.appendChild(pill);

      const tdHttp = el("td", "", `${s.http_status || "—"} · ${s.ping_ms >= 0 ? `${s.ping_ms} ms` : "—"}`);
      tdHttp.dataset.label = "HTTP / RTT";

      const tdTls = el("td");
      tdTls.dataset.label = "TLS";
      tdTls.appendChild(
        el("span", s.tls_cert_valid ? "pill pill-up" : "pill pill-warn", s.tls_cert_valid ? (s.tls_version || "Válido") : "Inválido/No HTTPS")
      );

      const tdTech = el("td");
      tdTech.dataset.label = "Tecnologías";
      const tags = el("div", "tag-list");
      for (const t of (s.technologies || []).slice(0, 6)) {
        tags.appendChild(el("span", "tag", t));
      }
      if (!tags.childElementCount) tags.textContent = "—";
      tdTech.appendChild(tags);

      const tdDns = el("td", "", `SPF:${s.dns_has_spf ? "Sí" : "No"} · DMARC:${s.dns_has_dmarc ? "Sí" : "No"}`);
      tdDns.dataset.label = "DNS";

      const tdArch = el("td");
      tdArch.dataset.label = "Archive / Cambios";
      if (s.wb_latest_archive_url) {
        tdArch.appendChild(safeExternalLink(s.wb_latest_archive_url, `Wayback (${s.wb_total_snapshots})`));
      } else {
        tdArch.appendChild(el("span", "", `Wayback (${s.wb_total_snapshots})`));
      }
      if (s.change_count > 0) {
        tdArch.appendChild(el("div", "kpi-sub", `${s.change_count} cambio(s)`));
      }

      tr.append(tdStatus, tdHttp, tdTls, tdTech, tdDns, tdArch);
      tbody.appendChild(tr);
    }
  }

  function renderChangesTable(changes) {
    const tbody = document.getElementById("changes-tbody");
    tbody.replaceChildren();
    if (!changes.length) {
      const tr = el("tr");
      const td = el("td", "empty-cell", "Aún no se registran cambios o envíos automáticos a Archive.");
      td.colSpan = 5;
      tr.appendChild(td);
      tbody.appendChild(tr);
      return;
    }
    for (const s of changes) {
      const tr = el("tr");
      const th = el("th");
      th.scope = "row";
      th.textContent = s.domain;
      tr.appendChild(th);

      const tdCh = el("td", "", fmtDate(s.last_changed_at));
      tdCh.dataset.label = "Último cambio";
      const tdAr = el("td", "", fmtDate(s.last_archived_at));
      tdAr.dataset.label = "Último archivado";
      const tdRe = el("td", "", (s.last_archive_reasons || []).join(", ") || "—");
      tdRe.dataset.label = "Motivo";
      const tdWb = el("td", "", String(s.wb_total_snapshots || 0));
      tdWb.dataset.label = "Capturas Archive";
      tr.append(tdCh, tdAr, tdRe, tdWb);
      tbody.appendChild(tr);
    }
  }

  async function init() {
    const resp = await fetch("data.json", { cache: "no-store" });
    const data = await resp.json();

    document.getElementById("generated-at").textContent = fmtDate(data.generated_at);
    renderKpis(data.summary);
    renderDownTable(data.down_sites || []);
    renderBars("tech-bars", data.top_technologies || [], "name", "count");
    renderBars("sector-bars", data.sectors || [], "sector", "count");
    renderBars("monthly-bars", data.monthly_discovery || [], "month", "new_domains");
    renderChangesTable(data.recent_changes || []);

    const sectorSel = document.getElementById("sector-filter");
    for (const s of data.sectors || []) {
      const opt = el("option", "", `${s.sector} (${s.count})`);
      opt.value = s.sector;
      sectorSel.appendChild(opt);
    }

    const techSel = document.getElementById("tech-filter");
    for (const t of data.top_technologies || []) {
      const opt = el("option", "", `${t.name} (${t.count})`);
      opt.value = t.name;
      techSel.appendChild(opt);
    }

    const allSites = data.sites || [];
    const searchInput = document.getElementById("search-input");
    const statusSel = document.getElementById("status-filter");

    function applyFilters() {
      const q = searchInput.value.trim().toLowerCase();
      const st = statusSel.value;
      const sec = sectorSel.value;
      const tech = techSel.value;

      const filtered = allSites.filter((s) => {
        if (q) {
          const hay = `${s.domain} ${s.title} ${(s.technologies || []).join(" ")}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        if (st === "down" && s.status !== "down") return false;
        if (st === "up" && s.status !== "up") return false;
        if (st === "tls_invalid" && s.tls_cert_valid) return false;
        if (st === "no_archive" && (s.wb_total_snapshots > 0 || s.last_archived_at)) return false;
        if (st === "changed" && !s.last_changed_at) return false;
        if (sec !== "all" && s.sector !== sec) return false;
        if (tech !== "all" && !(s.technologies || []).includes(tech)) return false;
        return true;
      });
      renderCatalog(filtered);
    }

    searchInput.addEventListener("input", applyFilters);
    statusSel.addEventListener("change", applyFilters);
    sectorSel.addEventListener("change", applyFilters);
    techSel.addEventListener("change", applyFilters);
    applyFilters();
  }

  init().catch((err) => {
    const elErr = document.getElementById("generated-at");
    if (elErr) elErr.textContent = `Error cargando data.json: ${err}`;
  });
})();
"""


def build_dashboard(
    state_file: Path,
    dashboard_dir: Path,
    warehouse: Warehouse | None = None,
    *,
    now: datetime.datetime | None = None,
    whitelist: WhitelistConfig | None = None,
) -> dict[str, Any]:
    dashboard_dir = Path(dashboard_dir).resolve()
    dashboard_dir.mkdir(parents=True, exist_ok=True)

    payload = build_dashboard_payload(state_file, warehouse=warehouse, now=now, whitelist=whitelist)
    (dashboard_dir / "data.json").write_text(
        json.dumps(payload, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )
    (dashboard_dir / "index.html").write_text(INDEX_HTML, encoding="utf-8")
    (dashboard_dir / "styles.css").write_text(STYLES_CSS, encoding="utf-8")
    (dashboard_dir / "app.js").write_text(APP_JS, encoding="utf-8")
    (dashboard_dir / ".nojekyll").write_text("", encoding="utf-8")
    return payload
