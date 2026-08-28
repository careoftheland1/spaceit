// §5.5 Persistence and export, Appendix B. Pure builders (testable without a DOM) plus the
// download/import glue that needs one. `renderJson`'s shape is normative (Appendix B, checked by
// Gate 8 against Render Lab) — field names and nesting must match exactly.
import type { Annotation, Slot } from '../core/accrete.js';
import { ARID_LAT_MAX, ARID_LAT_MIN, DRYLANDS_STRATEGY, type FenestrationInput, type FenestrationStrategy } from '../core/fenestration.js';
import type { Params } from '../core/params.js';
import type { Void } from '../core/voids.js';

export interface ProjectJson {
  params: Params;
  annotations: Annotation[];
}

export interface RenderMass {
  slotId: string;
  parcelId: string;
  cx: number;
  cy: number;
  w: number;
  d: number;
  angle: number;
  h: number;
  tier: Slot['tier'];
  band: Slot['band'];
  state: Slot['state'];
}

export interface RenderVoid {
  id: string;
  level: 'parcel';
  kind: Void['kind'];
  type: Void['type'];
  polygon: [number, number][];
  W: number;
  enclosure: number;
  porosity: number;
}

export interface RenderJson {
  units: 'ft';
  // elevationFt: fenestration addendum, resolutions v2 §6 — optional, user-entered, absent when
  // not supplied (not a physical default; fenestration.ts's southPercentOfFloorArea falls back to
  // a latitude seam and reports it did so, rather than guessing an elevation).
  site: { lat: number; lon: number; northBearingOfY: number; elevationFt?: number };
  sun: { date: string; utcOffsetHours: number };
  masses: RenderMass[];
  voids: RenderVoid[];
}

export function buildProjectJson(params: Params, annotations: Annotation[]): ProjectJson {
  return { params, annotations };
}

// No development level in the UI yet (§7 steps 5-6 aren't wired in) — every mass is `P0`'s single
// parcel, so `level` is always `'parcel'`, never `'development'`.
export function buildRenderJson(params: Params, slots: Record<string, Slot>, order: string[], voids: Void[]): RenderJson {
  const masses: RenderMass[] = order.map((id) => {
    const s = slots[id]!;
    return {
      slotId: s.id,
      parcelId: s.parcelId,
      cx: s.obb.c.x,
      cy: s.obb.c.y,
      w: s.obb.w,
      d: s.obb.d,
      angle: s.obb.angle,
      h: s.builtHeight ?? s.height,
      tier: s.tier,
      band: s.band,
      state: s.state,
    };
  });

  const renderVoids: RenderVoid[] = voids.map((v) => ({
    id: v.id,
    level: 'parcel',
    kind: v.kind,
    type: v.type,
    polygon: v.polygon.map((p): [number, number] => [p.x, p.y]),
    W: v.W,
    enclosure: v.enclosure.hitFraction,
    porosity: v.boundary.porosity,
  }));

  return {
    units: 'ft',
    site: {
      lat: params.sun.lat,
      lon: params.sun.lon,
      northBearingOfY: params.northBearingOfY,
      ...(params.sun.elevationFt !== undefined ? { elevationFt: params.sun.elevationFt } : {}),
    },
    sun: { date: params.sun.date, utcOffsetHours: params.sun.utcOffsetHours },
    masses,
    voids: renderVoids,
  };
}

function csvCell(value: string | number): string {
  const s = String(value);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function csvRow(values: (string | number)[]): string {
  return values.map(csvCell).join(',');
}

export function fieldTableCSV(slots: Record<string, Slot>, order: string[]): string {
  const header = ['id', 'tier', 'footprint', 'angle', 'parent', 'depth', 'band', 'state', 'span_exceeds_16'];
  const rows = order.map((id) => {
    const s = slots[id]!;
    return csvRow([s.id, s.tier, s.footprint, Math.round(s.obb.angle), s.parentId ?? '', s.chainDepth, s.band, s.state, s.flags.includes('span_exceeds_16') ? 1 : 0]);
  });
  return [csvRow(header), ...rows].join('\n');
}

export function courtTableCSV(voids: Void[]): string {
  const header = ['id', 'kind', 'type', 'W', 'area', 'hit', 'gapDeg', 'porosity', 'HW', 'shadedHours', 'windExposure'];
  const sorted = [...voids].sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'court' ? -1 : 1));
  const rows = sorted.map((v) =>
    csvRow([v.id, v.kind, v.type, v.W, v.area, v.enclosure.hitFraction, v.enclosure.largestGapDeg, v.boundary.porosity, v.HW, v.shade.shadedHours, v.wind.exposure]),
  );
  return [csvRow(header), ...rows].join('\n');
}

export interface BuilditOpening {
  id: number;
  wall: 'front' | 'back' | 'left' | 'right';
  type: 'door' | 'window';
  pos: number;
  width: number;
  height: number;
  sill: number;
}

export interface BuilditVolume {
  id: number;
  shape: 'cubiform';
  material: 'earth';
  x: number;
  z: number;
  h: number;
  t: number;
  rot: number;
  w: number;
  d: number;
  openings: BuilditOpening[];
}

