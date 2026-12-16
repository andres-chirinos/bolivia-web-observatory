export interface HopInfo {
  hop: number;
  host: string;
  ip: string;
  asn?: string;
  location: string;
  rtt_ms: number;
  is_bolivia?: boolean;
}

export interface SubdomainInfo {
  host: string;
  parent_domain?: string;
  role: string;
  status: 'up' | 'down' | 'unknown';
  http_status?: number;
  ping_ms?: number;
  ip?: string;
  asn?: string;
  org?: string;
  country?: string;
  is_hosted_in_bolivia?: boolean;
  tls_cert_valid?: boolean;
  tls_version?: string;
  ssl_issuer?: string;
  ssl_expiry?: string;
  technologies?: string[];
  connects_to?: string[];
  uptime_history?: UptimeDay[];
  outage_history?: OutageIncident[];
  wb_total_snapshots?: number;
  wb_latest_archive_url?: string;
}

export interface UptimeDay {
  date: string;
  status: 'up' | 'degraded' | 'down';
  checks: number;
  failures: number;
}

export interface OutageIncident {
  started_at: string;
  ended_at: string | null;
  duration_minutes: number | null;
  http_status: number;
  reason: string;
}

export interface CategorySummary {
  id: string;
  label: string;
  description?: string;
  count: number;
  featured_count: number;
}

export interface SiteRecord {
  domain: string;
  resolved_host?: string;
  display_name?: string;
  featured?: boolean;
  priority?: number;
  category_id?: string;
  category_label?: string;
  parent_domain?: string;
  sector: string;
  status: 'up' | 'down' | 'unknown';
  http_status: number;
  ping_ms: number;
  final_url: string;
  title: string;
  server: string;
  ip: string;
  asn: string;
  isp: string;
  org: string;
  country: string;
  is_hosted_in_bolivia: boolean;
  traceroute_hops: HopInfo[];
  tls_cert_valid: boolean;
  tls_version: string;
  tls_cipher: string;
  tls_days_to_expiry: number | null;
  ssl_expiry: string;
  ssl_issuer: string;
  technologies: string[];
  external_domains: string[];
  subdomains: SubdomainInfo[];
  uptime_history: UptimeDay[];
  outage_history: OutageIncident[];
  dns_has_spf: boolean;
  dns_has_dmarc: boolean;
  dns_has_caa: boolean;
  dns_has_dnssec: boolean;
  wb_total_snapshots: number;
  wb_latest_archive_url: string;
  consecutive_failures: number;
  down_since: string | null;
  last_up_at: string | null;
  last_checked_at: string | null;
  last_changed_at: string | null;
  change_count: number;
  last_archived_at: string | null;
  last_archive_reasons: string[];
}

export interface GraphNode {
  id: string;
  is_monitored: boolean;
  is_bo: boolean;
  is_subdomain?: boolean;
  sector: string;
  status: string;
  in_degree: number;
  out_degree: number;
}

export interface GraphEdge {
  source: string;
  target: string;
  internal_bo: boolean;
  relation?: 'link' | 'subdomain';
}

export interface ObservatoryPayload {
  generated_at: string;
  tlp: string;
  is_sample?: boolean;
  summary: {
    total_sites: number;
    featured_sites?: number;
    up_sites: number;
    down_sites: number;
    uptime_pct: number;
    valid_tls_sites: number;
    valid_tls_pct: number;
    archived_sites: number;
    archived_pct: number;
    hosted_in_bolivia: number;
    hosted_in_bolivia_pct: number;
    sites_with_detected_changes: number;
    graph_nodes: number;
    graph_edges: number;
  };
  categories?: CategorySummary[];
  top_technologies: { name: string; count: number }[];
  sectors: { sector: string; count: number }[];
  countries: { country: string; count: number; is_bolivia: boolean }[];
  asns: { asn: string; org: string; country: string; is_bolivia: boolean; count: number }[];
  monthly_discovery: { month: string; new_domains: number }[];
  web_graph: {
    nodes: GraphNode[];
    edges: GraphEdge[];
  };
  down_sites: SiteRecord[];
  recent_changes: SiteRecord[];
  sites: SiteRecord[];
}

function make30Days(degradedDays: number[], downDays: number[]): UptimeDay[] {
  const days: UptimeDay[] = [];
  const base = new Date('2026-12-15T00:00:00Z');
  for (let i = 29; i >= 0; i--) {
    const d = new Date(base.getTime() - i * 86400000);
    const iso = d.toISOString().slice(0, 10);
    const idxFromEnd = i;
    if (downDays.includes(idxFromEnd)) {
      days.push({ date: iso, status: 'down', checks: 4, failures: 4 });
    } else if (degradedDays.includes(idxFromEnd)) {
      days.push({ date: iso, status: 'degraded', checks: 4, failures: 1 });
    } else {
      days.push({ date: iso, status: 'up', checks: 4, failures: 0 });
    }
  }
  return days;
}

