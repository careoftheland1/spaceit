// §2.3 Accretion loop, §2.6 Tier and footprint selection, §2.7 Gradient.
//
// §7 step 1: the rotation objective (§2.4, objective.ts) is live. Every candidate is scored and
// the argmax wins (ties -> lower index in enumeration order, by iterating deterministically and
// requiring a strict improvement to replace the current best). The seed's angle is solved with
// enclosure/chain/sprawl forced to zero (no field exists yet to enclose) — solar and wind only,
// per §2.3.1.
import type { Band, FaceIndex, Footprint, OBB, Obstacle, Params, Shape, Site, SlotState, Tier, Vec2 } from './params.js';
import { contains, corners, distToObstacle, faces, insideBoundary, overlaps, segmentBlockedByVolume, separation } from './geom.js';
import { footprintById, footprintsOf, resolveSeedFootprint } from './palette.js';
import { heightFor } from './height.js';
import {
  buildScoreContext,
  chainTermFor,
  scoreCandidate,
  solarTerm,
  weightedTotal,
  windVolumeTerm,
  type Score,
  type ScoreContext,
  type ScoreTerm,
} from './objective.js';

export interface Annotation {
  bind: { slotId: string } | { parcelId: string; nearest: Vec2 };
  state: SlotState;
  reason: { kind: 'preference' | 'obstacle' | 'auto'; obstacleId?: string; note?: string };
  pinned: boolean;
  tierOverride?: Tier;
  footprintOverride?: string;
  gapOverride?: number;
}

export type SlotFlag = 'span_exceeds_16' | 'conflict_overridden' | 'cannot_scale_service' | 'solar_plateau' | 'seed';

export interface Slot {
  id: string;
  level: 'volume';
  parcelId: string;
  index: number;
  parentId: string | null;
  attach: { parentFace: FaceIndex; ownFace: FaceIndex; lateral: number; gap: number; relAngle: number } | null;
  footprint: string;
  tier: Tier;
  shape: Shape;
  tierSource: 'rule' | 'override';
  obb: OBB;
  built: OBB | null;
  builtFootprint: string | null;
  height: number;
  builtHeight: number | null;
  state: SlotState;
  stateSource: 'default' | 'user' | 'auto' | 'inherited';
  annotation: Annotation | null;
  chainDepth: number;
  pathLength: number;
  branch: boolean;
  band: Band;
  score: Score;
  flags: SlotFlag[];
}

export interface GenerateParcelResult {
  slots: Record<string, Slot>;
  order: string[];
  courtTarget: Vec2;
}

// §2.3 "ctx is supplied by the development level" — fills one parcel's volumes inside an
// already-placed, axis-aligned envelope, with neighbouring envelopes as keepout obstacles.
export interface GenerationContext {
  envelope: OBB;
  entryBearing: number;
  neighbours: Obstacle[];
  parcelId: string;
}

const ZERO_SCORE: Score = { total: 0, enclosure: 0, solar: 0, windCourt: 0, windVolume: 0, chain: 0, sprawl: 0, decisive: [] };
const TERM_NAMES: ScoreTerm[] = ['enclosure', 'solar', 'windCourt', 'windVolume', 'chain', 'sprawl'];

function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function normalizeAngle(a: number): number {
  return ((a % 360) + 360) % 360;
}

export function bandFor(chainDepth: number, bandHops: [number, number]): Band {
  return chainDepth < bandHops[0] ? 'public' : chainDepth < bandHops[1] ? 'domestic' : 'intimate';
}

export function stepDown(tier: Tier): Tier {
  return tier === 'primary' ? 'habitable' : tier === 'habitable' ? 'service' : 'service';
}

// §2.6: 'gradient' (default) derives tier from chain depth/branching; 'program' hands tier to the
// user entirely — every volume takes its annotation's tierOverride, else 'habitable'.
function tierFor(depth: number, branch: boolean, params: Params, tierOverride?: Tier): Tier {
  if (tierOverride) return tierOverride;
  if (params.tierRule === 'program') return 'habitable';
  const base: Tier = depth < params.bandHops[0] ? 'primary' : depth < params.bandHops[1] ? 'habitable' : 'service';
  return branch ? stepDown(base) : base;
}

