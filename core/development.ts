// §2.9 Development level — the same accretion grammar, envelope-first. Parcels are placed as
// axis-aligned envelopes (rotation frozen, R9) with the same accretion loop, gradient and states;
// each envelope is then filled by a normal (fully rotation-solving) generateParcel call, seeded
// from that parcel's own continuous entry bearing.
import {
  bandFor,
  gapSamplesFor,
  generateParcel,
  offsetsFor,
  place,
  type Annotation,
  type GenerationContext,
  type Slot,
} from './accrete.js';
import { contains, distancePointToOBB, faces, insideBoundary, overlaps, segmentBlockedByVolume, separation } from './geom.js';
import { buildScoreContext, chainTermFor, scoreCandidate, weightedTotal, type Score } from './objective.js';
import type { Band, FaceIndex, OBB, Obstacle, Params, Site, Vec2 } from './params.js';

export interface Parcel {
  id: string;
  level: 'parcel';
  envelope: OBB; // angle always 0 (R9)
  entryFace: FaceIndex;
  entryBearing: number; // continuous — the actual approach direction, not a face normal
  parentId: string | null;
  chainDepth: number;
  band: Band;
  interior: boolean; // every envelope face has another envelope within 2*laneWidth
  slots: Record<string, Slot>;
  order: string[];
}

export interface Development {
  id: string;
  level: 'development';
  parcels: string[];
  entry: Vec2;
}

export interface DevelopmentResult {
  development: Development;
  parcels: Record<string, Parcel>;
}

function normalizeAngle(a: number): number {
  return ((a % 360) + 360) % 360;
}

function round4(x: number): number {
  return Math.round(x / 4) * 4;
}

// §0.5 item 7: "a square of side sqrt(packingFactor * sum default-parcel footprint area)."  "The
// default parcel" is one single-parcel run at these same params (no site, no ctx) — Appendix A's
// worked example (candidateCount 10, gradient tiers) is exactly this computation.
function envelopeSide(params: Params): number {
  const { slots, order } = generateParcel(params);
  let area = 0;
  for (const id of order) area += slots[id]!.obb.w * slots[id]!.obb.d;
  return round4(Math.sqrt(params.development!.packingFactor * area));
}

interface EnvelopeFootprint {
  w: number;
  d: number;
}

function envelopePalette(E: number): EnvelopeFootprint[] {
  return [
    { w: E, d: E },
    { w: E, d: 1.5 * E },
    { w: 1.5 * E, d: E },
  ];
}

interface EnvelopeAttach {
  parentFace: FaceIndex;
  ownFace: FaceIndex;
  lateral: number;
  gap: number;
  laneMidpoint: Vec2; // midpoint between this envelope's attaching face and its parent's face
}

interface EnvelopeNode {
  id: string;
  obb: OBB; // angle always 0
  parentId: string | null;
  attach: EnvelopeAttach | null;
  chainDepth: number;
}

function placeSeedEnvelope(E: number, entryBearing: number, site: Site | undefined): { obb: OBB; entryFace: FaceIndex; entry: Vec2 } {
  const centre = site ? { x: site.placement.tx, y: site.placement.ty } : { x: 0, y: 0 };
  const obb: OBB = { c: centre, w: E, d: E, angle: 0 };
  const entryFace = nearestFace(obb, entryBearing);
  const entry = faceMidpoint(obb, entryFace);
  return { obb, entryFace, entry };
}

function nearestFace(obb: OBB, bearing: number): FaceIndex {
  const dir = normalizeAngle(90 - bearing);
  let best: FaceIndex = 0;
  let bestDiff = Infinity;
  for (const f of faces(obb)) {
    const faceAngle = normalizeAngle(f.index * 90 + obb.angle);
    const diff = Math.min(Math.abs(faceAngle - dir), 360 - Math.abs(faceAngle - dir));
    if (diff < bestDiff) {
      bestDiff = diff;
      best = f.index;
    }
  }
  return best;
}

function faceMidpoint(obb: OBB, index: FaceIndex): Vec2 {
  const f = faces(obb)[index];
  return { x: (f.a.x + f.b.x) / 2, y: (f.a.y + f.b.y) / 2 };
}

function freeEnvelopeFaces(parent: EnvelopeNode, field: EnvelopeNode[]): FaceIndex[] {
  const used = new Set(field.filter((n) => n.parentId === parent.id).map((n) => n.attach!.parentFace));
  return ([0, 1, 2, 3] as FaceIndex[]).filter((f) => !used.has(f));
}