const SAMPLE_SITES: SiteRecord[] = [
  {
    domain: 'gob.bo',
    sector: 'Estado',
    status: 'up',
    http_status: 200,
    ping_ms: 28,
    final_url: 'https://www.gob.bo/',
    title: 'Portal del Estado Plurinacional de Bolivia',
    server: 'nginx',
    ip: '200.105.172.14',
    asn: 'AS262155',
    isp: 'AGETIC Bolivia',
    org: 'AGETIC Bolivia',
    country: 'Bolivia',
    is_hosted_in_bolivia: true,
    traceroute_hops: [
      { hop: 1, host: 'cpe-lpz.entel.bo', ip: '190.129.10.1', asn: 'ENTEL', location: 'La Paz, Bolivia', rtt_ms: 6, is_bolivia: true },
      { hop: 2, host: 'ixp-lpz.pit.bo', ip: '200.105.128.4', asn: 'PIT Bolivia', location: 'Punto de intercambio (La Paz)', rtt_ms: 14, is_bolivia: true },
      { hop: 3, host: 'www.gob.bo', ip: '200.105.172.14', asn: 'AGETIC', location: 'Centro de datos estatal (La Paz)', rtt_ms: 28, is_bolivia: true },
    ],
    tls_cert_valid: true,
    tls_version: 'TLS 1.3',
    tls_cipher: 'AES-256',
    tls_days_to_expiry: 54,
    ssl_expiry: '2027-02-07',
    ssl_issuer: "Let's Encrypt",
    technologies: ['Nginx', 'React', 'Node.js'],
    external_domains: ['agetic.gob.bo', 'minsalud.gob.bo', 'aduana.gob.bo', 'impuestos.gob.bo', 'ine.gob.bo', 'fonts.googleapis.com'],
    subdomains: [
      { host: 'tramites.gob.bo', role: 'Trámites ciudadanos', status: 'up', country: 'Bolivia', technologies: ['Nginx', 'Angular', 'Keycloak'], connects_to: ['gob.bo', 'agetic.gob.bo', 'impuestos.gob.bo'] },
      { host: 'ciudadania.gob.bo', role: 'Ciudadanía Digital', status: 'up', country: 'Bolivia', technologies: ['Nginx', 'React', 'Node.js'], connects_to: ['gob.bo', 'agetic.gob.bo', 'minsalud.gob.bo'] },
      { host: 'datos.gob.bo', role: 'Datos abiertos', status: 'up', country: 'Bolivia', technologies: ['Nginx', 'CKAN', 'Python'], connects_to: ['gob.bo', 'ine.gob.bo'] },
    ],
    uptime_history: make30Days([11], []),
    outage_history: [
      { started_at: '2026-12-04T06:15:00Z', ended_at: '2026-12-04T07:05:00Z', duration_minutes: 50, http_status: 503, reason: 'Mantenimiento programado del portal' },
    ],
    dns_has_spf: true,
    dns_has_dmarc: true,
    dns_has_caa: true,
    dns_has_dnssec: true,
    wb_total_snapshots: 890,
    wb_latest_archive_url: 'https://web.archive.org/web/20261214/https://www.gob.bo/',
    consecutive_failures: 0,
    down_since: null,
    last_up_at: '2026-12-15T19:55:00Z',
    last_checked_at: '2026-12-15T19:55:00Z',
    last_changed_at: '2026-12-14T08:00:00Z',
    change_count: 2,
    last_archived_at: '2026-12-14T08:04:00Z',
    last_archive_reasons: ['Cambio de contenido'],
  },
  {
    domain: 'agetic.gob.bo',
    sector: 'Estado',
    status: 'up',
    http_status: 200,
    ping_ms: 24,
    final_url: 'https://www.agetic.gob.bo/',
    title: 'AGETIC — Gobierno Electrónico',
    server: 'nginx',
    ip: '200.105.172.22',
    asn: 'AS262155',
    isp: 'AGETIC Bolivia',
    org: 'AGETIC Bolivia',
    country: 'Bolivia',
    is_hosted_in_bolivia: true,
    traceroute_hops: [
      { hop: 1, host: 'cpe-lpz.entel.bo', ip: '190.129.10.1', asn: 'ENTEL', location: 'La Paz, Bolivia', rtt_ms: 5, is_bolivia: true },
      { hop: 2, host: 'ixp-lpz.pit.bo', ip: '200.105.128.4', asn: 'PIT Bolivia', location: 'Punto de intercambio (La Paz)', rtt_ms: 13, is_bolivia: true },
      { hop: 3, host: 'www.agetic.gob.bo', ip: '200.105.172.22', asn: 'AGETIC', location: 'La Paz, Bolivia', rtt_ms: 24, is_bolivia: true },
    ],
    tls_cert_valid: true,
    tls_version: 'TLS 1.3',
    tls_cipher: 'AES-256',
    tls_days_to_expiry: 64,
    ssl_expiry: '2027-02-17',
    ssl_issuer: "Let's Encrypt",
    technologies: ['Nginx', 'React', 'Node.js'],
    external_domains: ['gob.bo', 'umsa.bo', 'fonts.googleapis.com'],
    subdomains: [
      { host: 'softwarelibre.agetic.gob.bo', role: 'Repositorio y comunidad', status: 'up', country: 'Bolivia', technologies: ['Nginx', 'GitLab', 'Ruby'], connects_to: ['agetic.gob.bo', 'gob.bo'] },
      { host: 'test.agetic.gob.bo', role: 'Entorno de pruebas', status: 'up', country: 'Bolivia', technologies: ['Nginx', 'Node.js'], connects_to: ['agetic.gob.bo'] },
    ],
    uptime_history: make30Days([], []),
    outage_history: [],
    dns_has_spf: true,
    dns_has_dmarc: true,
    dns_has_caa: true,
    dns_has_dnssec: true,
    wb_total_snapshots: 412,
    wb_latest_archive_url: 'https://web.archive.org/web/20261215/https://www.agetic.gob.bo/',
    consecutive_failures: 0,
    down_since: null,
    last_up_at: '2026-12-15T19:55:00Z',
    last_checked_at: '2026-12-15T19:55:00Z',
    last_changed_at: '2026-12-15T14:00:00Z',
    change_count: 3,
    last_archived_at: '2026-12-15T14:05:00Z',
    last_archive_reasons: ['Cambio de contenido'],
  },
  {
    domain: 'umsa.bo',
    sector: 'Educación',
    status: 'up',
    http_status: 200,
    ping_ms: 33,
    final_url: 'https://www.umsa.bo/',
    title: 'Universidad Mayor de San Andrés',
    server: 'nginx',
    ip: '190.129.68.18',
    asn: 'AS6568',
    isp: 'ENTEL Bolivia',
    org: 'ENTEL Bolivia',
    country: 'Bolivia',
    is_hosted_in_bolivia: true,
    traceroute_hops: [
      { hop: 1, host: 'cpe-lpz.entel.bo', ip: '190.129.10.1', asn: 'ENTEL', location: 'La Paz, Bolivia', rtt_ms: 6, is_bolivia: true },
      { hop: 2, host: 'core-lpz.entel.bo', ip: '190.129.2.11', asn: 'ENTEL', location: 'Red troncal La Paz', rtt_ms: 17, is_bolivia: true },
      { hop: 3, host: 'www.umsa.bo', ip: '190.129.68.18', asn: 'ENTEL', location: 'Campus UMSA (La Paz)', rtt_ms: 33, is_bolivia: true },
    ],
    tls_cert_valid: true,
    tls_version: 'TLS 1.3',
    tls_cipher: 'AES-256',
    tls_days_to_expiry: 48,
    ssl_expiry: '2027-02-01',
    ssl_issuer: "Let's Encrypt",
    technologies: ['Nginx', 'WordPress', 'PHP', 'Bootstrap'],
    external_domains: ['agetic.gob.bo', 'umss.edu.bo', 'fonts.googleapis.com', 'cdn.jsdelivr.net'],
    subdomains: [
      { host: 'sia.umsa.bo', role: 'Sistema académico', status: 'up', country: 'Bolivia', technologies: ['Apache', 'PHP', 'PostgreSQL'], connects_to: ['umsa.bo'] },
      { host: 'biblioteca.umsa.bo', role: 'Biblioteca y tesis', status: 'up', country: 'Bolivia', technologies: ['Apache', 'DSpace', 'Java'], connects_to: ['umsa.bo', 'umss.edu.bo'] },
      { host: 'correo.umsa.bo', role: 'Correo institucional', status: 'up', country: 'Estados Unidos', technologies: ['Google Workspace'], connects_to: ['umsa.bo'] },
      { host: 'fcpn.umsa.bo', role: 'Facultad de Ciencias Puras', status: 'down', country: 'Bolivia', technologies: ['Apache', 'WordPress', 'PHP'], connects_to: ['umsa.bo', 'sia.umsa.bo'] },
    ],
    uptime_history: make30Days([19, 7], []),
    outage_history: [
      { started_at: '2026-12-08T15:20:00Z', ended_at: '2026-12-08T16:40:00Z', duration_minutes: 80, http_status: 503, reason: 'Alta demanda en inscripciones' },
      { started_at: '2026-11-26T04:10:00Z', ended_at: '2026-11-26T05:00:00Z', duration_minutes: 50, http_status: 0, reason: 'Sin respuesta de red' },
    ],
    dns_has_spf: true,
    dns_has_dmarc: false,
    dns_has_caa: false,
    dns_has_dnssec: false,
    wb_total_snapshots: 634,
    wb_latest_archive_url: 'https://web.archive.org/web/20261215/https://www.umsa.bo/',
    consecutive_failures: 0,
    down_since: null,
    last_up_at: '2026-12-15T19:55:00Z',
    last_checked_at: '2026-12-15T19:55:00Z',
    last_changed_at: '2026-12-15T02:00:00Z',
    change_count: 1,
    last_archived_at: '2026-12-15T02:03:00Z',
    last_archive_reasons: ['Cambio de herramientas'],
  },
  {
    domain: 'minsalud.gob.bo',
    sector: 'Estado',
    status: 'down',
    http_status: 503,
    ping_ms: 41,
    final_url: 'https://www.minsalud.gob.bo/',
    title: 'Ministerio de Salud y Deportes',
    server: 'Apache',
    ip: '200.105.174.51',
    asn: 'AS262155',
    isp: 'AGETIC Bolivia',
    org: 'AGETIC Bolivia',
    country: 'Bolivia',
    is_hosted_in_bolivia: true,
    traceroute_hops: [
      { hop: 1, host: 'cpe-lpz.entel.bo', ip: '190.129.10.1', asn: 'ENTEL', location: 'La Paz, Bolivia', rtt_ms: 7, is_bolivia: true },
      { hop: 2, host: 'ixp-lpz.pit.bo', ip: '200.105.128.4', asn: 'PIT Bolivia', location: 'Punto de intercambio (La Paz)', rtt_ms: 18, is_bolivia: true },
      { hop: 3, host: 'www.minsalud.gob.bo', ip: '200.105.174.51', asn: 'AGETIC', location: 'La Paz (servidor saturado)', rtt_ms: 41, is_bolivia: true },
    ],
    tls_cert_valid: true,
    tls_version: 'TLS 1.2',
    tls_cipher: 'AES-128',
    tls_days_to_expiry: 19,
    ssl_expiry: '2027-01-03',
    ssl_issuer: 'DigiCert',
    technologies: ['Apache', 'Drupal', 'PHP'],
    external_domains: ['gob.bo', 'agetic.gob.bo'],
    subdomains: [
      { host: 'sus.minsalud.gob.bo', role: 'Sistema Único de Salud', status: 'up', country: 'Bolivia', technologies: ['Nginx', 'Angular', 'Java'], connects_to: ['minsalud.gob.bo', 'gob.bo'] },
      { host: 'snis.minsalud.gob.bo', role: 'Estadísticas de salud', status: 'down', country: 'Bolivia', technologies: ['Apache', 'PHP'], connects_to: ['minsalud.gob.bo', 'ine.gob.bo'] },
    ],
    uptime_history: make30Days([14, 9, 2], [1, 0]),
    outage_history: [
      { started_at: '2026-12-14T20:00:00Z', ended_at: null, duration_minutes: null, http_status: 503, reason: 'Servidor sobrecargado o en mantenimiento' },
      { started_at: '2026-12-06T11:00:00Z', ended_at: '2026-12-06T14:30:00Z', duration_minutes: 210, http_status: 503, reason: 'Servidor sobrecargado o en mantenimiento' },
      { started_at: '2026-12-01T09:10:00Z', ended_at: '2026-12-01T10:25:00Z', duration_minutes: 75, http_status: 500, reason: 'Error interno del servidor' },
    ],
    dns_has_spf: true,
    dns_has_dmarc: false,
    dns_has_caa: false,
    dns_has_dnssec: false,
    wb_total_snapshots: 518,
    wb_latest_archive_url: 'https://web.archive.org/web/20261210/https://www.minsalud.gob.bo/',
    consecutive_failures: 4,
    down_since: '2026-12-14T20:00:00Z',
    last_up_at: '2026-12-14T14:00:00Z',
    last_checked_at: '2026-12-15T19:55:00Z',
    last_changed_at: null,
    change_count: 0,
    last_archived_at: '2026-12-10T12:00:00Z',
    last_archive_reasons: [],
  },
  {
    domain: 'uatf.edu.bo',
    sector: 'Educación',
    status: 'down',
    http_status: 0,
    ping_ms: -1,
    final_url: 'https://uatf.edu.bo/',
    title: 'Universidad Autónoma Tomás Frías',
    server: 'Apache',
    ip: '181.188.154.12',
    asn: 'AS27882',
    isp: 'AXS Bolivia',
    org: 'AXS Bolivia',
    country: 'Bolivia',
    is_hosted_in_bolivia: true,
    traceroute_hops: [
      { hop: 1, host: 'cpe-lpz.entel.bo', ip: '190.129.10.1', asn: 'ENTEL', location: 'La Paz, Bolivia', rtt_ms: 6, is_bolivia: true },
      { hop: 2, host: 'border-pts.axs.bo', ip: '181.188.128.9', asn: 'AXS', location: 'Potosí, Bolivia', rtt_ms: 48, is_bolivia: true },
      { hop: 3, host: 'Sin respuesta', ip: '181.188.154.12', asn: 'AXS', location: 'Destino apagado o bloqueado', rtt_ms: 0, is_bolivia: true },
    ],
    tls_cert_valid: false,
    tls_version: '',
    tls_cipher: '',
    tls_days_to_expiry: null,
    ssl_expiry: '',
    ssl_issuer: '',
    technologies: ['Apache', 'PHP'],
    external_domains: ['umsa.bo'],
    subdomains: [
      { host: 'admision.uatf.edu.bo', role: 'Inscripciones', status: 'down', country: 'Bolivia', technologies: ['Apache', 'PHP'], connects_to: ['uatf.edu.bo'] },
      { host: 'moodle.uatf.edu.bo', role: 'Aula virtual', status: 'up', country: 'Bolivia', technologies: ['Nginx', 'Moodle', 'PHP'], connects_to: ['uatf.edu.bo'] },
    ],
    uptime_history: make30Days([22, 16, 10], [2, 1, 0]),
    outage_history: [
      { started_at: '2026-12-13T18:00:00Z', ended_at: null, duration_minutes: null, http_status: 0, reason: 'Sin respuesta de red' },
      { started_at: '2026-12-05T13:00:00Z', ended_at: '2026-12-05T17:45:00Z', duration_minutes: 285, http_status: 0, reason: 'Corte de enlace en campus' },
    ],
    dns_has_spf: false,
    dns_has_dmarc: false,
    dns_has_caa: false,
    dns_has_dnssec: false,
    wb_total_snapshots: 127,
    wb_latest_archive_url: 'https://web.archive.org/web/20261128/https://uatf.edu.bo/',
    consecutive_failures: 7,
    down_since: '2026-12-13T18:00:00Z',
    last_up_at: '2026-12-13T12:00:00Z',
    last_checked_at: '2026-12-15T19:55:00Z',
    last_changed_at: null,
    change_count: 0,
    last_archived_at: null,
    last_archive_reasons: [],
  },
  {
    domain: 'abi.bo',
    sector: 'Medios',
    status: 'down',
    http_status: 502,
    ping_ms: 146,
    final_url: 'https://abi.bo/',
    title: 'Agencia Boliviana de Información',
    server: 'nginx',
    ip: '104.21.48.92',
    asn: 'AS13335',
    isp: 'Cloudflare',
    org: 'Cloudflare',
    country: 'Estados Unidos',
    is_hosted_in_bolivia: false,
    traceroute_hops: [
      { hop: 1, host: 'cpe-lpz.entel.bo', ip: '190.129.10.1', asn: 'ENTEL', location: 'La Paz, Bolivia', rtt_ms: 6, is_bolivia: true },
      { hop: 2, host: 'intl-gw.entel.bo', ip: '190.129.0.14', asn: 'ENTEL', location: 'Salida internacional', rtt_ms: 26, is_bolivia: true },
      { hop: 3, host: 'mia-edge.cloudflare.com', ip: '172.68.12.1', asn: 'Cloudflare', location: 'Miami, Estados Unidos', rtt_ms: 138, is_bolivia: false },
      { hop: 4, host: 'abi.bo', ip: '104.21.48.92', asn: 'Cloudflare', location: 'Origen sin respuesta', rtt_ms: 146, is_bolivia: false },
    ],
    tls_cert_valid: false,
    tls_version: 'TLS 1.2',
    tls_cipher: 'AES-128',
    tls_days_to_expiry: -3,
    ssl_expiry: '2026-12-12',
    ssl_issuer: 'Google Trust Services',
    technologies: ['Cloudflare', 'Nginx', 'WordPress', 'PHP'],
    external_domains: ['gob.bo', 'eldeber.com.bo', 'fonts.googleapis.com'],
    subdomains: [
      { host: 'fotos.abi.bo', role: 'Archivo fotográfico', status: 'down', country: 'Estados Unidos', technologies: ['Cloudflare', 'Nginx', 'WordPress'], connects_to: ['abi.bo'] },
    ],
    uptime_history: make30Days([12], [0]),
    outage_history: [
      { started_at: '2026-12-15T08:00:00Z', ended_at: null, duration_minutes: null, http_status: 502, reason: 'Fallo de enlace con el servidor de origen' },
      { started_at: '2026-12-03T19:00:00Z', ended_at: '2026-12-03T20:10:00Z', duration_minutes: 70, http_status: 502, reason: 'Fallo de enlace con el servidor de origen' },
    ],
    dns_has_spf: true,
    dns_has_dmarc: false,
    dns_has_caa: false,
    dns_has_dnssec: false,
    wb_total_snapshots: 980,
    wb_latest_archive_url: 'https://web.archive.org/web/20261213/https://abi.bo/',
    consecutive_failures: 2,
    down_since: '2026-12-15T08:00:00Z',
    last_up_at: '2026-12-15T02:00:00Z',
    last_checked_at: '2026-12-15T19:55:00Z',
    last_changed_at: '2026-12-13T08:00:00Z',
    change_count: 1,
    last_archived_at: '2026-12-13T08:05:00Z',
    last_archive_reasons: ['Cambio de contenido'],
  },
  {
    domain: 'ine.gob.bo',
    sector: 'Estado',
    status: 'up',
    http_status: 200,
    ping_ms: 129,
    final_url: 'https://www.ine.gob.bo/',
    title: 'Instituto Nacional de Estadística',
    server: 'cloudflare',
    ip: '104.26.10.17',
    asn: 'AS13335',
    isp: 'Cloudflare',
    org: 'Cloudflare',
    country: 'Estados Unidos',
    is_hosted_in_bolivia: false,
    traceroute_hops: [
      { hop: 1, host: 'cpe-lpz.entel.bo', ip: '190.129.10.1', asn: 'ENTEL', location: 'La Paz, Bolivia', rtt_ms: 6, is_bolivia: true },
      { hop: 2, host: 'gru-ix.net', ip: '187.16.216.24', asn: 'IX.br', location: 'São Paulo, Brasil', rtt_ms: 94, is_bolivia: false },
      { hop: 3, host: 'www.ine.gob.bo', ip: '104.26.10.17', asn: 'Cloudflare', location: 'Red de distribución Cloudflare', rtt_ms: 129, is_bolivia: false },
    ],
    tls_cert_valid: true,
    tls_version: 'TLS 1.3',
    tls_cipher: 'AES-256',
    tls_days_to_expiry: 72,
    ssl_expiry: '2027-02-25',
    ssl_issuer: 'Google Trust Services',
    technologies: ['Cloudflare', 'Nginx', 'WordPress'],
    external_domains: ['gob.bo', 'bcb.gob.bo', 'fonts.googleapis.com'],
    subdomains: [
      { host: 'censo.ine.gob.bo', role: 'Portal del Censo', status: 'up', country: 'Estados Unidos', technologies: ['Cloudflare', 'React', 'Node.js'], connects_to: ['ine.gob.bo', 'gob.bo'] },
      { host: 'anda.ine.gob.bo', role: 'Catálogo de encuestas', status: 'up', country: 'Bolivia', technologies: ['Apache', 'PHP'], connects_to: ['ine.gob.bo'] },
    ],
    uptime_history: make30Days([], []),
    outage_history: [],
    dns_has_spf: true,
    dns_has_dmarc: true,
    dns_has_caa: true,
    dns_has_dnssec: false,
    wb_total_snapshots: 715,
    wb_latest_archive_url: 'https://web.archive.org/web/20261212/https://www.ine.gob.bo/',
    consecutive_failures: 0,
    down_since: null,
    last_up_at: '2026-12-15T19:55:00Z',
    last_checked_at: '2026-12-15T19:55:00Z',
    last_changed_at: '2026-12-12T14:00:00Z',
    change_count: 2,
    last_archived_at: '2026-12-12T14:04:00Z',
    last_archive_reasons: ['Cambio de contenido'],
  },
  {
    domain: 'bcb.gob.bo',
    sector: 'Estado',
    status: 'up',
    http_status: 200,
    ping_ms: 29,
    final_url: 'https://www.bcb.gob.bo/',
    title: 'Banco Central de Bolivia',
    server: 'Apache',
    ip: '200.87.17.10',
    asn: 'AS6568',
    isp: 'ENTEL Bolivia',
    org: 'ENTEL Bolivia',
    country: 'Bolivia',
    is_hosted_in_bolivia: true,
    traceroute_hops: [
      { hop: 1, host: 'cpe-lpz.entel.bo', ip: '190.129.10.1', asn: 'ENTEL', location: 'La Paz, Bolivia', rtt_ms: 5, is_bolivia: true },
      { hop: 2, host: 'core-lpz.entel.bo', ip: '190.129.2.11', asn: 'ENTEL', location: 'La Paz, Bolivia', rtt_ms: 16, is_bolivia: true },
      { hop: 3, host: 'www.bcb.gob.bo', ip: '200.87.17.10', asn: 'ENTEL', location: 'La Paz, Bolivia', rtt_ms: 29, is_bolivia: true },
    ],
    tls_cert_valid: true,
    tls_version: 'TLS 1.3',
    tls_cipher: 'AES-256',
    tls_days_to_expiry: 180,
    ssl_expiry: '2027-06-13',
    ssl_issuer: 'DigiCert',
    technologies: ['Apache', 'Drupal', 'Bootstrap'],
    external_domains: ['gob.bo', 'ine.gob.bo', 'impuestos.gob.bo'],
    subdomains: [
      { host: 'bonos.bcb.gob.bo', role: 'Consulta de bonos', status: 'up', country: 'Bolivia', technologies: ['Apache', 'Java'], connects_to: ['bcb.gob.bo'] },
    ],
    uptime_history: make30Days([], []),
    outage_history: [],
    dns_has_spf: true,
    dns_has_dmarc: true,
    dns_has_caa: true,
    dns_has_dnssec: true,
    wb_total_snapshots: 1120,
    wb_latest_archive_url: 'https://web.archive.org/web/20261215/https://www.bcb.gob.bo/',
    consecutive_failures: 0,
    down_since: null,
    last_up_at: '2026-12-15T19:55:00Z',
    last_checked_at: '2026-12-15T19:55:00Z',
    last_changed_at: null,
    change_count: 0,
    last_archived_at: '2026-12-08T10:00:00Z',
    last_archive_reasons: [],
  },
  {
    domain: 'aduana.gob.bo',
    sector: 'Estado',
    status: 'up',
    http_status: 200,
    ping_ms: 35,
    final_url: 'https://www.aduana.gob.bo/',
    title: 'Aduana Nacional de Bolivia',
    server: 'nginx',
    ip: '190.129.92.20',
    asn: 'AS6568',
    isp: 'ENTEL Bolivia',
    org: 'ENTEL Bolivia',
    country: 'Bolivia',
    is_hosted_in_bolivia: true,
    traceroute_hops: [
      { hop: 1, host: 'cpe-lpz.entel.bo', ip: '190.129.10.1', asn: 'ENTEL', location: 'La Paz, Bolivia', rtt_ms: 6, is_bolivia: true },
      { hop: 2, host: 'www.aduana.gob.bo', ip: '190.129.92.20', asn: 'ENTEL', location: 'La Paz, Bolivia', rtt_ms: 35, is_bolivia: true },
    ],
    tls_cert_valid: true,
    tls_version: 'TLS 1.3',
    tls_cipher: 'AES-256',
    tls_days_to_expiry: 95,
    ssl_expiry: '2027-03-20',
    ssl_issuer: 'Sectigo',
    technologies: ['Nginx', 'Bootstrap'],
    external_domains: ['gob.bo', 'impuestos.gob.bo'],
    subdomains: [
      { host: 'suma.aduana.gob.bo', role: 'Sistema Único de Modernización', status: 'up', country: 'Bolivia', technologies: ['Nginx', 'Angular', 'Java'], connects_to: ['aduana.gob.bo', 'impuestos.gob.bo'] },
      { host: 'subastas.aduana.gob.bo', role: 'Subastas electrónicas', status: 'up', country: 'Bolivia', technologies: ['Nginx', 'PHP'], connects_to: ['aduana.gob.bo'] },
    ],
    uptime_history: make30Days([15], []),
    outage_history: [
      { started_at: '2026-11-30T03:00:00Z', ended_at: '2026-11-30T04:20:00Z', duration_minutes: 80, http_status: 503, reason: 'Ventana de mantenimiento nocturno' },
    ],
    dns_has_spf: true,
    dns_has_dmarc: true,
    dns_has_caa: false,
    dns_has_dnssec: false,
    wb_total_snapshots: 540,
    wb_latest_archive_url: 'https://web.archive.org/web/20261211/https://www.aduana.gob.bo/',
    consecutive_failures: 0,
    down_since: null,
    last_up_at: '2026-12-15T19:55:00Z',
    last_checked_at: '2026-12-15T19:55:00Z',
    last_changed_at: null,
    change_count: 0,
    last_archived_at: '2026-12-11T08:00:00Z',
    last_archive_reasons: [],
  },
  {
    domain: 'impuestos.gob.bo',
    sector: 'Estado',
    status: 'up',
    http_status: 200,
    ping_ms: 31,
    final_url: 'https://www.impuestos.gob.bo/',
    title: 'Servicio de Impuestos Nacionales',
    server: 'nginx',
    ip: '190.129.85.44',
    asn: 'AS6568',
    isp: 'ENTEL Bolivia',
    org: 'ENTEL Bolivia',
    country: 'Bolivia',
    is_hosted_in_bolivia: true,
    traceroute_hops: [
      { hop: 1, host: 'cpe-lpz.entel.bo', ip: '190.129.10.1', asn: 'ENTEL', location: 'La Paz, Bolivia', rtt_ms: 6, is_bolivia: true },
      { hop: 2, host: 'www.impuestos.gob.bo', ip: '190.129.85.44', asn: 'ENTEL', location: 'La Paz, Bolivia', rtt_ms: 31, is_bolivia: true },
    ],
    tls_cert_valid: true,
    tls_version: 'TLS 1.3',
    tls_cipher: 'AES-256',
    tls_days_to_expiry: 112,
    ssl_expiry: '2027-04-06',
    ssl_issuer: 'DigiCert',
    technologies: ['Nginx', 'React'],
    external_domains: ['gob.bo', 'aduana.gob.bo', 'bcb.gob.bo'],
    subdomains: [
      { host: 'siat.impuestos.gob.bo', role: 'Facturación en línea', status: 'up', country: 'Bolivia', technologies: ['Nginx', 'Angular', 'Java'], connects_to: ['impuestos.gob.bo', 'gob.bo'] },
      { host: 'oficinavirtual.impuestos.gob.bo', role: 'Oficina virtual', status: 'up', country: 'Bolivia', technologies: ['Nginx', 'Java'], connects_to: ['impuestos.gob.bo'] },
    ],
    uptime_history: make30Days([4], []),
    outage_history: [
      { started_at: '2026-12-11T16:10:00Z', ended_at: '2026-12-11T16:55:00Z', duration_minutes: 45, http_status: 503, reason: 'Congestión en vencimiento tributario' },
    ],
    dns_has_spf: true,
    dns_has_dmarc: true,
    dns_has_caa: true,
    dns_has_dnssec: false,
    wb_total_snapshots: 602,
    wb_latest_archive_url: 'https://web.archive.org/web/20261209/https://www.impuestos.gob.bo/',
    consecutive_failures: 0,
    down_since: null,
    last_up_at: '2026-12-15T19:55:00Z',
    last_checked_at: '2026-12-15T19:55:00Z',
    last_changed_at: null,
    change_count: 0,
    last_archived_at: '2026-12-09T14:00:00Z',
    last_archive_reasons: [],
  },
  {
    domain: 'lapaz.bo',
    sector: 'Estado',
    status: 'up',
    http_status: 200,
    ping_ms: 141,
    final_url: 'https://lapaz.bo/',
    title: 'Gobierno Municipal de La Paz',
    server: 'cloudflare',
    ip: '172.67.152.34',
    asn: 'AS13335',
    isp: 'Cloudflare',
    org: 'Cloudflare',
    country: 'Estados Unidos',
    is_hosted_in_bolivia: false,
    traceroute_hops: [
      { hop: 1, host: 'cpe-lpz.entel.bo', ip: '190.129.10.1', asn: 'ENTEL', location: 'La Paz, Bolivia', rtt_ms: 6, is_bolivia: true },
      { hop: 2, host: 'intl-gw.entel.bo', ip: '190.129.0.14', asn: 'ENTEL', location: 'Salida internacional', rtt_ms: 29, is_bolivia: true },
      { hop: 3, host: 'mia-b1.telxius.net', ip: '213.140.37.9', asn: 'Telxius', location: 'Miami, Estados Unidos', rtt_ms: 128, is_bolivia: false },
      { hop: 4, host: 'lapaz.bo', ip: '172.67.152.34', asn: 'Cloudflare', location: 'Miami (Cloudflare)', rtt_ms: 141, is_bolivia: false },
    ],
    tls_cert_valid: true,
    tls_version: 'TLS 1.3',
    tls_cipher: 'AES-256',
    tls_days_to_expiry: 41,
    ssl_expiry: '2027-01-25',
    ssl_issuer: "Let's Encrypt",
    technologies: ['Cloudflare', 'WordPress', 'PHP'],
    external_domains: ['gob.bo', 'umsa.bo', 'fonts.googleapis.com'],
    subdomains: [
      { host: 'igob247.lapaz.bo', role: 'Trámites municipales 24/7', status: 'up', country: 'Estados Unidos', technologies: ['Cloudflare', 'Angular', 'Node.js'], connects_to: ['lapaz.bo', 'gob.bo'] },
      { host: 'sitservicios.lapaz.bo', role: 'Mapas y catastro', status: 'up', country: 'Bolivia', technologies: ['Apache', 'GeoServer', 'Java'], connects_to: ['lapaz.bo'] },
    ],
    uptime_history: make30Days([], []),
    outage_history: [],
    dns_has_spf: true,
    dns_has_dmarc: false,
    dns_has_caa: false,
    dns_has_dnssec: false,
    wb_total_snapshots: 465,
    wb_latest_archive_url: 'https://web.archive.org/web/20261215/https://lapaz.bo/',
    consecutive_failures: 0,
    down_since: null,
    last_up_at: '2026-12-15T19:55:00Z',
    last_checked_at: '2026-12-15T19:55:00Z',
    last_changed_at: '2026-12-15T08:00:00Z',
    change_count: 1,
    last_archived_at: '2026-12-15T08:04:00Z',
    last_archive_reasons: ['Cambio de contenido'],
  },
  {
    domain: 'umss.edu.bo',
    sector: 'Educación',
    status: 'up',
    http_status: 200,
    ping_ms: 39,
    final_url: 'https://www.umss.edu.bo/',
    title: 'Universidad Mayor de San Simón',
    server: 'Apache',
    ip: '167.157.26.15',
    asn: 'AS27882',
    isp: 'AXS Bolivia',
    org: 'AXS Bolivia',
    country: 'Bolivia',
    is_hosted_in_bolivia: true,
    traceroute_hops: [
      { hop: 1, host: 'cpe-lpz.entel.bo', ip: '190.129.10.1', asn: 'ENTEL', location: 'La Paz, Bolivia', rtt_ms: 6, is_bolivia: true },
      { hop: 2, host: 'ixp-lpz.pit.bo', ip: '200.105.128.4', asn: 'PIT Bolivia', location: 'Punto de intercambio (La Paz)', rtt_ms: 15, is_bolivia: true },
      { hop: 3, host: 'cbb-gw.axs.bo', ip: '181.188.130.4', asn: 'AXS', location: 'Cochabamba, Bolivia', rtt_ms: 32, is_bolivia: true },
      { hop: 4, host: 'www.umss.edu.bo', ip: '167.157.26.15', asn: 'AXS', location: 'Campus UMSS (Cochabamba)', rtt_ms: 39, is_bolivia: true },
    ],
    tls_cert_valid: true,
    tls_version: 'TLS 1.3',
    tls_cipher: 'AES-256',
    tls_days_to_expiry: 59,
    ssl_expiry: '2027-02-12',
    ssl_issuer: "Let's Encrypt",
    technologies: ['Apache', 'WordPress', 'PHP'],
    external_domains: ['umsa.bo', 'uagrm.edu.bo', 'cdn.jsdelivr.net'],
    subdomains: [
      { host: 'websis.umss.edu.bo', role: 'Inscripciones WebSISS', status: 'up', country: 'Bolivia', technologies: ['Apache', 'PHP'], connects_to: ['umss.edu.bo'] },
      { host: 'campus.umss.edu.bo', role: 'Aulas virtuales', status: 'up', country: 'Bolivia', technologies: ['Nginx', 'Moodle', 'PHP'], connects_to: ['umss.edu.bo', 'websis.umss.edu.bo'] },
    ],
    uptime_history: make30Days([8], []),
    outage_history: [
      { started_at: '2026-12-07T14:00:00Z', ended_at: '2026-12-07T15:15:00Z', duration_minutes: 75, http_status: 503, reason: 'Saturación temporal en WebSISS' },
    ],
    dns_has_spf: true,
    dns_has_dmarc: false,
    dns_has_caa: false,
    dns_has_dnssec: false,
    wb_total_snapshots: 488,
    wb_latest_archive_url: 'https://web.archive.org/web/20261210/https://www.umss.edu.bo/',
    consecutive_failures: 0,
    down_since: null,
    last_up_at: '2026-12-15T19:55:00Z',
    last_checked_at: '2026-12-15T19:55:00Z',
    last_changed_at: null,
    change_count: 0,
    last_archived_at: null,
    last_archive_reasons: [],
  },
  {
    domain: 'uagrm.edu.bo',
    sector: 'Educación',
    status: 'up',
    http_status: 200,
    ping_ms: 46,
    final_url: 'https://www.uagrm.edu.bo/',
    title: 'Universidad Autónoma Gabriel René Moreno',
    server: 'nginx',
    ip: '190.181.24.30',
    asn: 'AS27839',
    isp: 'COTAS',
    org: 'COTAS Santa Cruz',
    country: 'Bolivia',
    is_hosted_in_bolivia: true,
    traceroute_hops: [
      { hop: 1, host: 'cpe-lpz.entel.bo', ip: '190.129.10.1', asn: 'ENTEL', location: 'La Paz, Bolivia', rtt_ms: 6, is_bolivia: true },
      { hop: 2, host: 'scz-core.cotas.bo', ip: '190.181.0.5', asn: 'COTAS', location: 'Santa Cruz, Bolivia', rtt_ms: 38, is_bolivia: true },
      { hop: 3, host: 'www.uagrm.edu.bo', ip: '190.181.24.30', asn: 'COTAS', location: 'Santa Cruz, Bolivia', rtt_ms: 46, is_bolivia: true },
    ],
    tls_cert_valid: true,
    tls_version: 'TLS 1.2',
    tls_cipher: 'AES-256',
    tls_days_to_expiry: 27,
    ssl_expiry: '2027-01-11',
    ssl_issuer: "Let's Encrypt",
    technologies: ['Nginx', 'Bootstrap'],
    external_domains: ['umsa.bo', 'umss.edu.bo', 'fonts.googleapis.com'],
    subdomains: [
      { host: 'perfil.uagrm.edu.bo', role: 'Perfil estudiantil', status: 'up', country: 'Bolivia', technologies: ['Nginx', 'ASP.NET'], connects_to: ['uagrm.edu.bo'] },
    ],
    uptime_history: make30Days([], []),
    outage_history: [],
    dns_has_spf: true,
    dns_has_dmarc: false,
    dns_has_caa: false,
    dns_has_dnssec: false,
    wb_total_snapshots: 312,
    wb_latest_archive_url: 'https://web.archive.org/web/20261201/https://www.uagrm.edu.bo/',
    consecutive_failures: 0,
    down_since: null,
    last_up_at: '2026-12-15T19:55:00Z',
    last_checked_at: '2026-12-15T19:55:00Z',
    last_changed_at: null,
    change_count: 0,
    last_archived_at: null,
    last_archive_reasons: [],
  },
  {
    domain: 'ucb.edu.bo',
    sector: 'Educación',
    status: 'up',
    http_status: 200,
    ping_ms: 118,
    final_url: 'https://www.ucb.edu.bo/',
    title: 'Universidad Católica Boliviana',
    server: 'cloudflare',
    ip: '104.21.74.112',
    asn: 'AS13335',
    isp: 'Cloudflare',
    org: 'Cloudflare',
    country: 'Estados Unidos',
    is_hosted_in_bolivia: false,
    traceroute_hops: [
      { hop: 1, host: 'cpe-lpz.entel.bo', ip: '190.129.10.1', asn: 'ENTEL', location: 'La Paz, Bolivia', rtt_ms: 6, is_bolivia: true },
      { hop: 2, host: 'gru-ix.net', ip: '187.16.216.24', asn: 'IX.br', location: 'São Paulo, Brasil', rtt_ms: 88, is_bolivia: false },
      { hop: 3, host: 'www.ucb.edu.bo', ip: '104.21.74.112', asn: 'Cloudflare', location: 'Red Cloudflare', rtt_ms: 118, is_bolivia: false },
    ],
    tls_cert_valid: true,
    tls_version: 'TLS 1.3',
    tls_cipher: 'AES-256',
    tls_days_to_expiry: 83,
    ssl_expiry: '2027-03-08',
    ssl_issuer: 'Google Trust Services',
    technologies: ['Cloudflare', 'WordPress'],
    external_domains: ['umsa.bo', 'fonts.googleapis.com', 'cdn.jsdelivr.net'],
    subdomains: [
      { host: 'lpz.ucb.edu.bo', role: 'Sede La Paz', status: 'up', country: 'Estados Unidos', technologies: ['Cloudflare', 'WordPress'], connects_to: ['ucb.edu.bo'] },
      { host: 'cba.ucb.edu.bo', role: 'Sede Cochabamba', status: 'up', country: 'Estados Unidos', technologies: ['Cloudflare', 'WordPress'], connects_to: ['ucb.edu.bo'] },
      { host: 'scz.ucb.edu.bo', role: 'Sede Santa Cruz', status: 'up', country: 'Estados Unidos', technologies: ['Cloudflare', 'WordPress'], connects_to: ['ucb.edu.bo'] },
    ],
    uptime_history: make30Days([], []),
    outage_history: [],
    dns_has_spf: true,
    dns_has_dmarc: true,
    dns_has_caa: false,
    dns_has_dnssec: false,
    wb_total_snapshots: 390,
    wb_latest_archive_url: 'https://web.archive.org/web/20261212/https://www.ucb.edu.bo/',
    consecutive_failures: 0,
    down_since: null,
    last_up_at: '2026-12-15T19:55:00Z',
    last_checked_at: '2026-12-15T19:55:00Z',
    last_changed_at: null,
    change_count: 0,
    last_archived_at: null,
    last_archive_reasons: [],
  },
  {
    domain: 'usfx.bo',
    sector: 'Educación',
    status: 'up',
    http_status: 200,
    ping_ms: 52,
    final_url: 'https://usfx.bo/',
    title: 'Universidad San Francisco Xavier',
    server: 'Apache',
    ip: '190.129.114.8',
    asn: 'AS6568',
    isp: 'ENTEL Bolivia',
    org: 'ENTEL Bolivia',
    country: 'Bolivia',
    is_hosted_in_bolivia: true,
    traceroute_hops: [
      { hop: 1, host: 'cpe-lpz.entel.bo', ip: '190.129.10.1', asn: 'ENTEL', location: 'La Paz, Bolivia', rtt_ms: 6, is_bolivia: true },
      { hop: 2, host: 'sre-edge.entel.bo', ip: '190.129.112.1', asn: 'ENTEL', location: 'Sucre, Bolivia', rtt_ms: 43, is_bolivia: true },
      { hop: 3, host: 'usfx.bo', ip: '190.129.114.8', asn: 'ENTEL', location: 'Sucre, Bolivia', rtt_ms: 52, is_bolivia: true },
    ],
    tls_cert_valid: false,
    tls_version: 'TLS 1.2',
    tls_cipher: 'AES-128',
    tls_days_to_expiry: -12,
    ssl_expiry: '2026-12-03',
    ssl_issuer: "Let's Encrypt",
    technologies: ['Apache'],
    external_domains: ['umsa.bo'],
    subdomains: [
      { host: 'ecampus.usfx.bo', role: 'Campus virtual', status: 'up', country: 'Bolivia', technologies: ['Apache', 'Moodle', 'PHP'], connects_to: ['usfx.bo'] },
    ],
    uptime_history: make30Days([13], []),
    outage_history: [
      { started_at: '2026-12-02T22:00:00Z', ended_at: '2026-12-03T01:30:00Z', duration_minutes: 210, http_status: 0, reason: 'Certificado vencido y reinicio del servidor' },
    ],
    dns_has_spf: false,
    dns_has_dmarc: false,
    dns_has_caa: false,
    dns_has_dnssec: false,
    wb_total_snapshots: 0,
    wb_latest_archive_url: '',
    consecutive_failures: 0,
    down_since: null,
    last_up_at: '2026-12-15T19:55:00Z',
    last_checked_at: '2026-12-15T19:55:00Z',
    last_changed_at: null,
    change_count: 0,
    last_archived_at: null,
    last_archive_reasons: ['Sin copia previa'],
  },
  {
    domain: 'eldeber.com.bo',
    sector: 'Medios',
    status: 'up',
    http_status: 200,
    ping_ms: 92,
    final_url: 'https://eldeber.com.bo/',
    title: 'EL DEBER',
    server: 'cloudflare',
    ip: '104.18.26.201',
    asn: 'AS13335',
    isp: 'Cloudflare',
    org: 'Cloudflare',
    country: 'Estados Unidos',
    is_hosted_in_bolivia: false,
    traceroute_hops: [
      { hop: 1, host: 'cpe-lpz.entel.bo', ip: '190.129.10.1', asn: 'ENTEL', location: 'La Paz, Bolivia', rtt_ms: 6, is_bolivia: true },
      { hop: 2, host: 'gru-ix.net', ip: '187.16.216.24', asn: 'IX.br', location: 'São Paulo, Brasil', rtt_ms: 78, is_bolivia: false },
      { hop: 3, host: 'eldeber.com.bo', ip: '104.18.26.201', asn: 'Cloudflare', location: 'Red Cloudflare', rtt_ms: 92, is_bolivia: false },
    ],
    tls_cert_valid: true,
    tls_version: 'TLS 1.3',
    tls_cipher: 'AES-256',
    tls_days_to_expiry: 77,
    ssl_expiry: '2027-03-02',
    ssl_issuer: 'Google Trust Services',
    technologies: ['Cloudflare', 'Nginx', 'React'],
    external_domains: ['gob.bo', 'opinion.com.bo', 'fonts.googleapis.com', 'googletagmanager.com'],
    subdomains: [
      { host: 'radio.eldeber.com.bo', role: 'Radio en vivo', status: 'up', country: 'Estados Unidos', technologies: ['Cloudflare', 'React'], connects_to: ['eldeber.com.bo'] },
      { host: 'clasificados.eldeber.com.bo', role: 'Clasificados', status: 'up', country: 'Estados Unidos', technologies: ['Cloudflare', 'Nginx', 'React'], connects_to: ['eldeber.com.bo'] },
    ],
    uptime_history: make30Days([], []),
    outage_history: [],
    dns_has_spf: true,
    dns_has_dmarc: true,
    dns_has_caa: true,
    dns_has_dnssec: false,
    wb_total_snapshots: 2410,
    wb_latest_archive_url: 'https://web.archive.org/web/20261215/https://eldeber.com.bo/',
    consecutive_failures: 0,
    down_since: null,
    last_up_at: '2026-12-15T19:55:00Z',
    last_checked_at: '2026-12-15T19:55:00Z',
    last_changed_at: '2026-12-15T18:00:00Z',
    change_count: 4,
    last_archived_at: '2026-12-15T18:03:00Z',
    last_archive_reasons: ['Cambio de contenido'],
  },
  {
    domain: 'opinion.com.bo',
    sector: 'Medios',
    status: 'up',
    http_status: 200,
    ping_ms: 154,
    final_url: 'https://www.opinion.com.bo/',
    title: 'Opinión Bolivia',
    server: 'nginx',
    ip: '52.201.44.81',
    asn: 'AS14618',
    isp: 'Amazon AWS',
    org: 'Amazon AWS',
    country: 'Estados Unidos',
    is_hosted_in_bolivia: false,
    traceroute_hops: [
      { hop: 1, host: 'cpe-lpz.entel.bo', ip: '190.129.10.1', asn: 'ENTEL', location: 'La Paz, Bolivia', rtt_ms: 6, is_bolivia: true },
      { hop: 2, host: 'intl-gw.entel.bo', ip: '190.129.0.14', asn: 'ENTEL', location: 'Salida internacional', rtt_ms: 28, is_bolivia: true },
      { hop: 3, host: 'mia-aws-gw.net', ip: '52.93.41.4', asn: 'AWS', location: 'Miami, Estados Unidos', rtt_ms: 132, is_bolivia: false },
      { hop: 4, host: 'www.opinion.com.bo', ip: '52.201.44.81', asn: 'AWS', location: 'Virginia, Estados Unidos', rtt_ms: 154, is_bolivia: false },
    ],
    tls_cert_valid: true,
    tls_version: 'TLS 1.3',
    tls_cipher: 'AES-256',
    tls_days_to_expiry: 63,
    ssl_expiry: '2027-02-16',
    ssl_issuer: 'Amazon Trust Services',
    technologies: ['Nginx', 'Bootstrap'],
    external_domains: ['eldeber.com.bo', 'umss.edu.bo', 'googletagmanager.com'],
    subdomains: [
      { host: 'impresa.opinion.com.bo', role: 'Edición impresa', status: 'up', country: 'Estados Unidos', technologies: ['Nginx', 'Bootstrap'], connects_to: ['opinion.com.bo'] },
    ],
    uptime_history: make30Days([], []),
    outage_history: [],
    dns_has_spf: true,
    dns_has_dmarc: true,
    dns_has_caa: false,
    dns_has_dnssec: false,
    wb_total_snapshots: 1290,
    wb_latest_archive_url: 'https://web.archive.org/web/20261214/https://www.opinion.com.bo/',
    consecutive_failures: 0,
    down_since: null,
    last_up_at: '2026-12-15T19:55:00Z',
    last_checked_at: '2026-12-15T19:55:00Z',
    last_changed_at: null,
    change_count: 0,
    last_archived_at: null,
    last_archive_reasons: [],
  },
  {
    domain: 'erbol.com.bo',
    sector: 'Medios',
    status: 'up',
    http_status: 200,
    ping_ms: 162,
    final_url: 'https://erbol.com.bo/',
    title: 'ERBOL',
    server: 'Apache',
    ip: '164.92.78.20',
    asn: 'AS14061',
    isp: 'DigitalOcean',
    org: 'DigitalOcean',
    country: 'Estados Unidos',
    is_hosted_in_bolivia: false,
    traceroute_hops: [
      { hop: 1, host: 'cpe-lpz.entel.bo', ip: '190.129.10.1', asn: 'ENTEL', location: 'La Paz, Bolivia', rtt_ms: 6, is_bolivia: true },
      { hop: 2, host: 'mia-b1.telxius.net', ip: '213.140.37.9', asn: 'Telxius', location: 'Miami, Estados Unidos', rtt_ms: 131, is_bolivia: false },
      { hop: 3, host: 'erbol.com.bo', ip: '164.92.78.20', asn: 'DigitalOcean', location: 'Nueva York, Estados Unidos', rtt_ms: 162, is_bolivia: false },
    ],
    tls_cert_valid: false,
    tls_version: 'TLS 1.2',
    tls_cipher: 'AES-128',
    tls_days_to_expiry: -2,
    ssl_expiry: '2026-12-13',
    ssl_issuer: "Let's Encrypt",
    technologies: ['Apache', 'Drupal', 'PHP'],
    external_domains: ['gob.bo', 'abi.bo', 'fonts.googleapis.com'],
    subdomains: [
      { host: 'radio.erbol.com.bo', role: 'Señal en vivo', status: 'up', country: 'Estados Unidos', technologies: ['Apache', 'WordPress'], connects_to: ['erbol.com.bo'] },
    ],
    uptime_history: make30Days([3], []),
    outage_history: [
      { started_at: '2026-12-12T10:30:00Z', ended_at: '2026-12-12T11:15:00Z', duration_minutes: 45, http_status: 500, reason: 'Error interno del servidor' },
    ],
    dns_has_spf: true,
    dns_has_dmarc: false,
    dns_has_caa: false,
    dns_has_dnssec: false,
    wb_total_snapshots: 0,
    wb_latest_archive_url: '',
    consecutive_failures: 0,
    down_since: null,
    last_up_at: '2026-12-15T19:55:00Z',
    last_checked_at: '2026-12-15T19:55:00Z',
    last_changed_at: null,
    change_count: 0,
    last_archived_at: null,
    last_archive_reasons: ['Sin copia previa'],
  },
];

