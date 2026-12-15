export interface HopInfo {
  hop: number;
  host: string;
  ip: string;
  asn?: string;
  location: string;
  rtt_ms: number;
  is_bolivia?: boolean;
}

export interface SiteRecord {
  domain: string;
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
  sector: string;
  status: string;
  in_degree: number;
  out_degree: number;
}

export interface GraphEdge {
  source: string;
  target: string;
  internal_bo: boolean;
}

export interface ObservatoryPayload {
  generated_at: string;
  tlp: string;
  is_sample?: boolean;
  summary: {
    total_sites: number;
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

const SAMPLE_SITES: SiteRecord[] = [
  {
    domain: 'gob.bo',
    sector: '.gob.bo (Estado)',
    status: 'up',
    http_status: 200,
    ping_ms: 28,
    final_url: 'https://www.gob.bo/',
    title: 'Portal del Estado Plurinacional de Bolivia',
    server: 'nginx',
    ip: '200.105.172.14',
    asn: 'AS262155',
    isp: 'ADSIB / AGETIC',
    org: 'AGETIC Bolivia',
    country: 'Bolivia',
    is_hosted_in_bolivia: true,
    traceroute_hops: [
      { hop: 1, host: 'cpe-lpz.entel.bo', ip: '190.129.10.1', asn: 'AS6568', location: 'La Paz, BO', rtt_ms: 6, is_bolivia: true },
      { hop: 2, host: 'ixp-lpz.pit.bo', ip: '200.105.128.4', asn: 'AS262155', location: 'PIT Bolivia (La Paz)', rtt_ms: 14, is_bolivia: true },
      { hop: 3, host: 'gw-dc.agetic.gob.bo', ip: '200.105.172.1', asn: 'AS262155', location: 'La Paz, BO', rtt_ms: 22, is_bolivia: true },
      { hop: 4, host: 'www.gob.bo', ip: '200.105.172.14', asn: 'AS262155', location: 'Datacenter Estado (LPZ)', rtt_ms: 28, is_bolivia: true },
    ],
    tls_cert_valid: true,
    tls_version: 'TLSv1.3',
    tls_cipher: 'TLS_AES_256_GCM_SHA384',
    tls_days_to_expiry: 54,
    ssl_expiry: '2027-02-07',
    ssl_issuer: "Let's Encrypt",
    technologies: ['Nginx', 'React', 'Node.js'],
    external_domains: ['agetic.gob.bo', 'minsalud.gob.bo', 'aduana.gob.bo', 'impuestos.gob.bo', 'ine.gob.bo', 'fonts.googleapis.com'],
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
    last_archive_reasons: ['content_changed'],
  },
  {
    domain: 'agetic.gob.bo',
    sector: '.gob.bo (Estado)',
    status: 'up',
    http_status: 200,
    ping_ms: 24,
    final_url: 'https://www.agetic.gob.bo/',
    title: 'AGETIC — Agencia de Gobierno Electrónico y TIC',
    server: 'nginx',
    ip: '200.105.172.22',
    asn: 'AS262155',
    isp: 'AGETIC Bolivia',
    org: 'AGETIC Bolivia',
    country: 'Bolivia',
    is_hosted_in_bolivia: true,
    traceroute_hops: [
      { hop: 1, host: 'cpe-lpz.entel.bo', ip: '190.129.10.1', asn: 'AS6568', location: 'La Paz, BO', rtt_ms: 5, is_bolivia: true },
      { hop: 2, host: 'ixp-lpz.pit.bo', ip: '200.105.128.4', asn: 'AS262155', location: 'PIT Bolivia (La Paz)', rtt_ms: 13, is_bolivia: true },
      { hop: 3, host: 'www.agetic.gob.bo', ip: '200.105.172.22', asn: 'AS262155', location: 'La Paz, BO', rtt_ms: 24, is_bolivia: true },
    ],
    tls_cert_valid: true,
    tls_version: 'TLSv1.3',
    tls_cipher: 'TLS_AES_256_GCM_SHA384',
    tls_days_to_expiry: 64,
    ssl_expiry: '2027-02-17',
    ssl_issuer: "Let's Encrypt",
    technologies: ['Nginx', 'React', 'Node.js'],
    external_domains: ['gob.bo', 'umsa.bo', 'fonts.googleapis.com'],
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
    last_archive_reasons: ['content_changed'],
  },
  {
    domain: 'umsa.bo',
    sector: '.bo (General)',
    status: 'up',
    http_status: 200,
    ping_ms: 33,
    final_url: 'https://www.umsa.bo/',
    title: 'Universidad Mayor de San Andrés',
    server: 'nginx',
    ip: '190.129.68.18',
    asn: 'AS6568',
    isp: 'ENTEL S.A.',
    org: 'ENTEL S.A. Bolivia',
    country: 'Bolivia',
    is_hosted_in_bolivia: true,
    traceroute_hops: [
      { hop: 1, host: 'cpe-lpz.entel.bo', ip: '190.129.10.1', asn: 'AS6568', location: 'La Paz, BO', rtt_ms: 6, is_bolivia: true },
      { hop: 2, host: 'core-lpz.entel.bo', ip: '190.129.2.11', asn: 'AS6568', location: 'La Paz, BO', rtt_ms: 17, is_bolivia: true },
      { hop: 3, host: 'www.umsa.bo', ip: '190.129.68.18', asn: 'AS6568', location: 'Campus UMSA (La Paz)', rtt_ms: 33, is_bolivia: true },
    ],
    tls_cert_valid: true,
    tls_version: 'TLSv1.3',
    tls_cipher: 'TLS_AES_256_GCM_SHA384',
    tls_days_to_expiry: 48,
    ssl_expiry: '2027-02-01',
    ssl_issuer: "Let's Encrypt",
    technologies: ['Nginx', 'WordPress', 'PHP', 'Bootstrap'],
    external_domains: ['agetic.gob.bo', 'umss.edu.bo', 'fonts.googleapis.com', 'cdn.jsdelivr.net'],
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
    last_archive_reasons: ['tech_changed'],
  },
  {
    domain: 'minsalud.gob.bo',
    sector: '.gob.bo (Estado)',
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
      { hop: 1, host: 'cpe-lpz.entel.bo', ip: '190.129.10.1', asn: 'AS6568', location: 'La Paz, BO', rtt_ms: 7, is_bolivia: true },
      { hop: 2, host: 'ixp-lpz.pit.bo', ip: '200.105.128.4', asn: 'AS262155', location: 'PIT Bolivia (La Paz)', rtt_ms: 18, is_bolivia: true },
      { hop: 3, host: 'www.minsalud.gob.bo', ip: '200.105.174.51', asn: 'AS262155', location: 'La Paz, BO (HTTP 503)', rtt_ms: 41, is_bolivia: true },
    ],
    tls_cert_valid: true,
    tls_version: 'TLSv1.2',
    tls_cipher: 'ECDHE-RSA-AES128-GCM-SHA256',
    tls_days_to_expiry: 19,
    ssl_expiry: '2027-01-03',
    ssl_issuer: 'DigiCert Inc',
    technologies: ['Apache', 'Drupal', 'PHP'],
    external_domains: ['gob.bo', 'agetic.gob.bo'],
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
    sector: '.edu.bo (Educación)',
    status: 'down',
    http_status: 0,
    ping_ms: -1,
    final_url: 'https://uatf.edu.bo/',
    title: 'Universidad Autónoma Tomás Frías',
    server: 'Apache',
    ip: '181.188.154.12',
    asn: 'AS27882',
    isp: 'AXS Bolivia S.A.',
    org: 'AXS Bolivia S.A.',
    country: 'Bolivia',
    is_hosted_in_bolivia: true,
    traceroute_hops: [
      { hop: 1, host: 'cpe-lpz.entel.bo', ip: '190.129.10.1', asn: 'AS6568', location: 'La Paz, BO', rtt_ms: 6, is_bolivia: true },
      { hop: 2, host: 'border-pts.axs.bo', ip: '181.188.128.9', asn: 'AS27882', location: 'Potosí, BO', rtt_ms: 48, is_bolivia: true },
      { hop: 3, host: '* * * (Sin respuesta)', ip: '181.188.154.12', asn: 'AS27882', location: 'Timeout en origen', rtt_ms: 0, is_bolivia: true },
    ],
    tls_cert_valid: false,
    tls_version: '',
    tls_cipher: '',
    tls_days_to_expiry: null,
    ssl_expiry: '',
    ssl_issuer: '',
    technologies: ['Apache', 'PHP'],
    external_domains: ['umsa.bo'],
    dns_has_spf: false,
    dns_has_dmarc: false,
    dns_has_caa: false,
    dns_has_dnssec: false,
    wb_total_snapshots: 127,
    wb_latest_archive_url: 'https://web.archive.org/web/20261128/https://uatf.edu.bo/',
    consecutive_failures: 7,
    down_since: '2026-12-14T02:00:00Z',
    last_up_at: '2026-12-13T20:00:00Z',
    last_checked_at: '2026-12-15T19:55:00Z',
    last_changed_at: null,
    change_count: 0,
    last_archived_at: null,
    last_archive_reasons: [],
  },
  {
    domain: 'abi.bo',
    sector: '.bo (General)',
    status: 'down',
    http_status: 502,
    ping_ms: 146,
    final_url: 'https://abi.bo/',
    title: 'Agencia Boliviana de Información',
    server: 'nginx',
    ip: '104.21.48.92',
    asn: 'AS13335',
    isp: 'Cloudflare, Inc.',
    org: 'Cloudflare, Inc.',
    country: 'United States',
    is_hosted_in_bolivia: false,
    traceroute_hops: [
      { hop: 1, host: 'cpe-lpz.entel.bo', ip: '190.129.10.1', asn: 'AS6568', location: 'La Paz, BO', rtt_ms: 6, is_bolivia: true },
      { hop: 2, host: 'intl-gw.entel.bo', ip: '190.129.0.14', asn: 'AS6568', location: 'Salida Internacional BO', rtt_ms: 26, is_bolivia: true },
      { hop: 3, host: 'ae12.mia-edge.net', ip: '172.68.12.1', asn: 'AS13335', location: 'Miami, US (Cloudflare Edge)', rtt_ms: 138, is_bolivia: false },
      { hop: 4, host: 'abi.bo (502 Bad Gateway)', ip: '104.21.48.92', asn: 'AS13335', location: 'Cloudflare → Origen caído', rtt_ms: 146, is_bolivia: false },
    ],
    tls_cert_valid: false,
    tls_version: 'TLSv1.2',
    tls_cipher: 'ECDHE-ECDSA-AES128-GCM-SHA256',
    tls_days_to_expiry: -3,
    ssl_expiry: '2026-12-12',
    ssl_issuer: 'Google Trust Services',
    technologies: ['Cloudflare', 'Nginx', 'WordPress', 'PHP'],
    external_domains: ['gob.bo', 'eldeber.com.bo', 'fonts.googleapis.com'],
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
    last_archive_reasons: ['content_changed'],
  },
  {
    domain: 'ine.gob.bo',
    sector: '.gob.bo (Estado)',
    status: 'up',
    http_status: 200,
    ping_ms: 129,
    final_url: 'https://www.ine.gob.bo/',
    title: 'Instituto Nacional de Estadística',
    server: 'cloudflare',
    ip: '104.26.10.17',
    asn: 'AS13335',
    isp: 'Cloudflare, Inc.',
    org: 'Cloudflare, Inc.',
    country: 'United States',
    is_hosted_in_bolivia: false,
    traceroute_hops: [
      { hop: 1, host: 'cpe-lpz.entel.bo', ip: '190.129.10.1', asn: 'AS6568', location: 'La Paz, BO', rtt_ms: 6, is_bolivia: true },
      { hop: 2, host: 'gru-ix.net', ip: '187.16.216.24', asn: 'AS22548', location: 'São Paulo, BR (IX.br)', rtt_ms: 94, is_bolivia: false },
      { hop: 3, host: 'www.ine.gob.bo', ip: '104.26.10.17', asn: 'AS13335', location: 'Cloudflare Edge', rtt_ms: 129, is_bolivia: false },
    ],
    tls_cert_valid: true,
    tls_version: 'TLSv1.3',
    tls_cipher: 'TLS_AES_256_GCM_SHA384',
    tls_days_to_expiry: 72,
    ssl_expiry: '2027-02-25',
    ssl_issuer: 'Google Trust Services',
    technologies: ['Cloudflare', 'Nginx', 'WordPress'],
    external_domains: ['gob.bo', 'bcb.gob.bo', 'fonts.googleapis.com'],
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
    last_archive_reasons: ['content_changed'],
  },
  {
    domain: 'bcb.gob.bo',
    sector: '.gob.bo (Estado)',
    status: 'up',
    http_status: 200,
    ping_ms: 29,
    final_url: 'https://www.bcb.gob.bo/',
    title: 'Banco Central de Bolivia',
    server: 'Apache',
    ip: '200.87.17.10',
    asn: 'AS6568',
    isp: 'ENTEL S.A.',
    org: 'ENTEL S.A. Bolivia',
    country: 'Bolivia',
    is_hosted_in_bolivia: true,
    traceroute_hops: [
      { hop: 1, host: 'cpe-lpz.entel.bo', ip: '190.129.10.1', asn: 'AS6568', location: 'La Paz, BO', rtt_ms: 5, is_bolivia: true },
      { hop: 2, host: 'core-lpz.entel.bo', ip: '190.129.2.11', asn: 'AS6568', location: 'La Paz, BO', rtt_ms: 16, is_bolivia: true },
      { hop: 3, host: 'www.bcb.gob.bo', ip: '200.87.17.10', asn: 'AS6568', location: 'La Paz, BO', rtt_ms: 29, is_bolivia: true },
    ],
    tls_cert_valid: true,
    tls_version: 'TLSv1.3',
    tls_cipher: 'TLS_AES_256_GCM_SHA384',
    tls_days_to_expiry: 180,
    ssl_expiry: '2027-06-13',
    ssl_issuer: 'DigiCert Inc',
    technologies: ['Apache', 'Drupal', 'Bootstrap'],
    external_domains: ['gob.bo', 'ine.gob.bo', 'impuestos.gob.bo'],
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
    sector: '.gob.bo (Estado)',
    status: 'up',
    http_status: 200,
    ping_ms: 35,
    final_url: 'https://www.aduana.gob.bo/',
    title: 'Aduana Nacional de Bolivia',
    server: 'nginx',
    ip: '190.129.92.20',
    asn: 'AS6568',
    isp: 'ENTEL S.A.',
    org: 'ENTEL S.A. Bolivia',
    country: 'Bolivia',
    is_hosted_in_bolivia: true,
    traceroute_hops: [
      { hop: 1, host: 'cpe-lpz.entel.bo', ip: '190.129.10.1', asn: 'AS6568', location: 'La Paz, BO', rtt_ms: 6, is_bolivia: true },
      { hop: 2, host: 'www.aduana.gob.bo', ip: '190.129.92.20', asn: 'AS6568', location: 'La Paz, BO', rtt_ms: 35, is_bolivia: true },
    ],
    tls_cert_valid: true,
    tls_version: 'TLSv1.3',
    tls_cipher: 'TLS_AES_256_GCM_SHA384',
    tls_days_to_expiry: 95,
    ssl_expiry: '2027-03-20',
    ssl_issuer: 'Sectigo Limited',
    technologies: ['Nginx', 'Bootstrap'],
    external_domains: ['gob.bo', 'impuestos.gob.bo'],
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
    sector: '.gob.bo (Estado)',
    status: 'up',
    http_status: 200,
    ping_ms: 31,
    final_url: 'https://www.impuestos.gob.bo/',
    title: 'Servicio de Impuestos Nacionales',
    server: 'nginx',
    ip: '190.129.85.44',
    asn: 'AS6568',
    isp: 'ENTEL S.A.',
    org: 'ENTEL S.A. Bolivia',
    country: 'Bolivia',
    is_hosted_in_bolivia: true,
    traceroute_hops: [
      { hop: 1, host: 'cpe-lpz.entel.bo', ip: '190.129.10.1', asn: 'AS6568', location: 'La Paz, BO', rtt_ms: 6, is_bolivia: true },
      { hop: 2, host: 'www.impuestos.gob.bo', ip: '190.129.85.44', asn: 'AS6568', location: 'La Paz, BO', rtt_ms: 31, is_bolivia: true },
    ],
    tls_cert_valid: true,
    tls_version: 'TLSv1.3',
    tls_cipher: 'TLS_AES_256_GCM_SHA384',
    tls_days_to_expiry: 112,
    ssl_expiry: '2027-04-06',
    ssl_issuer: 'DigiCert Inc',
    technologies: ['Nginx', 'React'],
    external_domains: ['gob.bo', 'aduana.gob.bo', 'bcb.gob.bo'],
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
    sector: '.bo (General)',
    status: 'up',
    http_status: 200,
    ping_ms: 141,
    final_url: 'https://lapaz.bo/',
    title: 'Gobierno Autónomo Municipal de La Paz',
    server: 'cloudflare',
    ip: '172.67.152.34',
    asn: 'AS13335',
    isp: 'Cloudflare, Inc.',
    org: 'Cloudflare, Inc.',
    country: 'United States',
    is_hosted_in_bolivia: false,
    traceroute_hops: [
      { hop: 1, host: 'cpe-lpz.entel.bo', ip: '190.129.10.1', asn: 'AS6568', location: 'La Paz, BO', rtt_ms: 6, is_bolivia: true },
      { hop: 2, host: 'intl-gw.entel.bo', ip: '190.129.0.14', asn: 'AS6568', location: 'Salida Internacional BO', rtt_ms: 29, is_bolivia: true },
      { hop: 3, host: 'mia-b1.telxius.net', ip: '213.140.37.9', asn: 'AS12956', location: 'Miami, US (Tránsito)', rtt_ms: 128, is_bolivia: false },
      { hop: 4, host: 'lapaz.bo', ip: '172.67.152.34', asn: 'AS13335', location: 'Miami, US (Cloudflare)', rtt_ms: 141, is_bolivia: false },
    ],
    tls_cert_valid: true,
    tls_version: 'TLSv1.3',
    tls_cipher: 'TLS_AES_256_GCM_SHA384',
    tls_days_to_expiry: 41,
    ssl_expiry: '2027-01-25',
    ssl_issuer: "Let's Encrypt",
    technologies: ['Cloudflare', 'WordPress', 'PHP'],
    external_domains: ['gob.bo', 'umsa.bo', 'fonts.googleapis.com'],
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
    last_archive_reasons: ['content_changed'],
  },
  {
    domain: 'umss.edu.bo',
    sector: '.edu.bo (Educación)',
    status: 'up',
    http_status: 200,
    ping_ms: 39,
    final_url: 'https://www.umss.edu.bo/',
    title: 'Universidad Mayor de San Simón',
    server: 'Apache',
    ip: '167.157.26.15',
    asn: 'AS27882',
    isp: 'AXS Bolivia S.A.',
    org: 'AXS Bolivia S.A.',
    country: 'Bolivia',
    is_hosted_in_bolivia: true,
    traceroute_hops: [
      { hop: 1, host: 'cpe-lpz.entel.bo', ip: '190.129.10.1', asn: 'AS6568', location: 'La Paz, BO', rtt_ms: 6, is_bolivia: true },
      { hop: 2, host: 'ixp-lpz.pit.bo', ip: '200.105.128.4', asn: 'AS262155', location: 'PIT Bolivia (La Paz)', rtt_ms: 15, is_bolivia: true },
      { hop: 3, host: 'cbb-gw.axs.bo', ip: '181.188.130.4', asn: 'AS27882', location: 'Cochabamba, BO', rtt_ms: 32, is_bolivia: true },
      { hop: 4, host: 'www.umss.edu.bo', ip: '167.157.26.15', asn: 'AS27882', location: 'Campus UMSS (Cochabamba)', rtt_ms: 39, is_bolivia: true },
    ],
    tls_cert_valid: true,
    tls_version: 'TLSv1.3',
    tls_cipher: 'TLS_AES_256_GCM_SHA384',
    tls_days_to_expiry: 59,
    ssl_expiry: '2027-02-12',
    ssl_issuer: "Let's Encrypt",
    technologies: ['Apache', 'WordPress', 'PHP'],
    external_domains: ['umsa.bo', 'uagrm.edu.bo', 'cdn.jsdelivr.net'],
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
    sector: '.edu.bo (Educación)',
    status: 'up',
    http_status: 200,
    ping_ms: 46,
    final_url: 'https://www.uagrm.edu.bo/',
    title: 'Universidad Autónoma Gabriel René Moreno',
    server: 'nginx',
    ip: '190.181.24.30',
    asn: 'AS27839',
    isp: 'COTAS R.L.',
    org: 'COTAS Santa Cruz',
    country: 'Bolivia',
    is_hosted_in_bolivia: true,
    traceroute_hops: [
      { hop: 1, host: 'cpe-lpz.entel.bo', ip: '190.129.10.1', asn: 'AS6568', location: 'La Paz, BO', rtt_ms: 6, is_bolivia: true },
      { hop: 2, host: 'scz-core.cotas.bo', ip: '190.181.0.5', asn: 'AS27839', location: 'Santa Cruz, BO', rtt_ms: 38, is_bolivia: true },
      { hop: 3, host: 'www.uagrm.edu.bo', ip: '190.181.24.30', asn: 'AS27839', location: 'Santa Cruz, BO', rtt_ms: 46, is_bolivia: true },
    ],
    tls_cert_valid: true,
    tls_version: 'TLSv1.2',
    tls_cipher: 'ECDHE-RSA-AES256-GCM-SHA384',
    tls_days_to_expiry: 27,
    ssl_expiry: '2027-01-11',
    ssl_issuer: "Let's Encrypt",
    technologies: ['Nginx', 'Bootstrap'],
    external_domains: ['umsa.bo', 'umss.edu.bo', 'fonts.googleapis.com'],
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
    sector: '.edu.bo (Educación)',
    status: 'up',
    http_status: 200,
    ping_ms: 118,
    final_url: 'https://www.ucb.edu.bo/',
    title: 'Universidad Católica Boliviana San Pablo',
    server: 'cloudflare',
    ip: '104.21.74.112',
    asn: 'AS13335',
    isp: 'Cloudflare, Inc.',
    org: 'Cloudflare, Inc.',
    country: 'United States',
    is_hosted_in_bolivia: false,
    traceroute_hops: [
      { hop: 1, host: 'cpe-lpz.entel.bo', ip: '190.129.10.1', asn: 'AS6568', location: 'La Paz, BO', rtt_ms: 6, is_bolivia: true },
      { hop: 2, host: 'gru-ix.net', ip: '187.16.216.24', asn: 'AS22548', location: 'São Paulo, BR', rtt_ms: 88, is_bolivia: false },
      { hop: 3, host: 'www.ucb.edu.bo', ip: '104.21.74.112', asn: 'AS13335', location: 'Cloudflare Edge', rtt_ms: 118, is_bolivia: false },
    ],
    tls_cert_valid: true,
    tls_version: 'TLSv1.3',
    tls_cipher: 'TLS_AES_256_GCM_SHA384',
    tls_days_to_expiry: 83,
    ssl_expiry: '2027-03-08',
    ssl_issuer: 'Google Trust Services',
    technologies: ['Cloudflare', 'WordPress'],
    external_domains: ['umsa.bo', 'fonts.googleapis.com', 'cdn.jsdelivr.net'],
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
    sector: '.bo (General)',
    status: 'up',
    http_status: 200,
    ping_ms: 52,
    final_url: 'https://usfx.bo/',
    title: 'Universidad San Francisco Xavier de Chuquisaca',
    server: 'Apache',
    ip: '190.129.114.8',
    asn: 'AS6568',
    isp: 'ENTEL S.A.',
    org: 'ENTEL S.A. Bolivia',
    country: 'Bolivia',
    is_hosted_in_bolivia: true,
    traceroute_hops: [
      { hop: 1, host: 'cpe-lpz.entel.bo', ip: '190.129.10.1', asn: 'AS6568', location: 'La Paz, BO', rtt_ms: 6, is_bolivia: true },
      { hop: 2, host: 'sre-edge.entel.bo', ip: '190.129.112.1', asn: 'AS6568', location: 'Sucre, BO', rtt_ms: 43, is_bolivia: true },
      { hop: 3, host: 'usfx.bo', ip: '190.129.114.8', asn: 'AS6568', location: 'Sucre, BO', rtt_ms: 52, is_bolivia: true },
    ],
    tls_cert_valid: false,
    tls_version: 'TLSv1.2',
    tls_cipher: 'ECDHE-RSA-AES128-GCM-SHA256',
    tls_days_to_expiry: -12,
    ssl_expiry: '2026-12-03',
    ssl_issuer: "Let's Encrypt",
    technologies: ['Apache'],
    external_domains: ['umsa.bo'],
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
    last_archive_reasons: ['never_in_wayback'],
  },
  {
    domain: 'eldeber.com.bo',
    sector: '.com.bo (Empresas)',
    status: 'up',
    http_status: 200,
    ping_ms: 92,
    final_url: 'https://eldeber.com.bo/',
    title: 'EL DEBER — Noticias de Bolivia y el Mundo',
    server: 'cloudflare',
    ip: '104.18.26.201',
    asn: 'AS13335',
    isp: 'Cloudflare, Inc.',
    org: 'Cloudflare, Inc.',
    country: 'United States',
    is_hosted_in_bolivia: false,
    traceroute_hops: [
      { hop: 1, host: 'cpe-lpz.entel.bo', ip: '190.129.10.1', asn: 'AS6568', location: 'La Paz, BO', rtt_ms: 6, is_bolivia: true },
      { hop: 2, host: 'gru-ix.net', ip: '187.16.216.24', asn: 'AS22548', location: 'São Paulo, BR', rtt_ms: 78, is_bolivia: false },
      { hop: 3, host: 'eldeber.com.bo', ip: '104.18.26.201', asn: 'AS13335', location: 'Cloudflare Edge', rtt_ms: 92, is_bolivia: false },
    ],
    tls_cert_valid: true,
    tls_version: 'TLSv1.3',
    tls_cipher: 'TLS_AES_256_GCM_SHA384',
    tls_days_to_expiry: 77,
    ssl_expiry: '2027-03-02',
    ssl_issuer: 'Google Trust Services',
    technologies: ['Cloudflare', 'Nginx', 'React'],
    external_domains: ['gob.bo', 'opinion.com.bo', 'fonts.googleapis.com', 'googletagmanager.com'],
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
    last_archive_reasons: ['content_changed'],
  },
  {
    domain: 'opinion.com.bo',
    sector: '.com.bo (Empresas)',
    status: 'up',
    http_status: 200,
    ping_ms: 154,
    final_url: 'https://www.opinion.com.bo/',
    title: 'Opinión Bolivia — Cochabamba',
    server: 'nginx',
    ip: '52.201.44.81',
    asn: 'AS14618',
    isp: 'Amazon.com, Inc.',
    org: 'Amazon AWS (us-east-1)',
    country: 'United States',
    is_hosted_in_bolivia: false,
    traceroute_hops: [
      { hop: 1, host: 'cpe-lpz.entel.bo', ip: '190.129.10.1', asn: 'AS6568', location: 'La Paz, BO', rtt_ms: 6, is_bolivia: true },
      { hop: 2, host: 'intl-gw.entel.bo', ip: '190.129.0.14', asn: 'AS6568', location: 'Salida Internacional BO', rtt_ms: 28, is_bolivia: true },
      { hop: 3, host: 'mia-aws-gw.net', ip: '52.93.41.4', asn: 'AS16509', location: 'Miami, US (AWS Backbone)', rtt_ms: 132, is_bolivia: false },
      { hop: 4, host: 'www.opinion.com.bo', ip: '52.201.44.81', asn: 'AS14618', location: 'Virginia, US (us-east-1)', rtt_ms: 154, is_bolivia: false },
    ],
    tls_cert_valid: true,
    tls_version: 'TLSv1.3',
    tls_cipher: 'TLS_AES_256_GCM_SHA384',
    tls_days_to_expiry: 63,
    ssl_expiry: '2027-02-16',
    ssl_issuer: 'Amazon Trust Services',
    technologies: ['Nginx', 'Bootstrap'],
    external_domains: ['eldeber.com.bo', 'umss.edu.bo', 'googletagmanager.com'],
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
    sector: '.com.bo (Empresas)',
    status: 'up',
    http_status: 200,
    ping_ms: 162,
    final_url: 'https://erbol.com.bo/',
    title: 'ERBOL — Educación Radiofónica de Bolivia',
    server: 'Apache',
    ip: '164.92.78.20',
    asn: 'AS14061',
    isp: 'DigitalOcean, LLC',
    org: 'DigitalOcean NYC',
    country: 'United States',
    is_hosted_in_bolivia: false,
    traceroute_hops: [
      { hop: 1, host: 'cpe-lpz.entel.bo', ip: '190.129.10.1', asn: 'AS6568', location: 'La Paz, BO', rtt_ms: 6, is_bolivia: true },
      { hop: 2, host: 'mia-b1.telxius.net', ip: '213.140.37.9', asn: 'AS12956', location: 'Miami, US', rtt_ms: 131, is_bolivia: false },
      { hop: 3, host: 'erbol.com.bo', ip: '164.92.78.20', asn: 'AS14061', location: 'New York, US (DigitalOcean)', rtt_ms: 162, is_bolivia: false },
    ],
    tls_cert_valid: false,
    tls_version: 'TLSv1.2',
    tls_cipher: 'ECDHE-RSA-AES128-GCM-SHA256',
    tls_days_to_expiry: -2,
    ssl_expiry: '2026-12-13',
    ssl_issuer: "Let's Encrypt",
    technologies: ['Apache', 'Drupal', 'PHP'],
    external_domains: ['gob.bo', 'abi.bo', 'fonts.googleapis.com'],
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
    last_archive_reasons: ['never_in_wayback'],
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
  const edgesSet = new Set<string>();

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
      if (dst !== s.domain) edgesSet.add(`${s.domain}→${dst}`);
    }
  }

  const edges: GraphEdge[] = [...edgesSet].sort().map((k) => {
    const [source, target] = k.split('→');
    return { source, target, internal_bo: target.endsWith('.bo') };
  });

  const inDeg = new Map<string, number>();
  const outDeg = new Map<string, number>();
  const nodeIds = new Set<string>(sites.map((s) => s.domain));
  for (const e of edges) {
    nodeIds.add(e.source);
    nodeIds.add(e.target);
    outDeg.set(e.source, (outDeg.get(e.source) ?? 0) + 1);
    inDeg.set(e.target, (inDeg.get(e.target) ?? 0) + 1);
  }

  const byDom = new Map(sites.map((s) => [s.domain, s]));
  const nodes: GraphNode[] = [...nodeIds].sort().map((id) => {
    const si = byDom.get(id);
    return {
      id,
      is_monitored: Boolean(si),
      is_bo: id.endsWith('.bo'),
      sector: si ? si.sector : id.endsWith('.bo') ? 'Externo (.bo)' : 'Terceros / CDN',
      status: si ? si.status : 'external',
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