// Keeps the commons target clear for the same reason volumes keep their court target clear
// (§2.3.3): covering it would zero out its own view point for the rest of the run.
function envelopeValid(childObb: OBB, parent: EnvelopeNode, pfMid: Vec2, ofMid: Vec2, field: EnvelopeNode[], gapMin: number, commonsTarget: Vec2, site: Site | undefined): boolean {
  if (contains(childObb, commonsTarget)) return false;
  for (const n of field) {
    if (overlaps(childObb, n.obb)) return false;
  }
  for (const n of field) {
    if (n.id === parent.id) continue;
    if (separation(childObb, n.obb) < gapMin) return false;
  }
  for (const n of field) {
    if (n.id === parent.id) continue;
    if (segmentBlockedByVolume(pfMid, ofMid, n.obb)) return false;
  }
  if (site?.boundary && !insideBoundary(childObb, site.boundary)) return false;
  return true;
}

// Below this, a candidate's enclosure term is treated as "no live pocket signal" (saturated).
// scoreCandidate's enclosure is an area-weighted average of per-view deltas that are exactly 0.0
// in floating point when every view is already at or past enclosureTarget from every candidate, so
// a tight epsilon (rather than 0 itself) still catches that case without over-triggering on a
// genuinely-small-but-real signal.
const CLOSURE_ENCLOSURE_EPSILON = 1e-9;
// Matches enclosure's own weight (1.0) — closure is the term that takes over enclosure's job once
// enclosure itself has nothing left to say, so giving it the same order of magnitude rather than
// something cranked past the rest of the objective. Verified empirically (cli/gate6.ts): 1.0
// reliably produces >= 1 interior parcel at defaults; half that (0.5) does not.
const CLOSURE_WEIGHT = 1.0;