export function buildSampleObservatory(): ObservatoryPayload {
  const sites = SAMPLE_SITES;
  const total = sites.length;
  const up = sites.filter((s) => s.status === 'up').length;
  const downSites = sites.filter((s) => s.status === 'down');
  const validTls = sites.filter((s) => s.tls_cert_valid).length;
  const archived = sites.filter((s) => s.wb_total_snapshots > 0 || Boolean(s.last_archived_at)).length;
  const hostedBo = sites.filter((s) => s.is_hosted_in_bolivia).length;
  const changed = sites.filter((s) => Boolean(s.last_changed_at)).length;

  const techMap = new Map<string, number>();
  const sectorMap = new Map<string, number>();
  const countryMap = new Map<string, number>();
  const asnMap = new Map<string, { asn: string; org: string; country: string; is_bolivia: boolean; count: number }>();
  const linkEdgesSet = new Set<string>();
  const subEdgesSet = new Set<string>();
  const subNodeIds = new Set<string>();

  for (const s of sites) {
    for (const t of s.technologies) techMap.set(t, (techMap.get(t) ?? 0) + 1);
    sectorMap.set(s.sector, (sectorMap.get(s.sector) ?? 0) + 1);
    countryMap.set(s.country, (countryMap.get(s.country) ?? 0) + 1);
    const existingAsn = asnMap.get(s.asn);
    if (existingAsn) {
      existingAsn.count += 1;
    } else {
      asnMap.set(s.asn, { asn: s.asn, org: s.org, country: s.country, is_bolivia: s.is_hosted_in_bolivia, count: 1 });
    }
    for (const dst of s.external_domains) {
      if (dst !== s.domain) linkEdgesSet.add(`${s.domain}→${dst}`);
    }
    for (const sub of s.subdomains) {
      for (const t of sub.technologies ?? []) techMap.set(t, (techMap.get(t) ?? 0) + 1);
      subNodeIds.add(sub.host);
      subEdgesSet.add(`${s.domain}→${sub.host}`);
      for (const dst of sub.connects_to ?? []) {
        if (dst !== sub.host && dst !== s.domain) {
          linkEdgesSet.add(`${sub.host}→${dst}`);
        }
      }
    }
  }

  const edges: GraphEdge[] = [
    ...[...linkEdgesSet].sort().map((k) => {
      const [source, target] = k.split('→');
      return { source, target, internal_bo: target.endsWith('.bo'), relation: 'link' as const };
    }),
    ...[...subEdgesSet].sort().map((k) => {
      const [source, target] = k.split('→');
      return { source, target, internal_bo: true, relation: 'subdomain' as const };
    }),
  ];

  const inDeg = new Map<string, number>();
  const outDeg = new Map<string, number>();
  const nodeIds = new Set<string>([...sites.map((s) => s.domain), ...subNodeIds]);
  for (const e of edges) {
    nodeIds.add(e.source);
    nodeIds.add(e.target);
    outDeg.set(e.source, (outDeg.get(e.source) ?? 0) + 1);
    inDeg.set(e.target, (inDeg.get(e.target) ?? 0) + 1);
  }

  const byDom = new Map(sites.map((s) => [s.domain, s]));
  const nodes: GraphNode[] = [...nodeIds].sort().map((id) => {
    const si = byDom.get(id);
    const isSub = subNodeIds.has(id) && !si;
    return {
      id,
      is_monitored: Boolean(si),
      is_bo: id.endsWith('.bo'),
      is_subdomain: isSub,
      sector: si ? si.sector : isSub ? 'Subdominio' : id.endsWith('.bo') ? 'Bolivia (.bo)' : 'Externo',
      status: si ? si.status : isSub ? 'subdomain' : 'external',
      in_degree: inDeg.get(id) ?? 0,
      out_degree: outDeg.get(id) ?? 0,
    };
  });

  return {
    generated_at: '2026-12-15T20:00:00Z',
    tlp: 'TLP:CLEAR',
    is_sample: true,
    summary: {
      total_sites: total,
      up_sites: up,
      down_sites: downSites.length,
      uptime_pct: Math.round((up / total) * 1000) / 10,
      valid_tls_sites: validTls,
      valid_tls_pct: Math.round((validTls / total) * 1000) / 10,
      archived_sites: archived,
      archived_pct: Math.round((archived / total) * 1000) / 10,
      hosted_in_bolivia: hostedBo,
      hosted_in_bolivia_pct: Math.round((hostedBo / total) * 1000) / 10,
      sites_with_detected_changes: changed,
      graph_nodes: nodes.length,
      graph_edges: edges.length,
    },
    top_technologies: [...techMap.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([name, count]) => ({ name, count })),
    sectors: [...sectorMap.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([sector, count]) => ({ sector, count })),
    countries: [...countryMap.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([country, count]) => ({ country, count, is_bolivia: country.toLowerCase().includes('bolivia') })),
    asns: [...asnMap.values()].sort((a, b) => b.count - a.count || a.asn.localeCompare(b.asn)),
    monthly_discovery: [
      { month: '2026-09', new_domains: 42 },
      { month: '2026-10', new_domains: 68 },
      { month: '2026-11', new_domains: 95 },
      { month: '2026-12', new_domains: 124 },
    ],
    web_graph: { nodes, edges },
    down_sites: downSites,
    recent_changes: sites.filter((s) => s.last_changed_at || s.last_archive_reasons.length > 0),
    sites,
  };
}
