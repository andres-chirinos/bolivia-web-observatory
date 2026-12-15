import {
  buildSampleObservatory,
  type GraphEdge,
  type GraphNode,
  type HopInfo,
  type ObservatoryPayload,
  type SiteRecord,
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

function cssVar(name: string, fallback: string): string {
  const val = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return val || fallback;
}

function defaultHopsForSite(s: SiteRecord): HopInfo[] {
  if (s.traceroute_hops && s.traceroute_hops.length > 0) return s.traceroute_hops;
  if (s.is_hosted_in_bolivia) {
    return [
      { hop: 1, host: 'isp-acceso.bo', ip: '190.129.x.x', asn: 'ISP Local', location: 'Bolivia (Acceso)', rtt_ms: 8, is_bolivia: true },
      { hop: 2, host: 'ixp-pit.bo', ip: '200.105.128.x', asn: 'PIT Bolivia', location: 'Intercambio Nacional', rtt_ms: 18, is_bolivia: true },
      { hop: 3, host: s.domain, ip: s.ip || '—', asn: s.asn || s.org || 'BO', location: s.country || 'Bolivia', rtt_ms: s.ping_ms > 0 ? s.ping_ms : 0, is_bolivia: true },
    ];
  }
  return [
    { hop: 1, host: 'isp-acceso.bo', ip: '190.129.x.x', asn: 'ISP Local', location: 'Bolivia (Acceso)', rtt_ms: 8, is_bolivia: true },
    { hop: 2, host: 'transit-intl', ip: '—', asn: 'Tránsito Internacional', location: 'Salida Internacional', rtt_ms: 95, is_bolivia: false },
    { hop: 3, host: s.domain, ip: s.ip || '—', asn: s.asn || s.org || 'Exterior', location: s.country || 'Exterior', rtt_ms: s.ping_ms > 0 ? s.ping_ms : 0, is_bolivia: false },
  ];
}

function setupThemeSwitcher(onThemeChange: () => void): void {
  const sel = document.getElementById('theme-select') as HTMLSelectElement | null;
  if (!sel) return;
  try {
    const saved = localStorage.getItem('bwo-theme');
    if (saved === 'light' || saved === 'dark') {
      sel.value = saved;
    } else {
      sel.value = 'system';
    }
  } catch {}

  sel.addEventListener('change', () => {
    const val = sel.value;
    if (val === 'light' || val === 'dark') {
      document.documentElement.setAttribute('data-theme', val);
      try { localStorage.setItem('bwo-theme', val); } catch {}
    } else {
      document.documentElement.removeAttribute('data-theme');
      try { localStorage.removeItem('bwo-theme'); } catch {}
    }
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
      const match = p.dataset.panel === targetId;
      if (match) {
        p.removeAttribute('hidden');
      } else {
        p.setAttribute('hidden', 'until-found');
      }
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

function renderOsiLayerCard(
  code: string,
  name: string,
  contentBuilder: (container: HTMLElement) => void
): HTMLElement {
  const card = el('section', 'osi-layer-card');
  const head = el('div', 'osi-layer-head');
  head.append(el('span', 'osi-layer-name', name), el('span', 'osi-layer-pill', code));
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
    mid.appendChild(el('div', 'hop-host', `${h.host}${h.ip && h.ip !== '—' ? ` (${h.ip})` : ''}`));
    mid.appendChild(el('div', 'hop-sub', `${h.location}${h.asn ? ` · ${h.asn}` : ''}`));
    row.appendChild(mid);

    const right = el('div');
    const rttText = h.rtt_ms > 0 ? `${h.rtt_ms} ms` : 'timeout';
    const badge = el('span', h.is_bolivia ? 'badge badge-ok' : 'badge badge-info', rttText);
    right.appendChild(badge);
    row.appendChild(right);

    list.appendChild(row);
  }
  container.appendChild(list);
}

class InteractiveWebGraph {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private allNodes: GraphNode[];
  private allEdges: GraphEdge[];
  private siteMap: Map<string, SiteRecord>;
  private onInspectSite: (domain: string) => void;

  private boOnly = false;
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

  public setBoOnly(val: boolean): void {
    this.boOnly = val;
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
    const edges = this.boOnly ? this.allEdges.filter((e) => e.internal_bo) : this.allEdges;
    const activeIds = new Set<string>();
    for (const e of edges) {
      activeIds.add(e.source);
      activeIds.add(e.target);
    }
    const nodes = this.allNodes.filter((n) => (this.boOnly ? n.is_bo && (activeIds.has(n.id) || n.is_monitored) : activeIds.has(n.id) || n.is_monitored));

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
      const ring = n.is_bo ? radius * (0.65 + (i % 3) * 0.16) : radius * 1.15;
      return {
        ...n,
        x: cx + Math.cos(angle) * ring,
        y: cy + Math.sin(angle) * ring,
        vx: 0,
        vy: 0,
        r: Math.min(18, Math.max(7, 7 + deg * 1.1)),
      };
    });

    if (this.selectedId && !this.simNodes.some((n) => n.id === this.selectedId)) {
      this.selectedId = null;
    }
    if (!this.selectedId && this.simNodes.length > 0) {
      const hub = [...this.simNodes].sort((a, b) => (b.in_degree + b.out_degree) - (a.in_degree + a.out_degree))[0];
      this.selectedId = hub.id;
    }

    this.runLayoutSteps(140);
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
      // Repulsion
      for (let i = 0; i < this.simNodes.length; i++) {
        const a = this.simNodes[i];
        for (let j = i + 1; j < this.simNodes.length; j++) {
          const b = this.simNodes[j];
          const dx = b.x - a.x || 0.5;
          const dy = b.y - a.y || 0.5;
          const distSq = dx * dx + dy * dy + 80;
          const force = 2600 / distSq;
          const fx = (dx / Math.sqrt(distSq)) * force;
          const fy = (dy / Math.sqrt(distSq)) * force;
          a.vx -= fx;
          a.vy -= fy;
          b.vx += fx;
          b.vy += fy;
        }
      }
      // Spring attraction along edges
      for (const e of this.visibleEdges) {
        const a = byId.get(e.source);
        const b = byId.get(e.target);
        if (!a || !b) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy) || 1;
        const ideal = e.internal_bo ? 95 : 135;
        const pull = (dist - ideal) * 0.012;
        const fx = (dx / dist) * pull;
        const fy = (dy / dist) * pull;
        a.vx += fx;
        a.vy += fy;
        b.vx -= fx;
        b.vy -= fy;
      }
      // Center gravity & integration
      for (const n of this.simNodes) {
        n.vx += (cx - n.x) * 0.008;
        n.vy += (cy - n.y) * 0.008;
        n.vx *= 0.82;
        n.vy *= 0.82;
        n.x = Math.max(36, Math.min(w - 36, n.x + n.vx));
        n.y = Math.max(32, Math.min(h - 32, n.y + n.vy));
      }
    }
  }

  private nodeColor(n: GraphNode): string {
    if (n.status === 'down') return cssVar('--danger', '#b91c1c');
    if (!n.is_bo) return cssVar('--ink-subtle', '#6b7688');
    if (n.sector.includes('gob.bo')) return cssVar('--accent', '#0f766e');
    if (n.sector.includes('edu.bo')) return cssVar('--info', '#1d4ed8');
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

    const borderCol = cssVar('--border-strong', '#94a3b8');
    const accentCol = cssVar('--accent', '#0f766e');
    const inkCol = cssVar('--ink', '#141a24');
    const surfaceCol = cssVar('--surface', '#ffffff');

    // Edges
    for (const e of this.visibleEdges) {
      const a = byId.get(e.source);
      const b = byId.get(e.target);
      if (!a || !b) continue;
      const isHighlighted = focusId && (e.source === focusId || e.target === focusId);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.strokeStyle = isHighlighted ? accentCol : borderCol;
      ctx.globalAlpha = focusId ? (isHighlighted ? 0.85 : 0.16) : 0.4;
      ctx.lineWidth = isHighlighted ? 1.8 : 1;
      ctx.stroke();

      // Directional arrow head when highlighted
      if (isHighlighted) {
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

    // Nodes
    for (const n of this.simNodes) {
      const dim = focusId && !neighbors.has(n.id);
      const isMatch = this.searchQuery && n.id.toLowerCase().includes(this.searchQuery);
      const isSelected = n.id === this.selectedId;

      ctx.globalAlpha = dim ? 0.25 : 1;
      ctx.beginPath();
      ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
      ctx.fillStyle = this.nodeColor(n);
      ctx.fill();

      ctx.lineWidth = isSelected || isMatch ? 3 : 1.5;
      ctx.strokeStyle = isSelected || isMatch ? inkCol : surfaceCol;
      ctx.stroke();

      // Labels for hubs, selected, hovered, or matched nodes
      if (isSelected || n.id === this.hoveredId || isMatch || n.in_degree + n.out_degree >= 3 || !focusId) {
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
      side.appendChild(el('p', 'card-desc', 'Haz clic en cualquier nodo del grafo para explorar sus enlaces entrantes y salientes.'));
      return;
    }

    const head = el('div');
    head.appendChild(el('h3', 'mono', node.id));
    head.appendChild(el('p', 'card-desc', `${node.sector} · ${node.is_bo ? 'Dominio boliviano (.bo)' : 'Dependencia externa / CDN'}`));
    side.appendChild(head);

    const metrics = el('div', 'tag-list');
    metrics.append(
      el('span', 'badge badge-info', `Entrantes: ${node.in_degree}`),
      el('span', 'badge badge-neutral', `Salientes: ${node.out_degree}`)
    );
    side.appendChild(metrics);

    if (this.siteMap.has(node.id)) {
      const btn = el('button', 'btn btn-primary', 'Abrir Inspector OSI / TCP-IP →');
      btn.type = 'button';
      btn.addEventListener('click', () => this.onInspectSite(node.id));
      side.appendChild(btn);
    }

    const outbound = this.visibleEdges.filter((e) => e.source === node.id).map((e) => e.target);
    const inbound = this.visibleEdges.filter((e) => e.target === node.id).map((e) => e.source);

    const buildList = (title: string, items: string[]) => {
      const sec = el('div');
      sec.appendChild(el('div', 'kv-label', `${title} (${items.length})`));
      if (!items.length) {
        sec.appendChild(el('p', 'card-desc', 'Ninguno registrado.'));
      } else {
        const list = el('div', 'link-pill-list');
        for (const target of items) {
          const itemBtn = el('button', 'link-pill-btn');
          itemBtn.type = 'button';
          itemBtn.append(
            el('span', '', target),
            el('span', 'kv-label', target.endsWith('.bo') ? '.bo' : '3P')
          );
          itemBtn.addEventListener('click', () => {
            this.selectedId = target;
            this.renderSidePanel();
            this.draw();
          });
          list.appendChild(itemBtn);
        }
        sec.appendChild(list);
      }
      side.appendChild(sec);
    };

    buildList('Enlaza hacia (salientes)', outbound);
    buildList('Enlazado desde (entrantes)', inbound);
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

  // Header & mode notice
  const statusChip = document.getElementById('global-status-chip');
  const statusText = document.getElementById('global-status-text');
  const genAt = document.getElementById('generated-at');
  if (genAt) genAt.textContent = fmtDate(payload.generated_at);
  if (statusChip && statusText) {
    if (payload.summary.down_sites > 0) {
      statusChip.setAttribute('data-state', 'degraded');
      statusText.textContent = `${payload.summary.down_sites} sitio(s) caído(s) · ${payload.summary.uptime_pct}% UP`;
    } else {
      statusChip.setAttribute('data-state', 'ok');
      statusText.textContent = `Todos operativos (${payload.summary.up_sites}/${payload.summary.total_sites})`;
    }
  }

  const banner = document.getElementById('data-mode-banner');
  if (banner) {
    banner.hidden = !payload.is_sample;
  }

  // Site Inspector Dialog (OSI / TCP-IP vertical stack)
  const dialog = document.getElementById('site-inspector') as HTMLDialogElement | null;
  const inspTitle = document.getElementById('inspector-domain');
  const inspSub = document.getElementById('inspector-subtitle');
  const inspBody = document.getElementById('inspector-body');
  if (dialog) setupDialogLightDismissFallback(dialog);

  function openInspector(domain: string): void {
    const s = siteMap.get(domain);
    if (!s || !dialog || !inspTitle || !inspSub || !inspBody) return;

    inspTitle.textContent = s.domain;
    inspSub.textContent = s.title || `${s.sector} · Pila completa TCP/IP · OSI`;
    inspBody.replaceChildren();

    const topActions = el('div', 'tag-list');
    topActions.append(
      el('span', s.status === 'up' ? 'badge badge-ok' : 'badge badge-danger', s.status === 'up' ? 'ESTADO: UP' : `ESTADO: DOWN (${s.consecutive_failures}×)`),
      el('span', s.is_hosted_in_bolivia ? 'badge badge-ok' : 'badge badge-info', s.is_hosted_in_bolivia ? 'Alojado en Bolivia' : `Alojado en ${s.country || 'Exterior'}`),
      safeLink(s.final_url || `https://${s.domain}`, 'Visitar sitio ↗', 'btn')
    );
    if (s.wb_latest_archive_url) {
      topActions.appendChild(safeLink(s.wb_latest_archive_url, 'Ver en Wayback ↗', 'btn'));
    }
    inspBody.appendChild(topActions);

    // L7 Application
    inspBody.appendChild(
      renderOsiLayerCard('L7 · APLICACIÓN', 'Composición Web, Tecnologías y Enlaces', (box) => {
        box.appendChild(
          buildKvGrid([
            ['URL final', safeLink(s.final_url || `https://${s.domain}`, s.final_url || `https://${s.domain}`)],
            ['Servidor HTTP', s.server || 'No declarado'],
            ['Sector', s.sector],
            ['Enlaces salientes', `${s.external_domains.length} dominios`],
          ])
        );
        const techWrap = el('div', 'tag-list');
        if (s.technologies.length) {
          for (const t of s.technologies) techWrap.appendChild(el('span', 'tag', t));
        } else {
          techWrap.appendChild(el('span', 'kv-label', 'Sin tecnologías perfiladas todavía.'));
        }
        box.appendChild(techWrap);

        if (s.external_domains.length) {
          const extLabel = el('div', 'kv-label', 'Conexiones detectadas (salientes):');
          const extTags = el('div', 'tag-list');
          for (const d of s.external_domains.slice(0, 14)) {
            extTags.appendChild(el('span', 'tag mono', d));
          }
          box.append(extLabel, extTags);
        }
      })
    );

    inspBody.appendChild(el('div', 'stack-connector', '▲ entrega HTML/TLS al navegador del usuario ▲'));

    // L5-L6 Security / TLS & DNS
    inspBody.appendChild(
      renderOsiLayerCard('L5–L6 · SEGURIDAD Y DNS', 'Cifrado TLS/SSL e Higiene DNS', (box) => {
        const expText =
          s.tls_days_to_expiry !== null && s.tls_days_to_expiry !== undefined
            ? `${s.tls_days_to_expiry} días (${s.ssl_expiry || '—'})`
            : s.ssl_expiry || '—';
        box.appendChild(
          buildKvGrid([
            ['Certificado TLS', s.tls_cert_valid ? `Válido (${s.tls_version || 'HTTPS'})` : 'Inválido / Expirado'],
            ['Emisor SSL', s.ssl_issuer || '—'],
            ['Expiración', expText],
            ['Suite de cifrado', s.tls_cipher || '—'],
            ['SPF / DMARC', `SPF: ${s.dns_has_spf ? 'Sí' : 'No'} · DMARC: ${s.dns_has_dmarc ? 'Sí' : 'No'}`],
            ['CAA / DNSSEC', `CAA: ${s.dns_has_caa ? 'Sí' : 'No'} · DNSSEC: ${s.dns_has_dnssec ? 'Sí' : 'No'}`],
          ])
        );
      })
    );

    inspBody.appendChild(el('div', 'stack-connector', '▲ handshake TCP + TLS sobre IP ▲'));

    // L4 Transport
    inspBody.appendChild(
      renderOsiLayerCard('L4 · TRANSPORTE Y DISPONIBILIDAD', 'Respuesta HTTP y Latencia', (box) => {
        box.appendChild(
          buildKvGrid([
            ['Código HTTP', s.http_status ? `HTTP ${s.http_status}` : 'Sin respuesta'],
            ['Latencia Ping', s.ping_ms >= 0 ? `${s.ping_ms} ms` : 'Sin respuesta ICMP'],
            ['Último chequeo', fmtDate(s.last_checked_at)],
            ['Caído desde', s.down_since ? fmtDate(s.down_since) : 'Operativo'],
          ])
        );
      })
    );

    inspBody.appendChild(el('div', 'stack-connector', '▲ enrutamiento BGP / saltos de red ▲'));

    // L1-L3 Network & Hosting + Hops
    inspBody.appendChild(
      renderOsiLayerCard('L1–L3 · RED, RUTA Y ALOJAMIENTO', 'Dónde está alojado y por dónde pasa', (box) => {
        box.appendChild(
          buildKvGrid([
            ['Dirección IP', s.ip || 'No resuelta'],
            ['ASN', s.asn || '—'],
            ['Proveedor / ISP', s.org || s.isp || '—'],
            ['País de alojamiento', s.country || 'Desconocido'],
          ])
        );
        box.appendChild(el('div', 'kv-label', 'Trayectoria de paquetes (Usuario → Servidor):'));
        renderHopList(box, defaultHopsForSite(s));
      })
    );

    // Historical Archive Layer
    inspBody.appendChild(
      renderOsiLayerCard('ARCHIVO · PRESERVACIÓN', 'Wayback Machine y Detección de Cambios', (box) => {
        box.appendChild(
          buildKvGrid([
            ['Capturas Wayback', String(s.wb_total_snapshots || 0)],
            ['Cambios detectados', String(s.change_count || 0)],
            ['Último cambio', fmtDate(s.last_changed_at)],
            ['Último archivado', fmtDate(s.last_archived_at)],
            ['Motivo archivado', s.last_archive_reasons.join(', ') || 'Sin envíos recientes'],
          ])
        );
      })
    );

    dialog.showModal();
  }

  // 1. STATUS VIEW (BASE)
  function renderKpis(): void {
    const grid = document.getElementById('kpi-grid');
    if (!grid) return;
    grid.replaceChildren();
    const sm = payload.summary;
    const cards = [
      { label: 'Sitios .bo monitoreados', value: sm.total_sites, sub: `${sm.up_sites} activos ahora`, tone: '' },
      { label: 'Disponibilidad global', value: `${sm.uptime_pct}%`, sub: 'Último ciclo de monitoreo', tone: sm.uptime_pct >= 90 ? 'ok' : '' },
      { label: 'Caídos (DOWN)', value: sm.down_sites, sub: sm.down_sites > 0 ? 'Incidentes activos' : 'Sin caídas', tone: sm.down_sites > 0 ? 'danger' : 'ok' },
      { label: 'Alojados en Bolivia', value: `${sm.hosted_in_bolivia_pct ?? 0}%`, sub: `${sm.hosted_in_bolivia} en infraestructura local`, tone: 'accent' },
      { label: 'Certificado TLS válido', value: `${sm.valid_tls_pct}%`, sub: `${sm.valid_tls_sites} con HTTPS válido`, tone: '' },
      { label: 'Preservados en Archive', value: `${sm.archived_pct}%`, sub: `${sm.archived_sites} con respaldo histórico`, tone: '' },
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
      const td = el('td', 'empty-state', 'Todos los sitios monitoreados respondieron correctamente en el último ciclo.');
      td.colSpan = 6;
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
      th.append(el('div', 'site-cell-domain mono', s.domain), el('div', 'site-cell-title', s.title || s.sector));

      const tdHttp = el('td', 'mono');
      tdHttp.appendChild(el('span', 'badge badge-danger', s.http_status ? `HTTP ${s.http_status}` : 'Sin respuesta'));

      const tdFail = el('td', 'mono', `${s.consecutive_failures}×`);
      const tdSince = el('td', '', fmtDate(s.down_since));

      const tdWb = el('td');
      if (s.wb_latest_archive_url) {
        tdWb.appendChild(safeLink(s.wb_latest_archive_url, `Wayback (${s.wb_total_snapshots}) ↗`));
      } else {
        tdWb.appendChild(el('span', 'kv-label', 'Sin respaldo'));
      }

      const tdAct = el('td');
      const btn = el('button', 'btn', 'Inspeccionar capas →');
      btn.type = 'button';
      btn.addEventListener('click', () => openInspector(s.domain));
      tdAct.appendChild(btn);

      tr.append(th, tdHttp, tdFail, tdSince, tdWb, tdAct);
      tbody.appendChild(tr);
    }
  }

  function setupCatalogFilters(): void {
    const searchEl = document.getElementById('search-input') as HTMLInputElement | null;
    const statusEl = document.getElementById('status-filter') as HTMLSelectElement | null;
    const sectorEl = document.getElementById('sector-filter') as HTMLSelectElement | null;
    const hostingEl = document.getElementById('hosting-filter') as HTMLSelectElement | null;
    const countEl = document.getElementById('catalog-count');
    const tbody = document.getElementById('catalog-tbody');
    if (!searchEl || !statusEl || !sectorEl || !hostingEl || !tbody) return;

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
        if (q) {
          const hay = `${s.domain} ${s.title} ${s.org} ${s.country} ${s.technologies.join(' ')}`.toLowerCase();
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

      if (countEl) countEl.textContent = `${filtered.length} sitio${filtered.length === 1 ? '' : 's'}`;
      tbody.replaceChildren();

      if (!filtered.length) {
        const tr = el('tr');
        const td = el('td', 'empty-state', 'Ningún sitio coincide con los filtros seleccionados.');
        td.colSpan = 7;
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
        th.append(el('div', 'site-cell-domain mono', s.domain), el('div', 'site-cell-title', s.title || s.sector));

        const tdSt = el('td');
        tdSt.appendChild(el('span', s.status === 'up' ? 'badge badge-ok' : 'badge badge-danger', s.status === 'up' ? 'UP' : 'DOWN'));

        const tdNet = el('td');
        tdNet.append(
          el('div', 'mono', s.country || '—'),
          el('div', 'kv-label', `${s.asn || ''} ${s.org || ''}`.trim() || '—')
        );

        const tdLat = el('td', 'mono', s.http_status ? `${s.http_status}${s.ping_ms >= 0 ? ` · ${s.ping_ms}ms` : ''}` : '—');

        const tdTls = el('td');
        tdTls.appendChild(
          el('span', s.tls_cert_valid ? 'badge badge-ok' : 'badge badge-warn', s.tls_cert_valid ? s.tls_version || 'TLS OK' : 'TLS inválido')
        );

        const tdTech = el('td');
        const tags = el('div', 'tag-list');
        for (const t of s.technologies.slice(0, 3)) tags.appendChild(el('span', 'tag', t));
        if (s.technologies.length > 3) tags.appendChild(el('span', 'tag', `+${s.technologies.length - 3}`));
        tdTech.appendChild(tags);

        const tdAct = el('td');
        const btn = el('button', 'btn', 'Ver capas →');
        btn.type = 'button';
        btn.addEventListener('click', () => openInspector(s.domain));
        tdAct.appendChild(btn);

        tr.append(th, tdSt, tdNet, tdLat, tdTls, tdTech, tdAct);
        tbody.appendChild(tr);
      }
    }

    searchEl.addEventListener('input', renderRows);
    statusEl.addEventListener('change', renderRows);
    sectorEl.addEventListener('change', renderRows);
    hostingEl.addEventListener('change', renderRows);
    renderRows();
  }

  // 2. OSI & NETWORK LAYERS VIEW (L1-L4)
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
          code: 'L1–L3 · Origen y Soberanía',
          title: 'Dónde vive el servidor',
          metric: `${sm.hosted_in_bolivia_pct ?? 0}% en Bolivia`,
          note: `${sm.hosted_in_bolivia} sitios en datacenters/ISPs locales; ${sm.total_sites - sm.hosted_in_bolivia} en nubes/CDNs externas.`,
        },
        {
          code: 'L3 · Ruta y Tránsito',
          title: 'Por dónde viaja el tráfico',
          metric: avgBo && avgExt ? `${avgBo}ms BO vs ${avgExt}ms Ext.` : `${payload.asns.length} ASNs`,
          note: 'El tráfico local cruza el PIT Bolivia; el externo suele salir vía Miami o São Paulo.',
        },
        {
          code: 'L4–L5 · Transporte y TLS',
          title: 'Conexión segura y DNS',
          metric: `${sm.valid_tls_pct}% TLS válido`,
          note: `${sm.up_sites}/${sm.total_sites} responden HTTP estable con cifrado verificado.`,
        },
        {
          code: 'L6–L7 · Aplicación Web',
          title: 'Composición que llega al usuario',
          metric: `${payload.top_technologies.length} tecnologías · ${sm.graph_edges} enlaces`,
          note: 'CMS, servidores, CDNs y dependencias de terceros que cargan en el navegador.',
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

    // Countries & ASNs
    const countryBox = document.getElementById('countries-bars');
    if (countryBox) {
      countryBox.replaceChildren();
      const maxC = Math.max(...payload.countries.map((c) => c.count), 1);
      for (const c of payload.countries) {
        const row = el('div', 'bar-row');
        const meta = el('div', 'bar-meta');
        meta.append(el('span', '', `${c.country}${c.is_bolivia ? ' (Soberanía local)' : ''}`), el('span', 'mono', c.count));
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
        meta.append(el('span', '', `${a.org} (${a.asn})`), el('span', 'mono', `${a.count} · ${a.country}`));
        const track = el('div', 'bar-track');
        const fill = el('div', 'bar-fill');
        fill.style.width = `${Math.max(5, Math.round((a.count / maxA) * 100))}%`;
        fill.setAttribute('data-tone', a.is_bolivia ? 'ok' : 'info');
        track.appendChild(fill);
        row.append(meta, track);
        asnBox.appendChild(row);
      }
    }

    // Traceroute Explorer
    const traceSel = document.getElementById('trace-site-select') as HTMLSelectElement | null;
    const traceOut = document.getElementById('trace-visualizer');
    if (traceSel && traceOut) {
      traceSel.replaceChildren();
      for (const s of payload.sites) {
        const opt = el('option', '', `${s.domain} — ${s.country || '—'} (${s.asn || s.org || '—'})`);
        opt.value = s.domain;
        traceSel.appendChild(opt);
      }

      const renderTrace = () => {
        const s = siteMap.get(traceSel.value) || payload.sites[0];
        if (!s) return;
        traceOut.replaceChildren();
        const top = el('div', 'card-header');
        const info = el('div');
        info.append(
          el('h3', 'card-title mono', `${s.domain} → ${s.ip || 'IP desconocida'}`),
          el('p', 'card-desc', `${s.org || s.isp || 'Proveedor desconocido'} · ${s.country || 'País desconocido'} · ${s.is_hosted_in_bolivia ? 'Ruta doméstica en Bolivia' : 'Tránsito internacional hacia el exterior'}`)
        );
        const btn = el('button', 'btn btn-primary', 'Ver todas las capas →');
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

  // 3. TECHNOLOGIES & SECURITY VIEW (L5-L7)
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
        techSitesHeading.textContent = selectedTech
          ? `Sitios que usan ${selectedTech}`
          : 'Selecciona una tecnología';
        techSitesBox.replaceChildren();
        const matches = payload.sites.filter((s) => s.technologies.includes(selectedTech));
        if (!matches.length) {
          techSitesBox.appendChild(el('p', 'empty-state', 'Sin sitios registrados para esta tecnología.'));
          return;
        }
        const tableWrap = el('div', 'table-wrap');
        const tbl = el('table', 'data-table');
        const thead = el('thead');
        const htr = el('tr');
        for (const h of ['Dominio', 'Estado', 'TLS', 'Alojamiento', '']) {
          const th = el('th', '', h);
          th.scope = 'col';
          htr.appendChild(th);
        }
        thead.appendChild(htr);
        const tb = el('tbody');
        for (const s of matches) {
          const tr = el('tr');
          const th = el('th', 'mono', s.domain);
          th.scope = 'row';
          const tdSt = el('td');
          tdSt.appendChild(el('span', s.status === 'up' ? 'badge badge-ok' : 'badge badge-danger', s.status.toUpperCase()));
          const tdTls = el('td', '', s.tls_cert_valid ? s.tls_version || 'Válido' : 'Inválido');
          const tdLoc = el('td', '', s.country || '—');
          const tdBtn = el('td');
          const b = el('button', 'btn', 'Capas →');
          b.type = 'button';
          b.addEventListener('click', () => openInspector(s.domain));
          tdBtn.appendChild(b);
          tr.append(th, tdSt, tdTls, tdLoc, tdBtn);
          tb.appendChild(tr);
        }
        tbl.append(thead, tb);
        tableWrap.appendChild(tbl);
        techSitesBox.appendChild(tableWrap);
      };

      renderTechList();
      renderSitesForTech();
    }

    // Security & DNS matrix by sector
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
          el('td', 'mono', pct((s) => s.tls_version === 'TLSv1.3')),
          el('td', 'mono', pct((s) => s.dns_has_spf)),
          el('td', 'mono', pct((s) => s.dns_has_dmarc)),
          el('td', 'mono', pct((s) => s.dns_has_dnssec))
        );
        secBody.appendChild(tr);
      }
    }
  }

  // 4. INTERACTIVE WEB GRAPH VIEW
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
    const btnAll = document.getElementById('graph-mode-all');
    const btnBo = document.getElementById('graph-mode-bo');
    const graphSearch = document.getElementById('graph-search') as HTMLInputElement | null;

    btnAll?.addEventListener('click', () => {
      btnAll.setAttribute('aria-pressed', 'true');
      btnBo?.setAttribute('aria-pressed', 'false');
      graphInstance?.setBoOnly(false);
    });
    btnBo?.addEventListener('click', () => {
      btnBo.setAttribute('aria-pressed', 'true');
      btnAll?.setAttribute('aria-pressed', 'false');
      graphInstance?.setBoOnly(true);
    });
    graphSearch?.addEventListener('input', () => {
      graphInstance?.setSearch(graphSearch.value);
    });
  }

  // 5. ARCHIVE & MONTHLY GROWTH VIEW
  function renderArchiveView(): void {
    const monthlyBox = document.getElementById('monthly-bars');
    if (monthlyBox) {
      monthlyBox.replaceChildren();
      const rows = payload.monthly_discovery || [];
      if (!rows.length) {
        monthlyBox.appendChild(el('p', 'empty-state', 'Aún no hay serie histórica mensual.'));
      } else {
        const maxM = Math.max(...rows.map((r) => r.new_domains), 1);
        for (const r of rows) {
          const row = el('div', 'bar-row');
          const meta = el('div', 'bar-meta');
          meta.append(el('span', 'mono', r.month), el('span', 'mono', `+${r.new_domains} dominios .bo`));
          const track = el('div', 'bar-track');
          const fill = el('div', 'bar-fill');
          fill.style.width = `${Math.max(6, Math.round((r.new_domains / maxM) * 100))}%`;
          track.appendChild(fill);
          row.append(meta, track);
          monthlyBox.appendChild(row);
        }
      }
    }

    const changesBody = document.getElementById('changes-tbody');
    if (changesBody) {
      changesBody.replaceChildren();
      const items = payload.recent_changes || [];
      if (!items.length) {
        const tr = el('tr');
        const td = el('td', 'empty-state', 'Aún no se registran cambios o envíos automáticos a Internet Archive.');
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
        for (const r of s.last_archive_reasons) tags.appendChild(el('span', 'tag mono', r));
        if (!s.last_archive_reasons.length) tags.appendChild(el('span', 'kv-label', '—'));
        tdRe.appendChild(tags);
        const tdWb = el('td', 'mono');
        if (s.wb_latest_archive_url) {
          tdWb.appendChild(safeLink(s.wb_latest_archive_url, `${s.wb_total_snapshots} capturas ↗`));
        } else {
          tdWb.textContent = String(s.wb_total_snapshots || 0);
        }
        const tdBtn = el('td');
        const btn = el('button', 'btn', 'Capas →');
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
  renderTechView();
  renderArchiveView();

  setupTabs((tabId) => {
    if (tabId === 'graph') {
      requestAnimationFrame(() => graphInstance?.resizeAndDraw());
    }
  });

  setupThemeSwitcher(() => {
    requestAnimationFrame(() => graphInstance?.draw());
  });
}
