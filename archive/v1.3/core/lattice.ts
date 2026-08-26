// §1.3 Slot, §1.5 Volume, §1.6 Void (stub — built in step 1), §1.8 Lattice, §2.2 Root, §2.3 Populating a
// frame, §2.4 Threshold depth, §2.9 Pseudocode.
//
// Step 0 scope: no state resolution (§2.5) and no void extraction (§3) — every slot is `full`,
// built = nominal, effectiveScale = scale. That is why every built mass is exactly unitEdge (T0.2)
// and the envelope is exact (T0.3): nothing here can shrink or omit an element yet.

import {
  type Band,
  type Params,
  type ScaleName,
  type Side,
  type SlotState,
  type Square,
  SCALE_NAMES,
  deriveGrowth,
  validateParams,
} from './params.js';

export type SlotFlag =
  | 'conflict_overridden'
  | 'substitute_conflicts'
  | 'no_anchor_cleared'
  | 'cannot_scale_unit'
  | 'court_collapsed';

export interface SlotRing {
  side: Side;
  index: number;
  u: number;
  corner: boolean;
  outerFaces: Side[];
}

export interface Slot {
  id: string;
  scale: number;
  effectiveScale: number;
  parentId: string | null;
  ring: SlotRing | null;
  nominal: Square;
  built: Square | null;
  state: SlotState;
  stateSource: 'default' | 'user' | 'auto' | 'inherited';
  role: 'frame' | 'unit';
  children: string[];
  ringsEntered: number;
  localDepth: number;
  thresholdDepth: number;
  thresholdDepthNorm: number;
  band: Band;
  flags: SlotFlag[];
  // Internal bookkeeping for §2.4: Σ localDepth of self + ancestors below root. Not part of the
  // public data model (§1.3 lists no such field) — recomputable from ancestors, kept here only
  // to avoid re-walking the parent chain for every child during generation.
  localDepthAccum: number;
}

export interface Volume {
  slotId: string;
  footprint: Square;
  height: number;
  band: Band;
  corner: boolean;
  parentScale: number;
}

export interface RingStat {
  scale: number;
  name: ScaleName;
  ringEdge: number;
  elementEdge: number;
  k: number;
  gap: number;
  growth: number;
  courtNominal: number;
  count: { full: number; scaled: number; deferred: number; omitted: number };
}

export interface Summary {
  envelopeEdge: number;
  envelopeArea: number;
  envelopeName: ScaleName;
  unitCount: number;
  wallLength: number;
}

