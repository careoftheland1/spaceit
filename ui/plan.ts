// §5.2 Centre: plan — the consequence, spatially. SVG, north-up. Built volumes solid by tier;
// deferred dashed; omitted dotted ghost (never invisible — the field is the proposal, R6). Click a
// volume to cycle full -> deferred -> omitted -> full (§5.2) — this is the primary interaction.
// Hovering a volume is a separate, non-mutating read: §5.1 calls for "a volume's angle... with its
// score terms, on hover" — the tooltip below is that, so you can identify what you're looking at
// without spending a click on it.
import type { Slot } from '../core/accrete.js';
import { corners } from '../core/geom.js';
import type { Void } from '../core/voids.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

const TIER_FILL: Record<Slot['tier'], string> = {
  primary: '#5f7a8c',
  habitable: '#7a8f6b',
  service: '#8a7355',
};

const VOID_FILL: Record<Void['type'], string> = {
  gather: 'rgba(120, 170, 200, 0.35)',
  seat: 'rgba(160, 140, 200, 0.35)',
  yard: 'rgba(200, 180, 110, 0.35)',
  passage: 'rgba(150, 150, 150, 0.25)',
  none: 'rgba(200, 60, 60, 0.15)',
};

export interface PlanOptions {
  onVolumeClick: (slotId: string) => void;
  onCourtSelect: (voidId: string | null) => void;
  selectedVoidId: string | null;
  pxPerFt?: number;
}

function el<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  return node;
}

// Exported so app.ts's persistent volume-detail strip (the no-hover, tap-driven equivalent of
// this tooltip — mobile has no hover state to show it) can render the exact same content.
export function tooltipText(s: Slot): string {
  const angle = ((s.obb.angle % 360) + 360) % 360;
  const height = s.builtHeight ?? s.height;
  // `scaled` names what it was scaled from — the nominal footprint, not the built substitute.
  const stateLine = s.state === 'scaled' ? `scaled ← ${s.footprint}` : s.state;
  const decisive = s.score.decisive.length > 0 ? s.score.decisive.join(', ') : '—';
  return [
    `${s.id} · ${s.tier} · ${s.builtFootprint ?? s.footprint} · ${angle.toFixed(0)}°`,
    `${stateLine} · height ${height.toFixed(1)} ft`,
    `score ${s.score.total.toFixed(2)} — decisive: ${decisive}`,
  ].join('\n');
}

// Built detached — the caller appends `el` itself, after it has replaced the container's children
// with the fresh SVG, so the tooltip doesn't get wiped by that same replaceChildren call.
function createTooltip(): { el: HTMLDivElement; show: (text: string, evt: MouseEvent) => void; move: (evt: MouseEvent) => void; hide: () => void } {
  const tip = document.createElement('div');
  tip.className = 'plan-tooltip';
  tip.setAttribute(
    'style',
    [
      'position:fixed',
      'display:none',
      'pointer-events:none',
      'z-index:1000',
      'font-family:monospace',
      'font-size:11px',
      'line-height:1.5',
      'white-space:pre',
      'background:#1a1a1a',
      'color:#f5f5f2',
      'border:1px solid #444',
      'padding:5px 7px',
      'box-shadow:0 2px 6px rgba(0,0,0,0.25)',
    ].join(';'),
  );
  const place = (evt: MouseEvent) => {
    tip.style.left = `${evt.clientX + 14}px`;
    tip.style.top = `${evt.clientY + 14}px`;
  };
  return {
    el: tip,
    show: (text, evt) => {
      tip.textContent = text;
      tip.style.display = 'block';
      place(evt);
    },
    move: place,
    hide: () => {
      tip.style.display = 'none';
    },
  };
}

export interface PlanBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

// Shared with app.ts's fit-to-window sizing, so "how big is this field, in feet" is computed once
// rather than the auto-fit pxPerFt calculation drifting out of sync with what actually gets drawn.
export function planBounds(slots: Record<string, Slot>, order: string[], voids: Void[]): PlanBounds {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const id of order) {
    for (const c of corners(slots[id]!.obb)) {
      minX = Math.min(minX, c.x);
      maxX = Math.max(maxX, c.x);
      minY = Math.min(minY, c.y);
      maxY = Math.max(maxY, c.y);
    }
  }
  for (const v of voids) {
    minX = Math.min(minX, v.bbox.min.x);
    maxX = Math.max(maxX, v.bbox.max.x);
    minY = Math.min(minY, v.bbox.min.y);
    maxY = Math.max(maxY, v.bbox.max.y);
  }
  return { minX, maxX, minY, maxY };
}

