import {
  buildSampleObservatory,
  type GraphEdge,
  type GraphNode,
  type HopInfo,
  type ObservatoryPayload,
  type OutageIncident,
  type SiteRecord,
  type UptimeDay,
} from '../data/sampleObservatory';

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string | number | null
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

function safeLink(url: string, label: string, className?: string): HTMLElement {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return el('span', className, label);
    }
    const a = el('a', className, label);
    a.href = parsed.href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    return a;
  } catch {
    return el('span', className, label);
  }
}

function fmtDate(iso?: string | null): string {
  if (!iso) return '—';
  try {
    return new Intl.DateTimeFormat('es-BO', {
      dateStyle: 'short',
      timeStyle: 'short',
    }).format(new Date(iso));
  } catch {
    return String(iso).slice(0, 16);
  }
}

function fmtDuration(mins?: number | null): string {
  if (mins === null || mins === undefined) return 'En curso';
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

function plainReason(s: SiteRecord): string {
  if (s.outage_history && s.outage_history.length > 0 && !s.outage_history[0].ended_at) {
    return s.outage_history[0].reason;
  }
  if (s.http_status === 503) return 'Servidor sobrecargado o en mantenimiento';
  if (s.http_status === 502 || s.http_status === 504) return 'Fallo de enlace con el servidor';
  if (s.http_status >= 500) return 'Error interno del servidor';
  return 'Sin respuesta de red';
}

function cssVar(name: string, fallback: string): string {
  const val = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return val || fallback;
}

function defaultHopsForSite(s: SiteRecord): HopInfo[] {
  if (s.traceroute_hops && s.traceroute_hops.length > 0) return s.traceroute_hops;
  if (s.is_hosted_in_bolivia) {
    return [
      { hop: 1, host: 'acceso-local.bo', ip: '190.129.x.x', asn: 'Operador local', location: 'Tu ciudad, Bolivia', rtt_ms: 8, is_bolivia: true },
      { hop: 2, host: 'pit.bo', ip: '200.105.128.x', asn: 'Intercambio nacional', location: 'La Paz, Bolivia', rtt_ms: 18, is_bolivia: true },
      { hop: 3, host: s.domain, ip: s.ip || '—', asn: s.org || 'Red local', location: s.country || 'Bolivia', rtt_ms: s.ping_ms > 0 ? s.ping_ms : 0, is_bolivia: true },
    ];
  }
  return [
    { hop: 1, host: 'acceso-local.bo', ip: '190.129.x.x', asn: 'Operador local', location: 'Tu ciudad, Bolivia', rtt_ms: 8, is_bolivia: true },
    { hop: 2, host: 'salida-internacional', ip: '—', asn: 'Tránsito exterior', location: 'Ruta internacional', rtt_ms: 95, is_bolivia: false },
    { hop: 3, host: s.domain, ip: s.ip || '—', asn: s.org || 'Exterior', location: s.country || 'Exterior', rtt_ms: s.ping_ms > 0 ? s.ping_ms : 0, is_bolivia: false },
  ];
}

function buildUptimeStrip(history: UptimeDay[], large = false): HTMLElement {
  const days = history && history.length > 0 ? history : [{ date: 'Hoy', status: 'up' as const, checks: 1, failures: 0 }];
  const strip = el('div', large ? 'uptime-strip-lg' : 'uptime-strip');
  const slice = large ? days.slice(-30) : days.slice(-18);
  for (const d of slice) {
    const tick = el('span', 'uptime-tick');
    tick.setAttribute('data-state', d.status);
    const label = d.status === 'up' ? 'Operativo' : d.status === 'degraded' ? 'Caída breve' : 'Caído';
    tick.title = `${d.date}: ${label}`;
    strip.appendChild(tick);
  }
  return strip;
}

function setupThemeToggle(onThemeChange: () => void): void {
  const btn = document.getElementById('theme-toggle') as HTMLButtonElement | null;
  const icon = document.getElementById('theme-toggle-icon');
  const label = document.getElementById('theme-toggle-label');
  if (!btn) return;

  function syncUi(): void {
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    btn?.setAttribute('aria-pressed', isDark ? 'true' : 'false');
    if (icon) icon.textContent = isDark ? '☀' : '☾';
    if (label) label.textContent = isDark ? 'Claro' : 'Oscuro';
  }

  // Always start in light unless user previously picked dark
  let saved = 'light';
  try {
    saved = localStorage.getItem('bwo-theme') === 'dark' ? 'dark' : 'light';
  } catch {}
  document.documentElement.setAttribute('data-theme', saved);
  syncUi();

  btn.addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme');
    const next = current === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try { localStorage.setItem('bwo-theme', next); } catch {}
    syncUi();
    onThemeChange();
  });
}

function setupTabs(onTabSwitch: (tabId: string) => void): void {
  const tablist = document.getElementById('obs-tablist');
  if (!tablist) return;
  const tabs = Array.from(tablist.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
  const panels = Array.from(document.querySelectorAll<HTMLElement>('[role="tabpanel"]'));

  function activate(tab: HTMLButtonElement, moveFocus = false): void {
    const targetId = tab.dataset.tab || 'status';
    for (const t of tabs) {
      const selected = t === tab;
      t.setAttribute('aria-selected', selected ? 'true' : 'false');
      t.tabIndex = selected ? 0 : -1;
    }
    for (const p of panels) {
      if (p.dataset.panel === targetId) p.removeAttribute('hidden');
      else p.setAttribute('hidden', 'until-found');
    }
    tab.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    if (moveFocus) tab.focus();
    onTabSwitch(targetId);
  }

  for (const tab of tabs) {
    tab.addEventListener('click', () => activate(tab));
    tab.addEventListener('keydown', (e) => {
      const idx = tabs.indexOf(tab);
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        activate(tabs[(idx + 1) % tabs.length], true);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        activate(tabs[(idx - 1 + tabs.length) % tabs.length], true);
      } else if (e.key === 'Home') {
        e.preventDefault();
        activate(tabs[0], true);
      } else if (e.key === 'End') {
        e.preventDefault();
        activate(tabs[tabs.length - 1], true);
      }
    });
  }

  for (const panel of panels) {
    panel.addEventListener('beforematch', () => {
      const id = panel.dataset.panel;
      const tab = tabs.find((t) => t.dataset.tab === id);
      if (tab) activate(tab);
    });
  }
}

function setupDialogLightDismissFallback(dialog: HTMLDialogElement): void {
  if ('closedBy' in HTMLDialogElement.prototype) return;
  const isOutside = (e: PointerEvent) => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  let pressedOutside = false;
  dialog.addEventListener('pointerdown', (e) => {
    pressedOutside = isOutside(e);
  });
  dialog.addEventListener('pointerup', (e) => {
    if (pressedOutside && isOutside(e)) dialog.close();
  });
}

function renderSectionBox(
  wordTitle: string,
  subtitle: string,
  contentBuilder: (container: HTMLElement) => void
): HTMLElement {
  const card = el('section', 'osi-layer-card');
  const head = el('div');
  head.append(el('div', 'osi-layer-name', wordTitle), el('div', 'kv-label', subtitle));
  card.appendChild(head);
  contentBuilder(card);
  return card;
}

function buildKvGrid(items: [string, string | HTMLElement][]): HTMLElement {
  const grid = el('div', 'kv-grid');
  for (const [label, val] of items) {
    const box = el('div', 'kv-item');
    box.appendChild(el('span', 'kv-label', label));
    if (typeof val === 'string') {
      box.appendChild(el('span', 'kv-val', val || '—'));
    } else {
      const wrap = el('span', 'kv-val');
      wrap.appendChild(val);
      box.appendChild(wrap);
    }
    grid.appendChild(box);
  }
  return grid;
}