export interface BuilditProject {
  version: 1;
  savedAt: string;
  units: 'imperial' | 'metric';
  showRoofs: boolean;
  volumes: BuilditVolume[];
}

// Bridges to buildit.onthe.land's own project schema (checked directly against its
// `validateProject` in shelter-on-the-land/src/App.jsx): flat `{x,z,h,t,rot,w,d}` fields instead
// of `{cx,cy,angle}`, plus a `version`, `shape`, `material`, `openings` buildit requires and the
// lattice has no source for — both are its own new-volume defaults (App.jsx: `t: 1.5, material:
// "earth"`), applied uniformly rather than guessed per mass. `deferred`/`omitted` slots were never
// built (§2.8), so only `full`/`scaled` masses cross over; voids have no home in buildit at all.
const BUILDIT_WALL_THICKNESS_FT = 1.5;
const BUILDIT_MATERIAL = 'earth';
const BUILDIT_BUILT_STATES = new Set(['full', 'scaled']);

export interface FenestrationDebugRow {
  slotId: string;
  wall: string;
  cardinal: string;
  allowedPercent: number;
  winterSunFactor: number;
  targetGlazingArea: number;
}

export interface ToBuilditOptions {
  // Fenestration addendum (spec/fenestration-addendum-v1.md, resolutions v2). Experimental, opt-in
  // — omitted (the default), every volume gets `openings: []`, exactly as before this addendum.
  fenestration?: 'drylands';
  // CLI-only hook for reporting per-wall factors (resolutions v2 §10's instruction) without
  // changing toBuildit's return shape for the plain browser export path.
  onFenestrationDebug?: (row: FenestrationDebugRow) => void;
  onFenestrationDeclined?: (reason: string) => void;
}

export function toBuildit(render: RenderJson, options: ToBuilditOptions = {}): BuilditProject {
  const built = render.masses.filter((m) => BUILDIT_BUILT_STATES.has(m.state));
  let openingId = 1; // scoped per call — deterministic output, doesn't leak across invocations

  let strategy: FenestrationStrategy | null = null;
  if (options.fenestration === 'drylands') {
    if (DRYLANDS_STRATEGY.applies(render.site)) {
      strategy = DRYLANDS_STRATEGY;
    } else {
      options.onFenestrationDeclined?.(
        `drylands strategy declined: lat ${render.site.lat} is outside the arid-candidate band (|lat| ${ARID_LAT_MIN}-${ARID_LAT_MAX}) — every volume exported with openings: []`,
      );
    }
  }

  const volumes: BuilditVolume[] = built.map((m, i) => {
    let openings: BuilditOpening[] = [];
    if (strategy) {
      const input: FenestrationInput = {
        tier: m.tier as 'service' | 'habitable' | 'primary',
        band: m.band as 'public' | 'domestic' | 'intimate',
        lat: render.site.lat,
        lon: render.site.lon,
        elevationFt: render.site.elevationFt,
        northBearingOfY: render.site.northBearingOfY,
        date: render.sun.date,
      };
      const result = strategy.plan(m, built, render.voids, input);
      for (const row of result.debug) options.onFenestrationDebug?.({ slotId: m.slotId, ...row });
      openings = result.openings.map((o) => ({ id: openingId++, wall: o.wall, type: o.type, pos: o.pos, width: o.width, height: o.height, sill: o.sill }));
    }

    return {
      id: i + 1,
      shape: 'cubiform',
      material: BUILDIT_MATERIAL,
      x: m.cx,
      z: m.cy,
      h: m.h,
      t: BUILDIT_WALL_THICKNESS_FT,
      rot: m.angle,
      w: m.w,
      d: m.d,
      openings,
    };
  });

  return {
    version: 1,
    savedAt: new Date().toISOString(),
    units: 'imperial', // render.json.units is always 'ft' (Appendix B) — feet is buildit's 'imperial'
    showRoofs: true,
    volumes,
  };
}

export function downloadFile(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function serializeSVG(svg: SVGSVGElement): string {
  return `<?xml version="1.0" encoding="UTF-8"?>\n${new XMLSerializer().serializeToString(svg)}`;
}

// Only checks what buildProjectJson's own consumers (params, annotations) need to not crash on
// load — a full schema validator belongs with validateParams (params.ts), not here.
export function parseProjectJson(text: string): ProjectJson | { error: string } {
  let obj: unknown;
  try {
    obj = JSON.parse(text);
  } catch {
    return { error: 'not valid JSON' };
  }
  if (!obj || typeof obj !== 'object' || !('params' in obj) || !('annotations' in obj)) {
    return { error: 'missing params or annotations' };
  }
  const { params, annotations } = obj as { params: unknown; annotations: unknown };
  if (!params || typeof params !== 'object') return { error: 'params is not an object' };
  if (!Array.isArray(annotations)) return { error: 'annotations is not an array' };
  return { params: params as Params, annotations: annotations as Annotation[] };
}