function shapeFor(index: number, branch: boolean): Shape {
  if (branch) return 'square';
  return index % 2 === 0 ? 'bar' : 'square';
}

function annotationFor(slotId: string, annotations: Annotation[]): Annotation | undefined {
  return annotations.find((a) => 'slotId' in a.bind && a.bind.slotId === slotId && a.pinned);
}

// §2.3.1 seed angle: solved with enclosure/chain/sprawl at zero (no field yet) — solar and wind only.
function solveSeedAngle(fpDef: Footprint, params: Params): number {
  let best = 0;
  let bestScore = -Infinity;
  for (let angle = 0; angle < 360; angle += params.rotation.angleStep) {
    const obb: OBB = { c: { x: 0, y: 0 }, w: fpDef.w, d: fpDef.d, angle };
    const solar = solarTerm(fpDef.shape, obb, params.rotation.solarTolerance);
    const windVolume = windVolumeTerm(fpDef.shape, obb, params.wind.bearingFrom);
    const total = params.rotation.weights.solar * solar + params.rotation.weights.windVolume * windVolume;
    if (total > bestScore) {
      bestScore = total;
      best = angle;
    }
  }
  return best;
}

// §2.3.1 The seed. `ctx` (development level, §2.9) overrides the seed's position (the envelope
// centre, not the world origin) and entry bearing (the parcel's own continuous entry bearing, not
// the global default) — everything else about the seed solve is unchanged.
function placeSeed(fpDef: Footprint, angle: number, params: Params, annotations: Annotation[], site?: Site, ctx?: GenerationContext): { slot: Slot; courtTarget: Vec2 } {
  const centre = ctx ? ctx.envelope.c : site ? { x: site.placement.tx, y: site.placement.ty } : { x: 0, y: 0 };
  const entryBearing = ctx?.entryBearing ?? params.entryBearing;
  const obb: OBB = { c: centre, w: fpDef.w, d: fpDef.d, angle };

  const fs = faces(obb, 'V0');
  const entryDir = normalizeAngle(90 - entryBearing);
  let entryFace: FaceIndex = 0;
  let bestDiff = Infinity;
  for (const f of fs) {
    const faceAngle = normalizeAngle(f.index * 90 + angle);
    const diff = Math.min(Math.abs(faceAngle - entryDir), 360 - Math.abs(faceAngle - entryDir));
    if (diff < bestDiff) {
      bestDiff = diff;
      entryFace = f.index;
    }
  }

  const oppositeBearing = (entryBearing + 180) % 360;
  const dir = { x: Math.sin((oppositeBearing * Math.PI) / 180), y: Math.cos((oppositeBearing * Math.PI) / 180) };
  const halfDepthAlongEntry = entryFace === 0 || entryFace === 2 ? fpDef.w / 2 : fpDef.d / 2;
  const distanceOut = halfDepthAlongEntry + 4 * params.courtSeedModules;
  const courtTarget: Vec2 = { x: obb.c.x + dir.x * distanceOut, y: obb.c.y + dir.y * distanceOut };

  const override = annotationFor('V0', annotations);
  const seedTier = tierFor(0, false, params, override?.tierOverride);

  const slot: Slot = {
    id: 'V0',
    level: 'volume',
    parcelId: ctx?.parcelId ?? 'P0',
    index: 0,
    parentId: null,
    attach: null,
    footprint: fpDef.id,
    tier: seedTier,
    tierSource: override?.tierOverride ? 'override' : 'rule',
    shape: fpDef.shape,
    obb,
    built: null,
    builtFootprint: null,
    height: heightFor(seedTier, obb.angle, params.heightByTier),
    builtHeight: null,
    state: 'full',
    stateSource: 'default',
    annotation: null,
    chainDepth: 0,
    pathLength: 0,
    branch: false,
    band: bandFor(0, params.bandHops),
    score: ZERO_SCORE,
    flags: fpDef.flags.includes('span_exceeds_16') ? ['seed', 'span_exceeds_16'] : ['seed'],
  };
  return { slot, courtTarget };
}