function renderHopList(container: HTMLElement, hops: HopInfo[]): void {
  const list = el('div', 'hop-chain');
  for (const h of hops) {
    const row = el('div', 'hop-node');
    row.appendChild(el('div', 'hop-num', h.hop));

    const mid = el('div');
    mid.appendChild(el('div', 'hop-host', h.location));
    mid.appendChild(el('div', 'hop-sub', `${h.host}${h.asn ? ` · ${h.asn}` : ''}`));
    row.appendChild(mid);

    const right = el('div');
    const rttText = h.rtt_ms > 0 ? `${h.rtt_ms} ms` : 'sin respuesta';
    right.appendChild(el('span', h.is_bolivia ? 'badge badge-ok' : 'badge badge-info', rttText));
    row.appendChild(right);

    list.appendChild(row);
  }
  container.appendChild(list);
}

type GraphMode = 'subdomains' | 'bo' | 'all';

class InteractiveWebGraph {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private allNodes: GraphNode[];
  private allEdges: GraphEdge[];
  private siteMap: Map<string, SiteRecord>;
  private onInspectSite: (domain: string) => void;

  private mode: GraphMode = 'subdomains';
  private searchQuery = '';
  private selectedId: string | null = null;
  private hoveredId: string | null = null;
  private draggingId: string | null = null;

  private simNodes: (GraphNode & { x: number; y: number; vx: number; vy: number; r: number })[] = [];
  private visibleEdges: GraphEdge[] = [];
  private animFrame = 0;

  constructor(
    canvas: HTMLCanvasElement,
    nodes: GraphNode[],
    edges: GraphEdge[],
    siteMap: Map<string, SiteRecord>,
    onInspectSite: (domain: string) => void
  ) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas 2D context unavailable');
    this.ctx = context;
    this.allNodes = nodes;
    this.allEdges = edges;
    this.siteMap = siteMap;
    this.onInspectSite = onInspectSite;

    this.bindEvents();
    this.rebuildSimulation();
  }

  public setMode(mode: GraphMode): void {
    this.mode = mode;
    this.rebuildSimulation();
  }

  public setSearch(q: string): void {
    this.searchQuery = q.trim().toLowerCase();
    if (this.searchQuery) {
      const hit = this.simNodes.find((n) => n.id.toLowerCase().includes(this.searchQuery));
      if (hit) {
        this.selectedId = hit.id;
        this.renderSidePanel();
      }
    }
    this.draw();
  }

  public resizeAndDraw(): void {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width < 10) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(rect.width * dpr);
    this.canvas.height = Math.round(rect.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.draw();
  }

  private rebuildSimulation(): void {
    let edges: GraphEdge[];
    if (this.mode === 'bo') {
      edges = this.allEdges.filter((e) => e.internal_bo && e.relation !== 'subdomain');
    } else if (this.mode === 'subdomains') {
      edges = this.allEdges.filter((e) => e.internal_bo);
    } else {
      edges = this.allEdges;
    }

    const activeIds = new Set<string>();
    for (const e of edges) {
      activeIds.add(e.source);
      activeIds.add(e.target);
    }

    const nodes = this.allNodes.filter((n) => {
      if (this.mode === 'bo') return n.is_bo && !n.is_subdomain && (activeIds.has(n.id) || n.is_monitored);
      if (this.mode === 'subdomains') return n.is_bo && (activeIds.has(n.id) || n.is_monitored);
      return activeIds.has(n.id) || n.is_monitored;
    });

    const rect = this.canvas.getBoundingClientRect();
    const w = rect.width || 720;
    const h = rect.height || 460;
    const cx = w / 2;
    const cy = h / 2;
    const radius = Math.min(w, h) * 0.34;

    this.visibleEdges = edges;
    this.simNodes = nodes.map((n, i) => {
      const angle = (i / Math.max(nodes.length, 1)) * Math.PI * 2;
      const deg = n.in_degree + n.out_degree;
      const ring = n.is_subdomain ? radius * 1.05 : n.is_bo ? radius * (0.55 + (i % 3) * 0.16) : radius * 1.18;
      return {
        ...n,
        x: cx + Math.cos(angle) * ring,
        y: cy + Math.sin(angle) * ring,
        vx: 0,
        vy: 0,
        r: n.is_subdomain ? 6 : Math.min(16, Math.max(8, 8 + deg * 0.9)),
      };
    });

    if (this.selectedId && !this.simNodes.some((n) => n.id === this.selectedId)) {
      this.selectedId = null;
    }
    if (!this.selectedId && this.simNodes.length > 0) {
      const hub = this.simNodes.find((n) => n.id === 'gob.bo') || this.simNodes[0];
      this.selectedId = hub.id;
    }

    this.runLayoutSteps(130);
    this.resizeAndDraw();
    this.renderSidePanel();
  }

  private runLayoutSteps(steps: number): void {
    const rect = this.canvas.getBoundingClientRect();
    const w = rect.width || 720;
    const h = rect.height || 460;
    const cx = w / 2;
    const cy = h / 2;
    const byId = new Map(this.simNodes.map((n) => [n.id, n]));

    for (let s = 0; s < steps; s++) {
      for (let i = 0; i < this.simNodes.length; i++) {
        const a = this.simNodes[i];
        for (let j = i + 1; j < this.simNodes.length; j++) {
          const b = this.simNodes[j];
          const dx = b.x - a.x || 0.5;
          const dy = b.y - a.y || 0.5;
          const distSq = dx * dx + dy * dy + 70;
          const force = 2100 / distSq;
          const fx = (dx / Math.sqrt(distSq)) * force;
          const fy = (dy / Math.sqrt(distSq)) * force;
          a.vx -= fx;
          a.vy -= fy;
          b.vx += fx;
          b.vy += fy;
        }
      }
      for (const e of this.visibleEdges) {
        const a = byId.get(e.source);
        const b = byId.get(e.target);
        if (!a || !b) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy) || 1;
        const ideal = e.relation === 'subdomain' ? 56 : e.internal_bo ? 105 : 135;
        const pull = (dist - ideal) * (e.relation === 'subdomain' ? 0.025 : 0.011);
        const fx = (dx / dist) * pull;
        const fy = (dy / dist) * pull;
        a.vx += fx;
        a.vy += fy;
        b.vx -= fx;
        b.vy -= fy;
      }
      for (const n of this.simNodes) {
        n.vx = (n.vx + (cx - n.x) * 0.008) * 0.8;
        n.vy = (n.vy + (cy - n.y) * 0.008) * 0.8;
        n.x = Math.max(32, Math.min(w - 32, n.x + n.vx));
        n.y = Math.max(28, Math.min(h - 28, n.y + n.vy));
      }
    }
  }

  private nodeColor(n: GraphNode): string {
    if (n.status === 'down') return cssVar('--danger', '#c81e1e');
    if (n.is_subdomain) return cssVar('--ok', '#15803d');
    if (!n.is_bo) return cssVar('--ink-subtle', '#838b98');
    if (n.sector.includes('Estado')) return cssVar('--accent', '#0f766e');
    if (n.sector.includes('Educación')) return cssVar('--info', '#1d4ed8');
    return cssVar('--warn', '#b45309');
  }

  public draw(): void {
    const rect = this.canvas.getBoundingClientRect();
    const w = rect.width;
    const h = rect.height;
    if (w < 10 || h < 10) return;

    const ctx = this.ctx;
    ctx.clearRect(0, 0, w, h);

    const byId = new Map(this.simNodes.map((n) => [n.id, n]));
    const focusId = this.hoveredId || this.selectedId;
    const neighbors = new Set<string>();
    if (focusId) {
      neighbors.add(focusId);
      for (const e of this.visibleEdges) {
        if (e.source === focusId) neighbors.add(e.target);
        if (e.target === focusId) neighbors.add(e.source);
      }
    }

    const borderCol = cssVar('--border-strong', '#cfcdc3');
    const accentCol = cssVar('--accent', '#0f766e');
    const okCol = cssVar('--ok', '#15803d');
    const inkCol = cssVar('--ink', '#17191c');
    const surfaceCol = cssVar('--surface', '#ffffff');

    for (const e of this.visibleEdges) {
      const a = byId.get(e.source);
      const b = byId.get(e.target);
      if (!a || !b) continue;
      const hi = focusId && (e.source === focusId || e.target === focusId);
      const isSub = e.relation === 'subdomain';
      ctx.save();
      if (isSub) ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.strokeStyle = hi ? (isSub ? okCol : accentCol) : borderCol;
      ctx.globalAlpha = focusId ? (hi ? 0.88 : 0.14) : 0.42;
      ctx.lineWidth = hi ? 1.8 : 1;
      ctx.stroke();
      ctx.restore();

      if (hi && !isSub) {
        const angle = Math.atan2(b.y - a.y, b.x - a.x);
        const ax = b.x - Math.cos(angle) * (b.r + 5);
        const ay = b.y - Math.sin(angle) * (b.r + 5);
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(ax - Math.cos(angle - 0.45) * 7, ay - Math.sin(angle - 0.45) * 7);
        ctx.lineTo(ax - Math.cos(angle + 0.45) * 7, ay - Math.sin(angle + 0.45) * 7);
        ctx.closePath();
        ctx.fillStyle = accentCol;
        ctx.fill();
      }
    }

    ctx.globalAlpha = 1;
    for (const n of this.simNodes) {
      const dim = focusId && !neighbors.has(n.id);
      const isMatch = this.searchQuery && n.id.toLowerCase().includes(this.searchQuery);
      const isSelected = n.id === this.selectedId;

      ctx.globalAlpha = dim ? 0.22 : 1;
      ctx.beginPath();
      ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
      ctx.fillStyle = this.nodeColor(n);
      ctx.fill();

      ctx.lineWidth = isSelected || isMatch ? 2.8 : 1.5;
      ctx.strokeStyle = isSelected || isMatch ? inkCol : surfaceCol;
      ctx.stroke();

      if (isSelected || n.id === this.hoveredId || isMatch || (!n.is_subdomain && (!focusId || neighbors.has(n.id)))) {
        ctx.font = `${isSelected ? '600' : '500'} 11px "IBM Plex Mono", monospace`;
        ctx.fillStyle = inkCol;
        ctx.textAlign = 'center';
        ctx.fillText(n.id, n.x, n.y + n.r + 13);
      }
    }
    ctx.globalAlpha = 1;
  }

  private hitTest(clientX: number, clientY: number) {
    const rect = this.canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    for (let i = this.simNodes.length - 1; i >= 0; i--) {
      const n = this.simNodes[i];
      if (Math.hypot(n.x - x, n.y - y) <= n.r + 5) return { node: n, x, y };
    }
    return { node: null, x, y };
  }

  private bindEvents(): void {
    this.canvas.addEventListener('pointerdown', (e) => {
      const { node } = this.hitTest(e.clientX, e.clientY);
      if (node) {
        this.draggingId = node.id;
        this.selectedId = node.id;
        this.canvas.setPointerCapture(e.pointerId);
        this.renderSidePanel();
        this.draw();
      }
    });

    this.canvas.addEventListener('pointermove', (e) => {
      const { node, x, y } = this.hitTest(e.clientX, e.clientY);
      if (this.draggingId) {
        const dragged = this.simNodes.find((n) => n.id === this.draggingId);
        if (dragged) {
          dragged.x = x;
          dragged.y = y;
          cancelAnimationFrame(this.animFrame);
          this.animFrame = requestAnimationFrame(() => this.draw());
        }
        return;
      }
      const nextHover = node ? node.id : null;
      if (nextHover !== this.hoveredId) {
        this.hoveredId = nextHover;
        this.canvas.style.cursor = nextHover ? 'pointer' : 'grab';
        this.draw();
      }
    });

    this.canvas.addEventListener('pointerup', (e) => {
      if (this.draggingId) {
        this.draggingId = null;
        try { this.canvas.releasePointerCapture(e.pointerId); } catch {}
      }
    });

    window.addEventListener('resize', () => this.resizeAndDraw());
  }

  private renderSidePanel(): void {
    const side = document.getElementById('graph-side-content');
    if (!side) return;
    side.replaceChildren();

    const node = this.simNodes.find((n) => n.id === this.selectedId);
    if (!node) {
      side.appendChild(el('p', 'card-desc', 'Toca cualquier punto del mapa para ver sus subdominios y enlaces.'));
      return;
    }

    const head = el('div');
    head.appendChild(el('h3', 'mono', node.id));
    head.appendChild(el('p', 'card-desc', node.is_subdomain ? 'Subdominio interno' : node.sector));
    side.appendChild(head);

    if (this.siteMap.has(node.id)) {
      const btn = el('button', 'btn btn-primary', 'Ver historial y detalle');
      btn.type = 'button';
      btn.addEventListener('click', () => this.onInspectSite(node.id));
      side.appendChild(btn);
    }

    const subChildren = this.visibleEdges.filter((e) => e.source === node.id && e.relation === 'subdomain').map((e) => e.target);
    const parentDom = this.visibleEdges.filter((e) => e.target === node.id && e.relation === 'subdomain').map((e) => e.source);
    const outbound = this.visibleEdges.filter((e) => e.source === node.id && e.relation !== 'subdomain').map((e) => e.target);
    const inbound = this.visibleEdges.filter((e) => e.target === node.id && e.relation !== 'subdomain').map((e) => e.source);

    const buildList = (title: string, items: string[], tagLabel: string) => {
      if (!items.length) return;
      const sec = el('div');
      sec.appendChild(el('div', 'kv-label', `${title} (${items.length})`));
      const list = el('div', 'link-pill-list');
      for (const target of items) {
        const itemBtn = el('button', 'link-pill-btn');
        itemBtn.type = 'button';
        itemBtn.append(el('span', '', target), el('span', 'kv-label', tagLabel));
        itemBtn.addEventListener('click', () => {
          this.selectedId = target;
          this.renderSidePanel();
          this.draw();
        });
        list.appendChild(itemBtn);
      }
      sec.appendChild(list);
      side.appendChild(sec);
    };

    buildList('Pertenece a', parentDom, 'Padre');
    buildList('Subdominios', subChildren, 'Sub');
    buildList('Conecta con', outbound, '→');
    buildList('Recibe enlaces de', inbound, '←');
  }
}