// §2.9 accretion loop over envelopes: rotation frozen (angles = [0]), gap = {laneWidth,
// 1.5*laneWidth}, weights {enclosure 1.0, chain 0.2, sprawl 0.3, solar/wind 0}. Structurally the
// same loop as §2.3's volume-level accretion, reusing its scoring machinery (objective.ts is
// generic over any OBB field) — kept as its own smaller loop rather than folded into
// `generateParcel` because envelopes have no tier/shape/palette concept to share.
//
// Closure term (not in the spec text — added to fix a hard Gate 6 failure): once 2-3 envelopes are
// placed, every view point the objective can see is already fully saturated from every reachable
// candidate's horizon, so `enclosure` reads exactly 0 for the rest of the run — the same "small
// term becomes the sole decider once the main signal goes flat" failure T0.4 caught at the volume
// level (§0.5 item 3, fixed via the sprawl clamp and windVolume plateau in objective.ts). Here the
// surviving term is `chain`, which unconditionally rewards extending the frontier, locking the
// field into a straight line that can never loop back to produce an interior parcel. This mirrors
// §2.3.1's courtSeedModules bootstrap — which gives the chain a reason to curl *before* any pocket
// exists — but triggers on the opposite condition: it activates only once enclosure has hit (near)
// zero for every reachable candidate at a placement, and rewards proximity to the nearest
// already-placed envelope that isn't the candidate's own attaching parent. It is computed as a
// flat addition to `total` rather than folded into objective.ts's shared `Score`/weights (which
// `generateParcel`'s volume-level loop also uses) so Gate 0-5's already-validated behavior is
// provably untouched — this term only exists inside this loop.
function accreteEnvelopes(params: Params, site: Site | undefined): { nodes: Record<string, EnvelopeNode>; order: string[]; entry: Vec2 } {
  const dev = params.development!;
  const E = envelopeSide(params);
  const gap = { min: dev.laneWidth, max: 1.5 * dev.laneWidth };
  const weights = { enclosure: 1.0, solar: 0, windCourt: 0, windVolume: 0, chain: 0.2, sprawl: 0.3 };
  const envParams: Params = { ...params, rotation: { ...params.rotation, weights } };

  const seedPlacement = placeSeedEnvelope(E, dev.entryBearing, site);
  // §2.5's analogue at this level: a commons pocket target on the far side of the seed envelope
  // from the entry, so the first pockets have something to enclose before a real one exists. No
  // lane-target-distance parameter is given (courtSeedModules is a volume-palette unit, not
  // meaningful here), so this scales with laneWidth instead — the equivalent unit at this level.
  const oppositeBearing = (dev.entryBearing + 180) % 360;
  const dir = { x: Math.sin((oppositeBearing * Math.PI) / 180), y: Math.cos((oppositeBearing * Math.PI) / 180) };
  const distanceOut = E / 2 + 2 * dev.laneWidth;
  const commonsTarget = { x: seedPlacement.obb.c.x + dir.x * distanceOut, y: seedPlacement.obb.c.y + dir.y * distanceOut };

  const seed: EnvelopeNode = { id: 'E0', obb: seedPlacement.obb, parentId: null, attach: null, chainDepth: 0 };
  const nodes: Record<string, EnvelopeNode> = { E0: seed };
  const order: string[] = ['E0'];
  let prev = seed;
  let prevPrev: EnvelopeNode | null = null;
  let runningArea = E * E;

  for (let n = 1; n < dev.parcelCount; n++) {
    const field = order.map((id) => nodes[id]!);
    const fieldObbs = field.map((f) => f.obb);
    const scoreCtx = buildScoreContext(fieldObbs, commonsTarget, prev.id, prevPrev?.id ?? null, runningArea, envParams);

    interface Candidate {
      obb: OBB;
      fp: EnvelopeFootprint;
      parent: EnvelopeNode;
      parentFace: FaceIndex;
      lateral: number;
      gap: number;
      laneMidpoint: Vec2;
      enclosure: number;
      baseTotal: number;
    }
    const candidates: Candidate[] = [];

    for (const parent of field) {
      for (const pfIndex of freeEnvelopeFaces(parent, field)) {
        const ofIndex = ((pfIndex + 2) % 4) as FaceIndex;
        for (const fp of envelopePalette(E)) {
          const pf = faces(parent.obb)[pfIndex];
          const ofLength = ofIndex === 0 || ofIndex === 2 ? fp.d : fp.w;
          for (const lateral of offsetsFor(pf.length, ofLength, params.rotation.offsets)) {
            for (const gapDist of gapSamplesFor(gap, params.rotation.gapSamples)) {
              const { obb, pfMid, ofMid } = place(parent.obb, pfIndex, fp.w, fp.d, ofIndex, lateral, gapDist, 0);
              if (!envelopeValid(obb, parent, pfMid, ofMid, field, gap.min, commonsTarget, site)) continue;
              const achievedGap = separation(obb, parent.obb);
              if (achievedGap < gap.min || achievedGap > gap.max) continue;

              const terms = scoreCandidate(obb, 'square', scoreCtx, ofMid);
              terms.chain = chainTermFor(parent.id, scoreCtx);
              const baseTotal = weightedTotal(terms, weights);
              const laneMidpoint = { x: (pfMid.x + ofMid.x) / 2, y: (pfMid.y + ofMid.y) / 2 };
              candidates.push({ obb, fp, parent, parentFace: pfIndex, lateral, gap: achievedGap, laneMidpoint, enclosure: terms.enclosure, baseTotal });
            }
          }
        }
      }
    }

    if (candidates.length === 0) break;

    // Closure activates only once no candidate at this placement has any live enclosure signal —
    // while enclosure is still doing useful work, leave it alone.
    const enclosureSaturated = candidates.every((c) => c.enclosure <= CLOSURE_ENCLOSURE_EPSILON);

    let best = candidates[0]!;
    let bestTotal = -Infinity;
    for (const c of candidates) {
      let total = c.baseTotal;
      if (enclosureSaturated) {
        // Exclude the parent *and* grandparent: an ordinary bend in the chain already puts the
        // grandparent within a gap-width or two of any candidate, which would make closure reward
        // routine elbows instead of an actual loop back to a distant, older part of the field.
        const others = field.filter((n) => n.id !== c.parent.id && n.id !== c.parent.parentId);
        if (others.length > 0) {
          const nearestDist = Math.min(...others.map((o) => separation(c.obb, o.obb)));
          const closure = -Math.min(1, nearestDist / (2 * dev.laneWidth));
          total += CLOSURE_WEIGHT * closure;
        }
      }
      if (total > bestTotal) {
        bestTotal = total;
        best = c;
      }
    }
    const node: EnvelopeNode = {
      id: `E${n}`,
      obb: best.obb,
      parentId: best.parent.id,
      attach: { parentFace: best.parentFace, ownFace: ((best.parentFace + 2) % 4) as FaceIndex, lateral: best.lateral, gap: best.gap, laneMidpoint: best.laneMidpoint },
      chainDepth: best.parent.chainDepth + 1,
    };
    nodes[node.id] = node;
    order.push(node.id);
    runningArea += best.fp.w * best.fp.d;
    prevPrev = prev;
    prev = node;
  }

  return { nodes, order, entry: seedPlacement.entry };
}