function freeFaces(parent: Slot, field: Slot[]): FaceIndex[] {
  const used = new Set(field.filter((s) => s.parentId === parent.id).map((s) => s.attach!.parentFace));
  return ([0, 1, 2, 3] as FaceIndex[]).filter((f) => !used.has(f));
}

// Exported for development.ts's envelope-level accretion loop (§2.9), which reuses the same
// offset/gap sampling as the volume-level loop.
export function offsetsFor(pfLength: number, ofLength: number, count: number): number[] {
  const bound = ((pfLength + ofLength) / 2) * 0.6;
  if (count <= 1) return [0];
  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    out.push(-bound + t * 2 * bound);
  }
  return out;
}

export function gapSamplesFor(gap: { min: number; max: number }, count: number): number[] {
  if (count <= 1) return [gap.min];
  const out: number[] = [];
  for (let i = 0; i < count; i++) out.push(gap.min + (i / (count - 1)) * (gap.max - gap.min));
  return out;
}

// §2.3: "(-45, 45] step angleStep." Enumerated by decreasing |angle| — the spec leaves the
// enumeration order to the implementer (it only fixes the *tie-break rule*, "lower index in
// enumeration order"); ordering by |angle| descending means that when candidates genuinely tie on
// score (a wide, flat plateau in solar/windVolume, which is by design — §0.5 item 3), the more
// rotated candidate wins the tie rather than the least-rotated one. Least-rotated-first was
// pushing relAngle=5 (the boundary T0.4 forbids) to win ties that could equally be won by any
// angle on the plateau.
function anglesFor(angleStep: number): number[] {
  const out: number[] = [];
  for (let a = -45 + angleStep; a <= 45 + 1e-9; a += angleStep) out.push(a);
  out.sort((a, b) => Math.abs(b) - Math.abs(a));
  return out;
}