export async function initObservatory(dataUrl: string): Promise<void> {
  let payload: ObservatoryPayload;
  try {
    const resp = await fetch(dataUrl, { cache: 'no-store' });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const parsed = (await resp.json()) as ObservatoryPayload;
    if (!parsed || !Array.isArray(parsed.sites) || parsed.sites.length === 0) {
      payload = buildSampleObservatory();
    } else {
      payload = parsed;
    }
  } catch {
    payload = buildSampleObservatory();
  }

  const siteMap = new Map<string, SiteRecord>(payload.sites.map((s) => [s.domain, s]));

  // Register every subdomain as a first-class profile so it has its own ficha everywhere
  for (const parent of payload.sites) {
    for (const sub of parent.subdomains || []) {
      if (siteMap.has(sub.host)) continue;
      const country = sub.country || parent.country || 'Bolivia';
      const isBo = sub.is_hosted_in_bolivia ?? country.toLowerCase().includes('bolivia');
      const isDown = sub.status === 'down';
      const defaultUptime: UptimeDay[] =
        sub.uptime_history && sub.uptime_history.length > 0
          ? sub.uptime_history
          : (parent.uptime_history || []).map((d, idx, arr) =>
              isDown && idx === arr.length - 1
                ? { ...d, status: 'down', failures: d.checks || 4 }
                : { ...d, status: 'up', failures: 0 }
            );
      const defaultOutages: OutageIncident[] =
        sub.outage_history && sub.outage_history.length > 0
          ? sub.outage_history
          : isDown
            ? [
                {
                  started_at: parent.down_since || payload.generated_at,
                  ended_at: null,
                  duration_minutes: null,
                  http_status: sub.http_status || 503,
                  reason: 'Servicio del subdominio sin respuesta',
                },
              ]
            : [];

      const subRecord: SiteRecord = {
        domain: sub.host,
        parent_domain: parent.domain,
        sector: parent.sector,
        status: sub.status === 'down' ? 'down' : 'up',
        http_status: sub.http_status ?? (isDown ? 503 : 200),
        ping_ms: sub.ping_ms ?? (isDown ? -1 : isBo ? Math.max(18, (parent.ping_ms > 0 ? parent.ping_ms : 32) + 4) : 118),
        final_url: `https://${sub.host}/`,
        title: sub.role || `Portal interno de ${parent.domain}`,
        server: (sub.technologies || []).find((t) => t === 'Nginx' || t === 'Apache' || t === 'Cloudflare') || parent.server,
        ip: sub.ip || parent.ip,
        asn: sub.asn || parent.asn,
        isp: sub.org || (isBo ? parent.org : 'Nube internacional'),
        org: sub.org || (isBo ? parent.org : 'Cloudflare / Nube exterior'),
        country,
        is_hosted_in_bolivia: isBo,
        traceroute_hops: [],
        tls_cert_valid: sub.tls_cert_valid ?? (!isDown && parent.tls_cert_valid),
        tls_version: sub.tls_version || parent.tls_version || 'TLS 1.3',
        tls_cipher: parent.tls_cipher || 'AES-256',
        tls_days_to_expiry: parent.tls_days_to_expiry,
        ssl_expiry: sub.ssl_expiry || parent.ssl_expiry,
        ssl_issuer: sub.ssl_issuer || parent.ssl_issuer,
        technologies: sub.technologies || [],
        external_domains: sub.connects_to || [parent.domain],
        subdomains: [],
        uptime_history: defaultUptime,
        outage_history: defaultOutages,
        dns_has_spf: parent.dns_has_spf,
        dns_has_dmarc: parent.dns_has_dmarc,
        dns_has_caa: parent.dns_has_caa,
        dns_has_dnssec: parent.dns_has_dnssec,
        wb_total_snapshots: sub.wb_total_snapshots ?? Math.max(12, Math.round((parent.wb_total_snapshots || 0) * 0.25)),
        wb_latest_archive_url:
          sub.wb_latest_archive_url || `https://web.archive.org/web/*/${sub.host}`,
        consecutive_failures: isDown ? 3 : 0,
        down_since: isDown ? parent.down_since || payload.generated_at : null,
        last_up_at: parent.last_up_at,
        last_checked_at: parent.last_checked_at,
        last_changed_at: parent.last_changed_at,
        change_count: 0,
        last_archived_at: parent.last_archived_at,
        last_archive_reasons: [],
      };
      siteMap.set(sub.host, subRecord);
    }
  }

  // Header status chip
  const statusChip = document.getElementById('global-status-chip');
  const statusText = document.getElementById('global-status-text');
  const genAt = document.getElementById('generated-at');
  if (genAt) genAt.textContent = fmtDate(payload.generated_at);
  if (statusChip && statusText) {
    if (payload.summary.down_sites > 0) {
      statusChip.setAttribute('data-state', 'degraded');
      statusText.textContent = `${payload.summary.down_sites} caído(s) · ${payload.summary.uptime_pct}% activos`;
    } else {
      statusChip.setAttribute('data-state', 'ok');
      statusText.textContent = `Todos activos (${payload.summary.up_sites}/${payload.summary.total_sites})`;
    }
  }

  const banner = document.getElementById('data-mode-banner');
  if (banner) banner.hidden = !payload.is_sample;

  // Site Inspector Dialog (plain-Spanish, one-word sections — works for domains AND subdomains)
  const dialog = document.getElementById('site-inspector') as HTMLDialogElement | null;
  const inspTitle = document.getElementById('inspector-domain');
  const inspSub = document.getElementById('inspector-subtitle');
  const inspBody = document.getElementById('inspector-body');
  if (dialog) setupDialogLightDismissFallback(dialog);

  function openInspector(domain: string): void {
    const s = siteMap.get(domain);
    if (!s || !dialog || !inspTitle || !inspSub || !inspBody) return;

    inspTitle.textContent = s.domain;
    const readableName = s.display_name || s.title || s.sector;
    inspSub.textContent = s.parent_domain
      ? `${readableName} · Subdominio de ${s.parent_domain}`
      : readableName;
    inspBody.replaceChildren();

    const actions = el('div', 'tag-list');
    if (s.parent_domain && siteMap.has(s.parent_domain)) {
      const parentBtn = el('button', 'btn', `← Parte de ${s.parent_domain}`);
      parentBtn.type = 'button';
      parentBtn.addEventListener('click', () => openInspector(s.parent_domain!));
      actions.appendChild(parentBtn);
    }
    actions.append(
      el('span', s.status === 'up' ? 'badge badge-ok' : 'badge badge-danger', s.status === 'up' ? 'Activo' : 'Caído'),
      el('span', s.is_hosted_in_bolivia ? 'badge badge-ok' : 'badge badge-info', s.is_hosted_in_bolivia ? 'Alojado en Bolivia' : `Alojado en ${s.country || 'Exterior'}`),
      safeLink(s.final_url || `https://${s.resolved_host || s.domain}`, 'Abrir sitio ↗', 'btn')
    );
    if (s.category_label) {
      actions.appendChild(el('span', 'badge badge-neutral', s.category_label));
    }
    if (s.resolved_host && s.resolved_host !== s.domain) {
      actions.appendChild(el('span', 'badge badge-neutral mono', `vía ${s.resolved_host}`));
    }
    if (s.wb_latest_archive_url) {
      actions.appendChild(safeLink(s.wb_latest_archive_url, 'Ver copia guardada ↗', 'btn'));
    }
    inspBody.appendChild(actions);

    // 1. HISTORIAL (30-day uptime + outage timeline)
    inspBody.appendChild(
      renderSectionBox('Historial', 'Estabilidad de los últimos 30 días y registro de caídas.', (box) => {
        const hist = s.uptime_history || [];
        box.appendChild(buildUptimeStrip(hist, true));
        const leg = el('div', 'uptime-legend');
        const upDays = hist.filter((d) => d.status === 'up').length;
        const pct = hist.length ? Math.round((upDays / hist.length) * 100) : 100;
        leg.append(el('span', '', 'Hace 30 días'), el('span', '', `${pct}% días sin caídas`), el('span', '', 'Hoy'));
        box.appendChild(leg);

        const outages: OutageIncident[] = s.outage_history || [];
        if (!outages.length) {
          box.appendChild(el('p', 'kv-label', 'Sin caídas registradas en el periodo reciente.'));
        } else {
          const list = el('div', 'outage-list');
          for (const o of outages) {
            const item = el('div', 'outage-item');
            const main = el('div', 'outage-main');
            const dot = el('span', 'outage-dot');
            dot.setAttribute('data-active', o.ended_at ? 'false' : 'true');
            const txt = el('div');
            txt.append(
              el('div', 'outage-reason', o.reason),
              el('div', 'outage-meta', `${fmtDate(o.started_at)}${o.ended_at ? ` → ${fmtDate(o.ended_at)}` : ' (sigue caído)'}`)
            );
            main.append(dot, txt);
            item.append(main, el('span', o.ended_at ? 'badge badge-neutral' : 'badge badge-danger', fmtDuration(o.duration_minutes)));
            list.appendChild(item);
          }
          box.appendChild(list);
        }
      })
    );

    // 2. SUBDOMINIOS (or sibling subdomains when inspecting a subdomain)
    if (s.parent_domain) {
      const parentSite = siteMap.get(s.parent_domain);
      const siblings = (parentSite?.subdomains || []).filter((x) => x.host !== s.domain);
      if (siblings.length) {
        inspBody.appendChild(
          renderSectionBox('Relacionados', `Otros subdominios que comparten el dominio ${s.parent_domain}.`, (box) => {
            const row = el('div', 'tag-list');
            for (const sib of siblings) {
              const p = el('button', 'sub-conn-pill', sib.host);
              p.type = 'button';
              p.addEventListener('click', () => openInspector(sib.host));
              row.appendChild(p);
            }
            box.appendChild(row);
          })
        );
      }
    } else {
      inspBody.appendChild(
        renderSectionBox('Subdominios', 'Portales internos dentro de este dominio. Toca cualquiera para abrir su ficha propia.', (box) => {
          const subs = s.subdomains || [];
          if (!subs.length) {
            box.appendChild(el('p', 'kv-label', 'No se detectaron subdominios adicionales aún.'));
            return;
          }
          const tree = el('div', 'subdomain-tree');
          for (const sub of subs) {
            const br = el('div', 'sub-branch');
            const top = el('div', 'sub-branch-top');
            const hostBtn = el('button', 'sub-conn-pill', sub.host);
            hostBtn.type = 'button';
            hostBtn.addEventListener('click', () => openInspector(sub.host));
            const rightGrp = el('div', 'tag-list');
            rightGrp.appendChild(el('span', sub.status === 'down' ? 'badge badge-danger' : 'badge badge-ok', sub.status === 'down' ? 'Caído' : 'Activo'));
            const openSubBtn = el('button', 'btn', 'Ficha →');
            openSubBtn.type = 'button';
            openSubBtn.addEventListener('click', () => openInspector(sub.host));
            rightGrp.appendChild(openSubBtn);
            top.append(hostBtn, rightGrp);
            br.appendChild(top);
            br.appendChild(el('div', 'sub-branch-meta', `${sub.role}${sub.country ? ` · ${sub.country}` : ''}`));
            if (sub.technologies && sub.technologies.length) {
              const techRow = el('div', 'tag-list');
              for (const t of sub.technologies) techRow.appendChild(el('span', 'tag', t));
              br.appendChild(techRow);
            }
            if (sub.connects_to && sub.connects_to.length) {
              const conns = el('div', 'sub-connections');
              conns.appendChild(el('span', '', 'Conecta con:'));
              for (const c of sub.connects_to) {
                const pill = el('button', 'sub-conn-pill', c);
                pill.type = 'button';
                pill.addEventListener('click', () => {
                  if (siteMap.has(c)) openInspector(c);
                });
                conns.appendChild(pill);
              }
              br.appendChild(conns);
            }
            tree.appendChild(br);
          }
          box.appendChild(tree);
        })
      );
    }

    // 3. RECORRIDO (Where it lives & how traffic travels)
    inspBody.appendChild(
      renderSectionBox('Recorrido', 'Dónde está guardado el sitio y por qué redes pasa hasta llegar a ti.', (box) => {
        const kvRows: [string, string][] = [
          ['País', s.country || 'Desconocido'],
          ['Proveedor', s.org || s.isp || '—'],
          ['Dirección', s.ip || '—'],
          ['Tiempo de respuesta', s.ping_ms >= 0 ? `${s.ping_ms} ms` : 'Sin respuesta'],
        ];
        if (s.resolved_host && s.resolved_host !== s.domain) {
          kvRows.unshift(['Host web activo', s.resolved_host]);
        }
        box.appendChild(buildKvGrid(kvRows));
        renderHopList(box, defaultHopsForSite(s));
      })
    );

    // 4. SEGURIDAD
    inspBody.appendChild(
      renderSectionBox('Seguridad', 'Candado de conexión segura y protección contra suplantación de correo.', (box) => {
        box.appendChild(
          buildKvGrid([
            ['Candado', s.tls_cert_valid ? `Válido (${s.tls_version || 'HTTPS'})` : 'Vencido o inválido'],
            ['Emitido por', s.ssl_issuer || '—'],
            ['Vence', s.ssl_expiry || '—'],
            ['Correo protegido', s.dns_has_spf && s.dns_has_dmarc ? 'Sí (completo)' : s.dns_has_spf ? 'Parcial' : 'No configurado'],
          ])
        );
      })
    );

    // 5. CONTENIDO & CONEXIONES
    inspBody.appendChild(
      renderSectionBox('Contenido', 'Herramientas usadas para construir el sitio y sitios con los que enlaza.', (box) => {
        const techWrap = el('div', 'tag-list');
        for (const t of s.technologies) techWrap.appendChild(el('span', 'tag', t));
        if (!s.technologies.length) techWrap.appendChild(el('span', 'kv-label', 'Sin herramientas detectadas.'));
        box.appendChild(techWrap);

        if (s.external_domains.length) {
          box.appendChild(el('div', 'kv-label', 'Enlaza hacia:'));
          const ext = el('div', 'tag-list');
          for (const d of s.external_domains.slice(0, 12)) {
            if (siteMap.has(d)) {
              const btn = el('button', 'sub-conn-pill', d);
              btn.type = 'button';
              btn.addEventListener('click', () => openInspector(d));
              ext.appendChild(btn);
            } else {
              ext.appendChild(el('span', 'tag mono', d));
            }
          }
          box.appendChild(ext);
        }
      })
    );

    // 6. COPIAS
    inspBody.appendChild(
      renderSectionBox('Copias', 'Respaldos históricos en Internet Archive y cambios detectados.', (box) => {
        box.appendChild(
          buildKvGrid([
            ['Copias guardadas', String(s.wb_total_snapshots || 0)],
            ['Cambios detectados', String(s.change_count || 0)],
            ['Último cambio', fmtDate(s.last_changed_at)],
            ['Última copia', fmtDate(s.last_archived_at)],
          ])
        );
      })
    );

    dialog.showModal();
  }

  // 1. ESTADO
  function renderKpis(): void {
    const grid = document.getElementById('kpi-grid');
    if (!grid) return;
    grid.replaceChildren();
    const sm = payload.summary;
    const totalSubs = payload.sites.reduce((acc, s) => acc + (s.subdomains?.length || 0), 0);
    const cards = [
      { label: 'Activos', value: `${sm.up_sites}/${sm.total_sites}`, sub: `${sm.uptime_pct}% funcionando hoy`, tone: 'ok' },
      { label: 'Caídos', value: sm.down_sites, sub: sm.down_sites > 0 ? 'Sin respuesta ahora' : 'Ninguna caída activa', tone: sm.down_sites > 0 ? 'danger' : 'ok' },
      { label: 'Subdominios', value: totalSubs, sub: 'Portales internos detectados', tone: '' },
      { label: 'En Bolivia', value: `${sm.hosted_in_bolivia_pct ?? 0}%`, sub: `${sm.hosted_in_bolivia} sitios en red local`, tone: 'accent' },
      { label: 'Seguros', value: `${sm.valid_tls_pct}%`, sub: `${sm.valid_tls_sites} con candado válido`, tone: '' },
      { label: 'Archivados', value: `${sm.archived_pct}%`, sub: `${sm.archived_sites} con copia histórica`, tone: '' },
    ];
    for (const c of cards) {
      const card = el('article', 'kpi-card');
      const val = el('p', 'kpi-value', c.value);
      if (c.tone) val.setAttribute('data-tone', c.tone);
      card.append(el('p', 'kpi-label', c.label), val, el('p', 'kpi-sub', c.sub));
      grid.appendChild(card);
    }
  }

  function renderDownIncidents(): void {
    const tbody = document.getElementById('down-tbody');
    const badge = document.getElementById('down-count-badge');
    const card = document.getElementById('incidents-card');
    if (!tbody || !badge) return;
    const downs = payload.down_sites || [];
    badge.textContent = `${downs.length} caído${downs.length === 1 ? '' : 's'}`;
    if (card) card.classList.toggle('card-incident', downs.length > 0);
    tbody.replaceChildren();

    if (!downs.length) {
      const tr = el('tr');
      const td = el('td', 'empty-state', 'Todos los sitios están funcionando con normalidad.');
      td.colSpan = 5;
      tr.appendChild(td);
      tbody.appendChild(tr);
      return;
    }

    for (const s of downs) {
      const tr = el('tr');
      tr.dataset.clickable = 'true';
      tr.addEventListener('click', (e) => {
        if ((e.target as HTMLElement).closest('a, button')) return;
        openInspector(s.domain);
      });

      const th = el('th');
      th.scope = 'row';
      const domRow = el('div', 'site-domain-line');
      domRow.appendChild(el('span', 'site-cell-domain mono', s.domain));
      if (s.category_label) {
        domRow.appendChild(el('span', 'site-cat-pill', s.category_label));
      }
      th.append(domRow, el('div', 'site-cell-title', s.display_name || s.title || s.sector));

      const tdReason = el('td', '', plainReason(s));
      const tdSince = el('td', '', fmtDate(s.down_since));

      const tdWb = el('td');
      tdWb.appendChild(
        s.wb_latest_archive_url
          ? safeLink(s.wb_latest_archive_url, `Ver copia (${s.wb_total_snapshots}) ↗`)
          : el('span', 'kv-label', 'Sin copia')
      );

      const tdAct = el('td');
      const btn = el('button', 'btn', 'Historial');
      btn.type = 'button';
      btn.addEventListener('click', () => openInspector(s.domain));
      tdAct.appendChild(btn);

      tr.append(th, tdReason, tdSince, tdWb, tdAct);
      tbody.appendChild(tr);
    }
  }

  function setupCatalogFilters(): void {
    const chipsWrap = document.getElementById('category-chips');
    const searchEl = document.getElementById('search-input') as HTMLInputElement | null;
    const statusEl = document.getElementById('status-filter') as HTMLSelectElement | null;
    const sectorEl = document.getElementById('sector-filter') as HTMLSelectElement | null;
    const hostingEl = document.getElementById('hosting-filter') as HTMLSelectElement | null;
    const countEl = document.getElementById('catalog-count');
    const tbody = document.getElementById('catalog-tbody');
    if (!searchEl || !statusEl || !sectorEl || !hostingEl || !tbody) return;

    let activeCategory = 'all';

    // Build category quick-filter chips (Todos, Destacados, Servicios estatales, Universidades, Medios, ...)
    const featuredCount = payload.sites.filter((s) => s.featured).length;
    const rawCats = payload.categories || [];
    const chipDefs: { id: string; label: string; count: number }[] = [
      { id: 'all', label: 'Todos', count: payload.sites.length },
    ];
    if (featuredCount > 0) {
      chipDefs.push({ id: '__featured__', label: 'Destacados', count: featuredCount });
    }
    for (const c of rawCats) {
      chipDefs.push({ id: c.id, label: c.label, count: c.count });
    }

    const chipButtons: HTMLButtonElement[] = [];
    if (chipsWrap) {
      chipsWrap.replaceChildren();
      for (const ch of chipDefs) {
        const b = el('button', 'btn btn-chip', `${ch.label} (${ch.count})`);
        b.type = 'button';
        b.dataset.catId = ch.id;
        b.setAttribute('aria-pressed', ch.id === activeCategory ? 'true' : 'false');
        b.addEventListener('click', () => {
          activeCategory = ch.id;
          for (const other of chipButtons) {
            other.setAttribute('aria-pressed', other.dataset.catId === activeCategory ? 'true' : 'false');
          }
          renderRows();
        });
        chipButtons.push(b);
        chipsWrap.appendChild(b);
      }
    }

    for (const sec of payload.sectors) {
      const opt = el('option', '', `${sec.sector} (${sec.count})`);
      opt.value = sec.sector;
      sectorEl.appendChild(opt);
    }

    function renderRows(): void {
      if (!searchEl || !statusEl || !sectorEl || !hostingEl || !tbody) return;
      const q = searchEl.value.trim().toLowerCase();
      const st = statusEl.value;
      const sec = sectorEl.value;
      const hostMode = hostingEl.value;

      const filtered = payload.sites.filter((s) => {
        if (activeCategory === '__featured__' && !s.featured) return false;
        if (activeCategory !== 'all' && activeCategory !== '__featured__' && s.category_id !== activeCategory) {
          return false;
        }
        if (q) {
          const subStr = (s.subdomains || []).map((x) => x.host).join(' ');
          const hay = `${s.domain} ${s.resolved_host || ''} ${s.display_name || ''} ${s.category_label || ''} ${s.title} ${s.org} ${s.country} ${s.technologies.join(' ')} ${subStr}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        if (st === 'up' && s.status !== 'up') return false;
        if (st === 'down' && s.status !== 'down') return false;
        if (st === 'tls_invalid' && s.tls_cert_valid) return false;
        if (st === 'no_archive' && (s.wb_total_snapshots > 0 || s.last_archived_at)) return false;
        if (sec !== 'all' && s.sector !== sec) return false;
        if (hostMode === 'bo' && !s.is_hosted_in_bolivia) return false;
        if (hostMode === 'ext' && s.is_hosted_in_bolivia) return false;
        return true;
      });

      // Keep featured/whitelisted portals first in priority order
      filtered.sort((a, b) => {
        const fa = a.featured ? 0 : 1;
        const fb = b.featured ? 0 : 1;
        if (fa !== fb) return fa - fb;
        const pa = a.priority ?? 9999;
        const pb = b.priority ?? 9999;
        if (pa !== pb) return pa - pb;
        return a.domain.localeCompare(b.domain);
      });

      if (countEl) countEl.textContent = `${filtered.length} sitio${filtered.length === 1 ? '' : 's'}`;
      tbody.replaceChildren();

      if (!filtered.length) {
        const tr = el('tr');
        const td = el('td', 'empty-state', 'Ningún sitio coincide con los filtros.');
        td.colSpan = 6;
        tr.appendChild(td);
        tbody.appendChild(tr);
        return;
      }

      for (const s of filtered) {
        const tr = el('tr');
        tr.dataset.clickable = 'true';
        tr.addEventListener('click', (e) => {
          if ((e.target as HTMLElement).closest('a, button')) return;
          openInspector(s.domain);
        });

        const th = el('th');
        th.scope = 'row';
        const domLine = el('div', 'site-domain-line');
        domLine.appendChild(el('span', 'site-cell-domain mono', s.domain));
        if (s.category_label) {
          domLine.appendChild(el('span', 'site-cat-pill', s.category_label));
        }
        if (s.resolved_host && s.resolved_host !== s.domain) {
          domLine.appendChild(el('span', 'site-via-pill mono', `vía ${s.resolved_host}`));
        }
        th.append(domLine, el('div', 'site-cell-title', s.display_name || s.title || s.sector));

        const tdSt = el('td');
        tdSt.appendChild(el('span', s.status === 'up' ? 'badge badge-ok' : 'badge badge-danger', s.status === 'up' ? 'Activo' : 'Caído'));

        const tdHist = el('td');
        tdHist.appendChild(buildUptimeStrip(s.uptime_history || [], false));

        const subCount = (s.subdomains || []).length;
        const tdSub = el('td', 'mono', subCount ? `${subCount} interno${subCount === 1 ? '' : 's'}` : '—');

        const tdLoc = el('td');
        tdLoc.append(el('div', '', s.country || '—'), el('div', 'kv-label', s.org || '—'));

        const tdAct = el('td');
        const btn = el('button', 'btn', 'Abrir');
        btn.type = 'button';
        btn.addEventListener('click', () => openInspector(s.domain));
        tdAct.appendChild(btn);

        tr.append(th, tdSt, tdHist, tdSub, tdLoc, tdAct);
        tbody.appendChild(tr);
      }
    }

    searchEl.addEventListener('input', renderRows);
    statusEl.addEventListener('change', renderRows);
    sectorEl.addEventListener('change', renderRows);
    hostingEl.addEventListener('change', renderRows);
    renderRows();
  }

  // 2. RECORRIDO
  function renderNetworkView(): void {
    const pipeline = document.getElementById('osi-pipeline');
    if (pipeline) {
      pipeline.replaceChildren();
      const sm = payload.summary;
      const boPings = payload.sites.filter((s) => s.is_hosted_in_bolivia && s.ping_ms > 0).map((s) => s.ping_ms);
      const extPings = payload.sites.filter((s) => !s.is_hosted_in_bolivia && s.ping_ms > 0).map((s) => s.ping_ms);
      const avgBo = boPings.length ? Math.round(boPings.reduce((a, b) => a + b, 0) / boPings.length) : 0;
      const avgExt = extPings.length ? Math.round(extPings.reduce((a, b) => a + b, 0) / extPings.length) : 0;

      const stages = [
        {
          code: 'Paso 1 · Lugar',
          title: 'Dónde está guardado',
          metric: `${sm.hosted_in_bolivia_pct ?? 0}% en Bolivia`,
          note: `${sm.hosted_in_bolivia} sitios en servidores bolivianos y ${sm.total_sites - sm.hosted_in_bolivia} en el exterior.`,
        },
        {
          code: 'Paso 2 · Camino',
          title: 'Por dónde viaja',
          metric: avgBo && avgExt ? `${avgBo} ms local · ${avgExt} ms fuera` : `${payload.asns.length} redes`,
          note: 'Los sitios locales responden directo dentro del país; los externos pasan por Estados Unidos o Brasil.',
        },
        {
          code: 'Paso 3 · Seguridad',
          title: 'Candado y acceso',
          metric: `${sm.valid_tls_pct}% con candado`,
          note: `${sm.up_sites} de ${sm.total_sites} sitios responden con conexión estable.`,
        },
        {
          code: 'Paso 4 · Contenido',
          title: 'Lo que ves',
          metric: `${payload.top_technologies.length} herramientas`,
          note: 'Programas, servicios externos y enlaces que forman la página en tu navegador.',
        },
      ];

      for (const st of stages) {
        const box = el('article', 'osi-stage');
        box.append(
          el('span', 'osi-stage-code', st.code),
          el('h3', 'osi-stage-title', st.title),
          el('div', 'osi-stage-metric', st.metric),
          el('p', 'osi-stage-note', st.note)
        );
        pipeline.appendChild(box);
      }
    }

    const countryBox = document.getElementById('countries-bars');
    if (countryBox) {
      countryBox.replaceChildren();
      const maxC = Math.max(...payload.countries.map((c) => c.count), 1);
      for (const c of payload.countries) {
        const row = el('div', 'bar-row');
        const meta = el('div', 'bar-meta');
        meta.append(el('span', '', c.country), el('span', 'mono', `${c.count} sitios`));
        const track = el('div', 'bar-track');
        const fill = el('div', 'bar-fill');
        fill.style.width = `${Math.max(5, Math.round((c.count / maxC) * 100))}%`;
        fill.setAttribute('data-tone', c.is_bolivia ? 'ok' : 'info');
        track.appendChild(fill);
        row.append(meta, track);
        countryBox.appendChild(row);
      }
    }

    const asnBox = document.getElementById('asns-bars');
    if (asnBox) {
      asnBox.replaceChildren();
      const maxA = Math.max(...payload.asns.map((a) => a.count), 1);
      for (const a of payload.asns) {
        const row = el('div', 'bar-row');
        const meta = el('div', 'bar-meta');
        meta.append(el('span', '', a.org), el('span', 'mono', `${a.count} · ${a.country}`));
        const track = el('div', 'bar-track');
        const fill = el('div', 'bar-fill');
        fill.style.width = `${Math.max(5, Math.round((a.count / maxA) * 100))}%`;
        fill.setAttribute('data-tone', a.is_bolivia ? 'ok' : 'info');
        track.appendChild(fill);
        row.append(meta, track);
        asnBox.appendChild(row);
      }
    }

    const traceSel = document.getElementById('trace-site-select') as HTMLSelectElement | null;
    const traceOut = document.getElementById('trace-visualizer');
    if (traceSel && traceOut) {
      traceSel.replaceChildren();
      for (const s of payload.sites) {
        const opt = el('option', '', `${s.domain} — ${s.country || '—'}`);
        opt.value = s.domain;
        traceSel.appendChild(opt);
      }
      if (siteMap.has('lapaz.bo')) traceSel.value = 'lapaz.bo';

      const renderTrace = () => {
        const s = siteMap.get(traceSel.value) || payload.sites[0];
        if (!s) return;
        traceOut.replaceChildren();
        const top = el('div', 'card-header');
        const info = el('div');
        info.append(
          el('h3', 'card-title mono', s.domain),
          el('p', 'card-desc', `${s.org || 'Proveedor'} · ${s.country || 'País desconocido'} · ${s.is_hosted_in_bolivia ? 'Conexión directa dentro de Bolivia' : 'Sale al exterior antes de responder'}`)
        );
        const btn = el('button', 'btn btn-primary', 'Ver historial y detalle');
        btn.type = 'button';
        btn.addEventListener('click', () => openInspector(s.domain));
        top.append(info, btn);
        traceOut.appendChild(top);
        renderHopList(traceOut, defaultHopsForSite(s));
      };

      traceSel.addEventListener('change', renderTrace);
      renderTrace();
    }
  }

  // 3. SUBDOMINIOS
  function renderSubdomainsView(): void {
    const grid = document.getElementById('subdomains-grid');
    const searchEl = document.getElementById('subdomain-search') as HTMLInputElement | null;
    if (!grid) return;

    function drawSubdomains(): void {
      if (!grid) return;
      const q = (searchEl?.value || '').trim().toLowerCase();
      grid.replaceChildren();

      const matchingParents = payload.sites.filter((s) => {
        const subs = s.subdomains || [];
        if (!subs.length) return false;
        if (!q) return true;
        const hay = `${s.domain} ${s.title} ${subs
          .map((x) => `${x.host} ${x.role} ${(x.technologies || []).join(' ')} ${(x.connects_to || []).join(' ')}`)
          .join(' ')}`.toLowerCase();
        return hay.includes(q);
      });

      if (!matchingParents.length) {
        grid.appendChild(el('p', 'empty-state', 'No se encontraron subdominios para esa búsqueda.'));
        return;
      }

      for (const s of matchingParents) {
        const card = el('article', 'subdomain-domain-card');
        const head = el('div', 'subdomain-parent-head');
        const left = el('div');
        left.append(
          el('div', 'site-cell-domain mono', s.domain),
          el('div', 'kv-label', `${s.title} · ${s.subdomains.length} subdominio(s)`)
        );
        const btn = el('button', 'btn', 'Ver detalle');
        btn.type = 'button';
        btn.addEventListener('click', () => openInspector(s.domain));
        head.append(left, btn);
        card.appendChild(head);

        const tree = el('div', 'subdomain-tree');
        for (const sub of s.subdomains) {
          const br = el('div', 'sub-branch');
          br.style.cursor = 'pointer';
          br.addEventListener('click', (e) => {
            if ((e.target as HTMLElement).closest('button, a')) return;
            openInspector(sub.host);
          });
          const top = el('div', 'sub-branch-top');
          const hostBtn = el('button', 'sub-conn-pill', sub.host);
          hostBtn.type = 'button';
          hostBtn.addEventListener('click', () => openInspector(sub.host));
          const rightGrp = el('div', 'tag-list');
          rightGrp.appendChild(
            el('span', sub.status === 'down' ? 'badge badge-danger' : 'badge badge-ok', sub.status === 'down' ? 'Caído' : 'Activo')
          );
          const subFichaBtn = el('button', 'btn', 'Ficha');
          subFichaBtn.type = 'button';
          subFichaBtn.addEventListener('click', () => openInspector(sub.host));
          rightGrp.appendChild(subFichaBtn);
          top.append(hostBtn, rightGrp);
          br.appendChild(top);
          br.appendChild(el('div', 'sub-branch-meta', `${sub.role}${sub.country ? ` · ${sub.country}` : ''}`));

          if (sub.technologies && sub.technologies.length) {
            const techRow = el('div', 'tag-list');
            for (const t of sub.technologies) techRow.appendChild(el('span', 'tag', t));
            br.appendChild(techRow);
          }

          if (sub.connects_to && sub.connects_to.length) {
            const conns = el('div', 'sub-connections');
            conns.appendChild(el('span', '', 'Conecta con:'));
            for (const target of sub.connects_to) {
              const pill = el('button', 'sub-conn-pill', target);
              pill.type = 'button';
              pill.addEventListener('click', () => {
                if (siteMap.has(target)) openInspector(target);
              });
              conns.appendChild(pill);
            }
            br.appendChild(conns);
          }
          tree.appendChild(br);
        }

        card.appendChild(tree);
        grid.appendChild(card);
      }
    }

    searchEl?.addEventListener('input', drawSubdomains);
    drawSubdomains();
  }

  // 4. TECNOLOGÍA
  function renderTechView(): void {
    const techList = document.getElementById('tech-interactive-bars');
    const techSitesBox = document.getElementById('tech-sites-list');
    const techSitesHeading = document.getElementById('tech-sites-heading');
    if (techList && techSitesBox && techSitesHeading) {
      let selectedTech = payload.top_technologies[0]?.name || '';

      const renderTechList = () => {
        techList.replaceChildren();
        const maxT = Math.max(...payload.top_technologies.map((t) => t.count), 1);
        for (const t of payload.top_technologies) {
          const btn = el('button', 'bar-row bar-row-btn');
          btn.type = 'button';
          btn.setAttribute('aria-pressed', t.name === selectedTech ? 'true' : 'false');
          const meta = el('div', 'bar-meta');
          meta.append(el('span', '', t.name), el('span', 'mono', `${t.count} sitio(s)`));
          const track = el('div', 'bar-track');
          const fill = el('div', 'bar-fill');
          fill.style.width = `${Math.max(5, Math.round((t.count / maxT) * 100))}%`;
          fill.setAttribute('data-tone', 'warn');
          track.appendChild(fill);
          btn.append(meta, track);
          btn.addEventListener('click', () => {
            selectedTech = t.name;
            renderTechList();
            renderSitesForTech();
          });
          techList.appendChild(btn);
        }
      };

      const renderSitesForTech = () => {
        techSitesHeading.textContent = selectedTech ? `${selectedTech}` : 'Sitios';
        techSitesBox.replaceChildren();
        const rows: { host: string; parent: string; isSub: boolean; status: string; country: string }[] = [];
        for (const s of payload.sites) {
          if (s.technologies.includes(selectedTech)) {
            rows.push({ host: s.domain, parent: s.domain, isSub: false, status: s.status, country: s.country || '—' });
          }
          for (const sub of s.subdomains || []) {
            if ((sub.technologies || []).includes(selectedTech)) {
              rows.push({ host: sub.host, parent: s.domain, isSub: true, status: sub.status, country: sub.country || s.country || '—' });
            }
          }
        }
        const tableWrap = el('div', 'table-wrap');
        const tbl = el('table', 'data-table');
        const thead = el('thead');
        const htr = el('tr');
        for (const h of ['Sitio / Subdominio', 'Estado', 'Ubicación', '']) {
          const th = el('th', '', h);
          th.scope = 'col';
          htr.appendChild(th);
        }
        thead.appendChild(htr);
        const tb = el('tbody');
        for (const r of rows) {
          const tr = el('tr');
          tr.dataset.clickable = 'true';
          tr.addEventListener('click', (e) => {
            if ((e.target as HTMLElement).closest('button, a')) return;
            openInspector(r.host);
          });
          const th = el('th');
          th.scope = 'row';
          th.appendChild(el('div', 'site-cell-domain mono', r.host));
          if (r.isSub) th.appendChild(el('div', 'kv-label', `Subdominio de ${r.parent}`));
          const tdSt = el('td');
          tdSt.appendChild(el('span', r.status === 'down' ? 'badge badge-danger' : 'badge badge-ok', r.status === 'down' ? 'Caído' : 'Activo'));
          const tdLoc = el('td', '', r.country);
          const tdBtn = el('td');
          const b = el('button', 'btn', 'Ficha');
          b.type = 'button';
          b.addEventListener('click', () => openInspector(r.host));
          tdBtn.appendChild(b);
          tr.append(th, tdSt, tdLoc, tdBtn);
          tb.appendChild(tr);
        }
        tbl.append(thead, tb);
        tableWrap.appendChild(tbl);
        techSitesBox.appendChild(tableWrap);
      };

      renderTechList();
      renderSitesForTech();
    }

    const secBody = document.getElementById('security-sector-tbody');
    if (secBody) {
      secBody.replaceChildren();
      for (const sec of payload.sectors) {
        const group = payload.sites.filter((s) => s.sector === sec.sector);
        const n = group.length || 1;
        const pct = (fn: (s: SiteRecord) => boolean) => `${Math.round((group.filter(fn).length / n) * 100)}%`;
        const tr = el('tr');
        const th = el('th', '', sec.sector);
        th.scope = 'row';
        tr.append(
          th,
          el('td', 'mono', String(group.length)),
          el('td', 'mono', pct((s) => s.tls_cert_valid)),
          el('td', 'mono', pct((s) => s.tls_version.includes('1.3'))),
          el('td', 'mono', pct((s) => s.dns_has_spf)),
          el('td', 'mono', pct((s) => s.dns_has_dmarc))
        );
        secBody.appendChild(tr);
      }
    }
  }

  // 5. CONEXIONES (Interactive Graph with Subdomains)
  let graphInstance: InteractiveWebGraph | null = null;
  const graphCanvas = document.getElementById('web-graph-canvas') as HTMLCanvasElement | null;
  if (graphCanvas) {
    graphInstance = new InteractiveWebGraph(
      graphCanvas,
      payload.web_graph.nodes,
      payload.web_graph.edges,
      siteMap,
      openInspector
    );

    const modeButtons: [string, GraphMode][] = [
      ['graph-mode-subdomains', 'subdomains'],
      ['graph-mode-bo', 'bo'],
      ['graph-mode-all', 'all'],
    ];
    for (const [id, mode] of modeButtons) {
      document.getElementById(id)?.addEventListener('click', () => {
        for (const [otherId] of modeButtons) {
          document.getElementById(otherId)?.setAttribute('aria-pressed', otherId === id ? 'true' : 'false');
        }
        graphInstance?.setMode(mode);
      });
    }

    const graphSearch = document.getElementById('graph-search') as HTMLInputElement | null;
    graphSearch?.addEventListener('input', () => {
      graphInstance?.setSearch(graphSearch.value);
    });
  }

  // 6. ARCHIVO
  function renderArchiveView(): void {
    const monthlyBox = document.getElementById('monthly-bars');
    if (monthlyBox) {
      monthlyBox.replaceChildren();
      const rows = payload.monthly_discovery || [];
      const maxM = Math.max(...rows.map((r) => r.new_domains), 1);
      for (const r of rows) {
        const row = el('div', 'bar-row');
        const meta = el('div', 'bar-meta');
        meta.append(el('span', 'mono', r.month), el('span', 'mono', `+${r.new_domains} sitios nuevos`));
        const track = el('div', 'bar-track');
        const fill = el('div', 'bar-fill');
        fill.style.width = `${Math.max(6, Math.round((r.new_domains / maxM) * 100))}%`;
        track.appendChild(fill);
        row.append(meta, track);
        monthlyBox.appendChild(row);
      }
    }

    const changesBody = document.getElementById('changes-tbody');
    if (changesBody) {
      changesBody.replaceChildren();
      const items = payload.recent_changes || [];
      if (!items.length) {
        const tr = el('tr');
        const td = el('td', 'empty-state', 'Sin cambios registrados todavía.');
        td.colSpan = 6;
        tr.appendChild(td);
        changesBody.appendChild(tr);
        return;
      }
      for (const s of items) {
        const tr = el('tr');
        const th = el('th', 'mono', s.domain);
        th.scope = 'row';
        const tdCh = el('td', '', fmtDate(s.last_changed_at));
        const tdAr = el('td', '', fmtDate(s.last_archived_at));
        const tdRe = el('td');
        const tags = el('div', 'tag-list');
        for (const r of s.last_archive_reasons) tags.appendChild(el('span', 'tag', r));
        if (!s.last_archive_reasons.length) tags.appendChild(el('span', 'kv-label', '—'));
        tdRe.appendChild(tags);
        const tdWb = el('td', 'mono');
        if (s.wb_latest_archive_url) {
          tdWb.appendChild(safeLink(s.wb_latest_archive_url, `${s.wb_total_snapshots} copias ↗`));
        } else {
          tdWb.textContent = String(s.wb_total_snapshots || 0);
        }
        const tdBtn = el('td');
        const btn = el('button', 'btn', 'Abrir');
        btn.type = 'button';
        btn.addEventListener('click', () => openInspector(s.domain));
        tdBtn.appendChild(btn);
        tr.append(th, tdCh, tdAr, tdRe, tdWb, tdBtn);
        changesBody.appendChild(tr);
      }
    }
  }

  renderKpis();
  renderDownIncidents();
  setupCatalogFilters();
  renderNetworkView();
  renderSubdomainsView();
  renderTechView();
  renderArchiveView();

  setupTabs((tabId) => {
    if (tabId === 'graph') {
      requestAnimationFrame(() => graphInstance?.resizeAndDraw());
    }
  });

  setupThemeToggle(() => {
    requestAnimationFrame(() => graphInstance?.draw());
  });
}