function bearingFromTo(a: Vec2, b: Vec2): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-9) return 0;
  return normalizeAngle((Math.atan2(dx / len, dy / len) * 180) / Math.PI);
}

// §2.9: every face of p.envelope has another envelope within 2*laneWidth — checked by probing a
// point just outside each face and testing distance to every other envelope.
function isInterior(p: EnvelopeNode, all: EnvelopeNode[], laneWidth: number): boolean {
  return faces(p.obb).every((f) => {
    const probe = { x: (f.a.x + f.b.x) / 2 + f.normal.x * 0.01, y: (f.a.y + f.b.y) / 2 + f.normal.y * 0.01 };
    return all.some((other) => other.id !== p.id && distancePointToOBB(probe, other.obb) < 2 * laneWidth);
  });
}

export function generateDevelopment(params: Params, annotations: Annotation[] = [], site?: Site): DevelopmentResult {
  const dev = params.development!;
  const { nodes, order, entry } = accreteEnvelopes(params, site);

  const parcels: Record<string, Parcel> = {};
  for (let i = 0; i < order.length; i++) {
    const id = order[i]!;
    const node = nodes[id]!;
    const parcelId = `P${i}`;

    const refPoint = node.attach ? node.attach.laneMidpoint : entry;
    const entryBearing = node.parentId === null ? dev.entryBearing : normalizeAngle(bearingFromTo(refPoint, node.obb.c) + 180);
    const entryFace = nearestFace(node.obb, entryBearing);
    const interior = isInterior(node, order.map((oid) => nodes[oid]!), dev.laneWidth);
    const chainDepth = node.chainDepth;
    const band = bandFor(chainDepth, params.bandHops);

    const neighbours: Obstacle[] = order
      .filter((oid) => oid !== id)
      .map((oid) => ({ id: `env-${oid}`, label: `neighbour parcel ${oid}`, kind: 'keepout' as const, clearance: dev.laneWidth / 2, geometry: { polygon: [...cornersOf(nodes[oid]!.obb)] } }));

    const ctx: GenerationContext = { envelope: node.obb, entryBearing, neighbours, parcelId };
    const { slots, order: slotOrder } = generateParcel(params, annotations, site, ctx);

    parcels[parcelId] = {
      id: parcelId,
      level: 'parcel',
      envelope: node.obb,
      entryFace,
      entryBearing,
      parentId: node.parentId ? `P${order.indexOf(node.parentId)}` : null,
      chainDepth,
      band,
      interior,
      slots,
      order: slotOrder,
    };
  }

  return {
    development: { id: 'D0', level: 'development', parcels: Object.keys(parcels), entry },
    parcels,
  };
}

function cornersOf(obb: OBB): [Vec2, Vec2, Vec2, Vec2] {
  const hw = obb.w / 2;
  const hd = obb.d / 2;
  return [
    { x: obb.c.x + hw, y: obb.c.y - hd },
    { x: obb.c.x + hw, y: obb.c.y + hd },
    { x: obb.c.x - hw, y: obb.c.y + hd },
    { x: obb.c.x - hw, y: obb.c.y - hd },
  ];
}

// §2.9: commons voids distinguished from parcel courts by whether the region lies within one
// envelope. Uses the void's centre plus bbox corners as a cheap, good-enough proxy for "every
// cell of the region" (a full per-cell audit would need raster internals extract.ts doesn't
// expose outside voids.ts).
export function classifyVoidLevel(voidCentre: Vec2, voidBbox: { min: Vec2; max: Vec2 }, parcels: Record<string, Parcel>): { level: 'parcel' | 'development'; parcelId?: string } {
  const probes: Vec2[] = [
    voidCentre,
    { x: voidBbox.min.x, y: voidBbox.min.y },
    { x: voidBbox.min.x, y: voidBbox.max.y },
    { x: voidBbox.max.x, y: voidBbox.min.y },
    { x: voidBbox.max.x, y: voidBbox.max.y },
  ];
  for (const [id, p] of Object.entries(parcels)) {
    if (probes.every((pt) => distancePointToOBB(pt, p.envelope) === 0)) return { level: 'parcel', parcelId: id };
  }
  return { level: 'development' };
}