// §2.3.2 Placement of one candidate. Exported for resolve.ts's §2.8 'scaled' substitution, which
// re-places a smaller footprint at an already-accepted slot's exact attachment.
export function place(
  parentObb: OBB,
  pfIndex: FaceIndex,
  fpW: number,
  fpD: number,
  ofIndex: FaceIndex,
  lateral: number,
  gapDist: number,
  relDeg: number,
): { obb: OBB; pfMid: Vec2; ofMid: Vec2 } {
  const pf = faces(parentObb)[pfIndex];
  const m = { x: (pf.a.x + pf.b.x) / 2, y: (pf.a.y + pf.b.y) / 2 };
  const n = pf.normal;
  const t = { x: -n.y, y: n.x };
  const q = { x: m.x + n.x * gapDist + t.x * lateral, y: m.y + n.y * gapDist + t.y * lateral };

  const parentFaceAngle = normalizeAngle(pfIndex * 90 + parentObb.angle);
  const targetNormalAngle = normalizeAngle(parentFaceAngle + 180 + relDeg);
  const childAngle = normalizeAngle(targetNormalAngle - ofIndex * 90);

  const ofBaseLocal: [number, number] =
    ofIndex === 0 ? [fpW / 2, 0] : ofIndex === 1 ? [0, fpD / 2] : ofIndex === 2 ? [-fpW / 2, 0] : [0, -fpD / 2];
  const rad = (childAngle * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const ofWorldOffset = { x: ofBaseLocal[0] * cos - ofBaseLocal[1] * sin, y: ofBaseLocal[0] * sin + ofBaseLocal[1] * cos };
  const centre = { x: q.x - ofWorldOffset.x, y: q.y - ofWorldOffset.y };

  return { obb: { c: centre, w: fpW, d: fpD, angle: childAngle }, pfMid: m, ofMid: q };
}

// §2.3.3 Validity. Also keeps the court target `P0` (§2.3.1) clear: P0 is the point the enclosure
// term is solving to surround (§2.5), not ground available to build on — a candidate that covers
// it would silently zero out its own view point (dt collapses to 0, area to 0) for the rest of the
// run, leaving the objective with no enclosure signal until a new pocket happens to form.
function isValid(childObb: OBB, parent: Slot, pfMid: Vec2, ofMid: Vec2, field: Slot[], gapMin: number, courtTarget: Vec2, site?: Site, ctx?: GenerationContext): boolean {
  if (contains(childObb, courtTarget)) return false;
  for (const s of field) {
    if (overlaps(childObb, s.obb)) return false;
  }
  for (const s of field) {
    if (s.id === parent.id) continue;
    if (separation(childObb, s.obb) < gapMin) return false;
  }
  for (const s of field) {
    if (s.id === parent.id) continue;
    if (segmentBlockedByVolume(pfMid, ofMid, s.obb)) return false;
  }
  // §2.3.3: "any corner outside site.boundary or outside ctx.envelope (development level)."
  if (ctx) {
    if (!insideBoundary(childObb, corners(ctx.envelope))) return false;
    for (const o of ctx.neighbours) {
      if (distToObstacle(childObb, o) < o.clearance) return false;
    }
  }
  if (site) {
    if (site.boundary && !insideBoundary(childObb, site.boundary)) return false;
    for (const o of site.obstacles) {
      // 'soft' obstacles are resolved post-hoc (resolve.ts's tier-ladder substitution, §2.8) —
      // avoiding them outright at generation time would pre-empt the substitution Gate 5 tests.
      if (o.kind === 'soft') continue;
      if (distToObstacle(childObb, o) < o.clearance) return false;
    }
  }
  return true;
}

interface Candidate {
  obb: OBB;
  footprintId: string;
  shape: Shape;
  tier: Tier;
  parent: Slot;
  parentFace: FaceIndex;
  ownFace: FaceIndex;
  lateral: number;
  gap: number;
  relAngle: number;
  terms: Omit<Score, 'total' | 'decisive'>;
  total: number;
}

// §2.3 nested enumeration + §2.4 scoring. Returns the argmax and, cheaply, which terms were
// decisive (§0.5 item 9): re-run the argmax over the cached candidate scores with each weight
// zeroed in turn.
function findBestCandidate(
  field: Slot[],
  ctx: ScoreContext,
  params: Params,
  annotations: Annotation[],
  n: number,
  courtTarget: Vec2,
  site?: Site,
  genCtx?: GenerationContext,
): { winner: Candidate; decisive: ScoreTerm[] } | null {
  const candidates: Candidate[] = [];
  const pinned = annotations.find((a) => 'slotId' in a.bind && a.bind.slotId === `V${n}` && a.pinned);

  for (const parent of field) {
    const depth = parent.chainDepth + 1;
    for (const pfIndex of freeFaces(parent, field)) {
      const branch = parent.id !== ctx.prevId;
      const tier = tierFor(depth, branch, params, pinned?.tierOverride);
      const shape = pinned?.footprintOverride ? footprintById(pinned.footprintOverride).shape : shapeFor(n, branch);
      const footprintsToTry = pinned?.footprintOverride ? [footprintById(pinned.footprintOverride)] : footprintsOf(tier, shape);
      const gapRange = pinned?.gapOverride !== undefined ? { min: pinned.gapOverride, max: pinned.gapOverride } : params.gap;

      for (const fpEntry of footprintsToTry) {
        for (const ofIndex of fpEntry.attachFaces) {
          const pf = faces(parent.obb)[pfIndex];
          const ofLength = ofIndex === 0 || ofIndex === 2 ? fpEntry.d : fpEntry.w;
          for (const lateral of offsetsFor(pf.length, ofLength, params.rotation.offsets)) {
            for (const gapDist of gapSamplesFor(gapRange, params.rotation.gapSamples)) {
              for (const rel of anglesFor(params.rotation.angleStep)) {
                const { obb, pfMid, ofMid } = place(parent.obb, pfIndex, fpEntry.w, fpEntry.d, ofIndex as FaceIndex, lateral, gapDist, rel);
                if (!isValid(obb, parent, pfMid, ofMid, field, params.gap.min, courtTarget, site, genCtx)) continue;
                const achievedGap = separation(obb, parent.obb);
                if (achievedGap < gapRange.min || achievedGap > gapRange.max) continue;

                const terms = scoreCandidate(obb, fpEntry.shape, ctx, ofMid);
                terms.chain = chainTermFor(parent.id, ctx);
                const total = weightedTotal(terms, params.rotation.weights);

                candidates.push({
                  obb,
                  footprintId: fpEntry.id,
                  shape: fpEntry.shape,
                  tier,
                  parent,
                  parentFace: pfIndex,
                  ownFace: ofIndex as FaceIndex,
                  lateral,
                  gap: achievedGap,
                  relAngle: rel,
                  terms,
                  total,
                });
              }
            }
          }
        }
      }
    }
  }

  if (candidates.length === 0) return null;

  let winnerIdx = 0;
  for (let i = 1; i < candidates.length; i++) {
    if (candidates[i]!.total > candidates[winnerIdx]!.total) winnerIdx = i;
  }

  const decisive: ScoreTerm[] = [];
  for (const term of TERM_NAMES) {
    const zeroed = { ...params.rotation.weights, [term]: 0 };
    let altIdx = 0;
    for (let i = 1; i < candidates.length; i++) {
      if (weightedTotal(candidates[i]!.terms, zeroed) > weightedTotal(candidates[altIdx]!.terms, zeroed)) altIdx = i;
    }
    if (altIdx !== winnerIdx) decisive.push(term);
  }

  return { winner: candidates[winnerIdx]!, decisive };
}

export function generateParcel(params: Params, annotations: Annotation[] = [], site?: Site, ctx?: GenerationContext): GenerateParcelResult {
  const fpDef = resolveSeedFootprint(params.seedFootprint);
  const seedAngle = solveSeedAngle(fpDef, params);
  const { slot: seed, courtTarget } = placeSeed(fpDef, seedAngle, params, annotations, site, ctx);
  const slots: Record<string, Slot> = { [seed.id]: seed };
  const order: string[] = [seed.id];

  let prev = seed;
  let prevPrev: Slot | null = null;
  let runningFootprintArea = fpDef.area;

  for (let n = 1; n < params.candidateCount; n++) {
    const field = order.map((id) => slots[id]!);
    const fieldObbs = field.map((s) => s.obb);
    const scoreCtx = buildScoreContext(fieldObbs, courtTarget, prev.id, prevPrev?.id ?? null, runningFootprintArea, params, ctx?.envelope);

    const result = findBestCandidate(field, scoreCtx, params, annotations, n, courtTarget, site, ctx);
    if (!result) break; // fieldExhausted

    const { winner, decisive } = result;
    const chainDepth = winner.parent.chainDepth + 1;
    const branch = winner.parent.id !== prev.id;
    const fpEntry = footprintById(winner.footprintId);

    const slot: Slot = {
      id: `V${n}`,
      level: 'volume',
      parcelId: ctx?.parcelId ?? 'P0',
      index: n,
      parentId: winner.parent.id,
      attach: { parentFace: winner.parentFace, ownFace: winner.ownFace, lateral: winner.lateral, gap: winner.gap, relAngle: winner.relAngle },
      footprint: winner.footprintId,
      tier: winner.tier,
      tierSource: 'rule',
      shape: winner.shape,
      obb: winner.obb,
      built: null,
      builtFootprint: null,
      height: heightFor(winner.tier, winner.obb.angle, params.heightByTier),
      builtHeight: null,
      state: 'full',
      stateSource: 'default',
      annotation: null,
      chainDepth,
      pathLength: winner.parent.pathLength + dist(winner.obb.c, winner.parent.obb.c),
      branch,
      band: bandFor(chainDepth, params.bandHops),
      score: { ...winner.terms, total: winner.total, decisive },
      flags: fpEntry.flags.includes('span_exceeds_16') ? ['span_exceeds_16'] : [],
    };

    slots[slot.id] = slot;
    order.push(slot.id);
    runningFootprintArea += fpEntry.area;
    prevPrev = prev;
    prev = slot;
  }

  return { slots, order, courtTarget };
}