export interface Lattice {
  version: 1;
  params: Params;
  slots: Record<string, Slot>;
  volumes: Volume[];
  rings: RingStat[];
  summary: Summary;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

// Compass bearing (degrees, clockwise from north) -> lattice-local unit vector.
// +y is north (lattice-up), +x is east (lattice-right), per §1.1.
function bearingToVec(bearingDeg: number): { x: number; y: number } {
  const r = (bearingDeg * Math.PI) / 180;
  return { x: Math.sin(r), y: Math.cos(r) };
}

interface GenContext {
  params: Params;
  growth: [number, number, number];
  gHat: { x: number; y: number };
  D: number;
  slots: Record<string, Slot>;
}

// §2.2 Root
function rootSlot(ctx: GenContext): Slot {
  const E_D = ctx.params.unitEdge * ctx.growth.slice(0, ctx.D).reduce((a, b) => a * b, 1);
  const norm = ctx.D === 0 ? 0 : 0.5 / (2 * ctx.D - 1);
  const slot: Slot = {
    id: 'R',
    scale: ctx.D,
    effectiveScale: ctx.D,
    parentId: null,
    ring: null,
    nominal: { cx: 0, cy: 0, edge: E_D },
    built: { cx: 0, cy: 0, edge: E_D },
    state: 'full',
    stateSource: 'default',
    role: ctx.D === 0 ? 'unit' : 'frame',
    children: [],
    ringsEntered: 0,
    localDepth: 0.5,
    thresholdDepth: 0.5,
    thresholdDepthNorm: norm,
    band: bandOf(norm, ctx.params.bandThresholds),
    flags: [],
    localDepthAccum: 0,
  };
  return slot;
}

function bandOf(norm: number, [t1, t2]: [number, number]): Band {
  return norm < t1 ? 'public' : norm < t2 ? 'domestic' : 'intimate';
}

// §2.3 Populating a frame (one ring). F must already be in ctx.slots.
function populate(ctx: GenContext, F: Slot): void {
  const s = F.effectiveScale;
  const k = ctx.params.ringCount[s - 1]!;
  const g = ctx.params.gapFraction[s - 1]!;
  const G = k + (k - 1) * g;
  const E = F.built!.edge;
  const e = E / G;
  const w = g * e;
  const cx = F.built!.cx;
  const cy = F.built!.cy;

  interface Raw {
    side: Side;
    index: number;
    x: number;
    y: number;
    corner: boolean;
    outerFaces: Side[];
    u: number;
  }
  const raw: Raw[] = [];

  for (let i = 0; i < k; i++) {
    // Side S
    {
      const x = cx - E / 2 + e / 2 + i * (e + w);
      const y = cy - E / 2 + e / 2;
      const corner = i === 0 || i === k - 1;
      const outerFaces: Side[] = corner ? (i === 0 ? ['S', 'W'] : ['S', 'E']) : ['S'];
      raw.push({ side: 'S', index: i, x, y, corner, outerFaces, u: (e / 2 + i * (e + w)) / E });
    }
    // Side N
    {
      const x = cx - E / 2 + e / 2 + i * (e + w);
      const y = cy + E / 2 - e / 2;
      const corner = i === 0 || i === k - 1;
      const outerFaces: Side[] = corner ? (i === 0 ? ['N', 'W'] : ['N', 'E']) : ['N'];
      raw.push({ side: 'N', index: i, x, y, corner, outerFaces, u: (e / 2 + i * (e + w)) / E });
    }
  }
  for (let i = 1; i <= k - 2; i++) {
    // Side W (interior only)
    {
      const x = cx - E / 2 + e / 2;
      const y = cy - E / 2 + e / 2 + i * (e + w);
      raw.push({ side: 'W', index: i, x, y, corner: false, outerFaces: ['W'], u: (e / 2 + i * (e + w)) / E });
    }
    // Side E (interior only)
    {
      const x = cx + E / 2 - e / 2;
      const y = cy - E / 2 + e / 2 + i * (e + w);
      raw.push({ side: 'E', index: i, x, y, corner: false, outerFaces: ['E'], u: (e / 2 + i * (e + w)) / E });
    }
  }

  for (const r of raw) {
    const id = `${F.id}/${r.side}${r.index}`;
    const nominal: Square = { cx: r.x, cy: r.y, edge: e };

    // §2.4 Threshold depth
    const localDepth = clamp(
      (((r.x - cx) * ctx.gHat.x + (r.y - cy) * ctx.gHat.y) / (E - e)) + 0.5,
      0,
      1,
    );
    const ringsEntered = F.id === 'R' ? 0 : F.ringsEntered + 1;
    const localDepthAccum = localDepth + (F.id === 'R' ? 0 : F.localDepthAccum);
    const thresholdDepth = ringsEntered + localDepthAccum;
    const thresholdDepthNorm = ctx.D <= 0 ? 0 : thresholdDepth / (2 * ctx.D - 1);

    const childScale = s - 1;
    const childEffectiveScale = F.effectiveScale - 1;

    const slot: Slot = {
      id,
      scale: childScale,
      effectiveScale: childEffectiveScale,
      parentId: F.id,
      ring: { side: r.side, index: r.index, u: r.u, corner: r.corner, outerFaces: r.outerFaces },
      nominal,
      built: nominal, // step 0: no resolve — every slot is 'full'
      state: 'full',
      stateSource: 'default',
      role: childEffectiveScale >= 1 ? 'frame' : 'unit',
      children: [],
      ringsEntered,
      localDepth,
      thresholdDepth,
      thresholdDepthNorm,
      band: bandOf(thresholdDepthNorm, ctx.params.bandThresholds),
      flags: [],
      localDepthAccum,
    };

    ctx.slots[id] = slot;
    F.children.push(id);

    if (slot.role === 'frame') {
      populate(ctx, slot);
    }
  }
}

export function generate(params: Params): Lattice {
  validateParams(params);
  const growth = deriveGrowth(params);
  const D = params.depth;
  const gHat = bearingToVec(params.gradientBearing - params.northBearingOfY);

  const slots: Record<string, Slot> = {};
  const ctx: GenContext = { params, growth, gHat, D, slots };

  const R = rootSlot(ctx);
  slots[R.id] = R;

  if (D > 0) {
    populate(ctx, R);
  }

  const volumes: Volume[] = [];
  for (const slot of Object.values(slots)) {
    if (slot.role === 'unit' && slot.built) {
      const height = clamp(
        (params.height.unit * slot.built.edge) / params.unitEdge,
        params.height.hMin,
        params.height.hMax,
      );
      const parentScale = slot.parentId ? slots[slot.parentId]!.scale : slot.scale;
      volumes.push({
        slotId: slot.id,
        footprint: slot.built,
        height,
        band: slot.band,
        corner: slot.ring?.corner ?? false,
        parentScale,
      });
    }
  }

  const rings: RingStat[] = [];
  for (let s = 1; s <= D; s++) {
    const k = params.ringCount[s - 1]!;
    const g = params.gapFraction[s - 1]!;
    const G = growth[s - 1]!;
    const ringEdge = params.unitEdge * growth.slice(0, s).reduce((a, b) => a * b, 1);
    const elementEdge = ringEdge / G;
    const courtNominal = ringEdge - 2 * elementEdge;
    const childSlots = Object.values(slots).filter((sl) => sl.scale === s - 1 && sl.ring !== null);
    rings.push({
      scale: s,
      name: SCALE_NAMES[s]!,
      ringEdge,
      elementEdge,
      k,
      gap: g,
      growth: G,
      courtNominal,
      count: {
        full: childSlots.filter((sl) => sl.state === 'full').length,
        scaled: childSlots.filter((sl) => sl.state === 'scaled').length,
        deferred: childSlots.filter((sl) => sl.state === 'deferred').length,
        omitted: childSlots.filter((sl) => sl.state === 'omitted').length,
      },
    });
  }

  const envelopeEdge = R.nominal.edge;
  const summary: Summary = {
    envelopeEdge,
    envelopeArea: envelopeEdge * envelopeEdge,
    envelopeName: SCALE_NAMES[D]!,
    unitCount: volumes.length,
    wallLength: volumes.reduce((acc, v) => acc + 4 * v.footprint.edge, 0),
  };

  return { version: 1, params, slots, volumes, rings, summary };
}