export function renderPlan(container: HTMLElement, slots: Record<string, Slot>, order: string[], voids: Void[], options: PlanOptions): void {
  const pxPerFt = options.pxPerFt ?? 4;
  const { minX, maxX, minY, maxY } = planBounds(slots, order, voids);
  const pad = 20;
  const width = (maxX - minX) * pxPerFt + pad * 2;
  const height = (maxY - minY) * pxPerFt + pad * 2;
  const cx0 = (minX + maxX) / 2;
  const cy0 = (minY + maxY) / 2;
  const toPx = (x: number, y: number) => ({ px: (x - cx0) * pxPerFt + width / 2, py: -(y - cy0) * pxPerFt + height / 2 });

  const svg = el('svg', { width, height, viewBox: `0 0 ${width} ${height}` });
  svg.setAttribute('style', 'background:var(--plan-bg,#fafaf8); max-width:100%; height:auto;');
  const tooltip = createTooltip();

  // Courts and throats, tinted by type, drawn under the volumes.
  for (const v of voids) {
    if (v.polygon.length < 3) continue;
    const pts = v.polygon.map((p) => toPx(p.x, p.y));
    const poly = el('polygon', {
      class: 'void',
      points: pts.map((p) => `${p.px.toFixed(1)},${p.py.toFixed(1)}`).join(' '),
      fill: VOID_FILL[v.type],
      stroke: v.id === options.selectedVoidId ? '#333' : 'none',
      'stroke-width': v.id === options.selectedVoidId ? 2 : 0,
      style: 'cursor:pointer',
    });
    poly.addEventListener('click', (e) => {
      e.stopPropagation();
      options.onCourtSelect(v.id === options.selectedVoidId ? null : v.id);
    });
    svg.appendChild(poly);

    // Inscribed circle hairline.
    if (v.kind === 'court') {
      const centre = toPx(v.centre.x, v.centre.y);
      svg.appendChild(el('circle', { cx: centre.px, cy: centre.py, r: (v.W / 2) * pxPerFt, fill: 'none', stroke: '#999', 'stroke-width': 1, 'stroke-dasharray': '3,2' }));
    }

    // Sightline sweep for the selected court.
    if (v.id === options.selectedVoidId && v.kind === 'court') {
      const centre = toPx(v.centre.x, v.centre.y);
      const rayCount = 72;
      for (let i = 0; i < rayCount; i++) {
        const bearing = (360 * i) / rayCount;
        const rad = (bearing * Math.PI) / 180;
        const len = Math.min(v.enclosure.meanHitDistance || v.W, v.W * 1.5) * pxPerFt;
        const x2 = centre.px + Math.sin(rad) * len;
        const y2 = centre.py - Math.cos(rad) * len;
        svg.appendChild(el('line', { x1: centre.px, y1: centre.py, x2, y2, stroke: '#c66', 'stroke-width': 0.5, opacity: 0.5 }));
      }
    }
  }

  // Volumes.
  for (const id of order) {
    const s = slots[id]!;
    const pts = corners(s.obb).map((c) => toPx(c.x, c.y));
    const pointsAttr = pts.map((p) => `${p.px.toFixed(1)},${p.py.toFixed(1)}`).join(' ');
    const built = s.state === 'full' || s.state === 'scaled';
    const poly = el('polygon', {
      points: pointsAttr,
      fill: built ? TIER_FILL[s.tier] : 'none',
      'fill-opacity': built ? 0.9 : 0,
      stroke: '#1a1a1a',
      'stroke-width': built ? 2 : 1.5,
      'stroke-dasharray': s.state === 'deferred' ? '6,4' : s.state === 'omitted' ? '2,3' : 'none',
      opacity: s.state === 'omitted' ? 0.5 : 1,
      style: 'cursor:pointer',
      'pointer-events': 'all', // deferred/omitted volumes drop fill to none/0 opacity; without this, SVG's default
                                // visiblePainted hit-testing makes the interior unclickable once it's not full.
    });
    poly.addEventListener('click', (e) => {
      e.stopPropagation();
      options.onVolumeClick(id);
    });
    poly.addEventListener('mouseenter', (e) => tooltip.show(tooltipText(s), e));
    poly.addEventListener('mousemove', (e) => tooltip.move(e));
    poly.addEventListener('mouseleave', () => tooltip.hide());
    svg.appendChild(poly);

    if (s.flags.includes('seed')) {
      const centre = toPx(s.obb.c.x, s.obb.c.y);
      svg.appendChild(el('text', { x: centre.px, y: centre.py, 'text-anchor': 'middle', 'dominant-baseline': 'middle', 'font-family': 'monospace', 'font-size': 10, fill: '#fff' }));
    }
  }

  container.replaceChildren(svg, tooltip.el);
}
