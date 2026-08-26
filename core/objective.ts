// §2.4 Rotation objective, §2.5 View points (pockets).
import type { OBB, Params, Shape, Vec2 } from './params.js';
import { distancePointToOBB } from './geom.js';
import { buildRaster, cellCenter, cellIndex, type Raster } from './raster.js';
import { distanceTransform2D } from './dt.js';

const DEG2RAD = Math.PI / 180;

function normalizeAngle(a: number): number {
  return ((a % 360) + 360) % 360;
}
function circularDiff(a: number, b: number): number {
  const d = Math.abs(normalizeAngle(a) - normalizeAngle(b));
  return Math.min(d, 360 - d);
}

export interface ViewPoint {
  p: Vec2;
  area: number;
  horizon: number;
  dt: number;
  isP0: boolean;
}

// §2.5 — computed once per placement (not per candidate) from the current field (built and
// unbuilt alike — the field is one consistent set).
export function computeViewPoints(fieldObbs: OBB[], p0: Vec2, params: Params): { views: ViewPoint[]; raster: Raster } {
  const marginFt = 2 * params.gap.max;
  const raster = buildRaster(fieldObbs, marginFt);
  const open = new Uint8Array(raster.cols * raster.rows);
  for (let i = 0; i < open.length; i++) open[i] = raster.SOLID[i] ? 0 : 1;
  // Distance transform to SOLID: feature = SOLID cells (distance 0 there).
  const sq = distanceTransform2D(raster.SOLID, raster.cols, raster.rows);

  const dtAt = (col: number, row: number): number => Math.sqrt(sq[cellIndex(raster, col, row)]!) * raster.cell;

  // Local maxima (8-neighbour), DT >= minCourtRadius, within 2*gap.max of >= 2 field volumes.
  const nearTwoRadius = 2 * params.gap.max;
  interface Peak {
    p: Vec2;
    dt: number;
  }
  const peaks: Peak[] = [];
  for (let row = 0; row < raster.rows; row++) {
    for (let col = 0; col < raster.cols; col++) {
      const idx = cellIndex(raster, col, row);
      if (!open[idx]) continue;
      const here = dtAt(col, row);
      if (here < params.extraction.minCourtRadius) continue;
      let isMax = true;
      for (let dr = -1; dr <= 1 && isMax; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (dr === 0 && dc === 0) continue;
          const nc = col + dc;
          const nr = row + dr;
          if (nc < 0 || nc >= raster.cols || nr < 0 || nr >= raster.rows) continue;
          if (dtAt(nc, nr) > here) {
            isMax = false;
            break;
          }
        }
      }
      if (!isMax) continue;

      const p = cellCenter(raster, col, row);
      const nearCount = fieldObbs.filter((o) => distancePointToOBB(p, o) <= nearTwoRadius).length;
      if (nearCount < 2) continue;
      peaks.push({ p, dt: here });
    }
  }
  peaks.sort((a, b) => b.dt - a.dt);
  const top = peaks.slice(0, 5);

  const views: ViewPoint[] = top.map((peak) => ({
    p: peak.p,
    area: Math.PI * peak.dt * peak.dt,
    horizon: Math.max(params.sightline.horizonMin, params.sightline.horizonFactor * 2 * peak.dt),
    dt: peak.dt,
    isP0: false,
  }));

  // §2.5 step 4: P0 stays a view point until a DT maximum lies within 4*courtSeedModules of it.
  const replaceRadius = 4 * params.courtSeedModules;
  const replaced = top.some((peak) => Math.hypot(peak.p.x - p0.x, peak.p.y - p0.y) <= replaceRadius);
  if (!replaced) {
    const cell = worldToCellClamped(raster, p0);
    const dtHere = dtAt(cell.col, cell.row);
    views.push({
      p: p0,
      area: Math.PI * dtHere * dtHere,
      horizon: Math.max(params.sightline.horizonMin, params.sightline.horizonFactor * 2 * dtHere),
      dt: dtHere,
      isP0: true,
    });
  }

  return { views, raster };
}

function worldToCellClamped(r: Raster, p: Vec2): { col: number; row: number } {
  const col = Math.max(0, Math.min(r.cols - 1, Math.floor((p.x - r.minX) / r.cell)));
  const row = Math.max(0, Math.min(r.rows - 1, Math.floor((p.y - r.minY) / r.cell)));
  return { col, row };
}

// Ray (origin, world direction) vs one OBB, slab method in the OBB's local frame. Returns the
// entry distance, or null if it misses.
function rayHitsOBB(origin: Vec2, dirX: number, dirY: number, obb: OBB): number | null {
  const rad = -obb.angle * DEG2RAD;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const ox = origin.x - obb.c.x;
  const oy = origin.y - obb.c.y;
  const lox = ox * cos - oy * sin;
  const loy = ox * sin + oy * cos;
  const ldx = dirX * cos - dirY * sin;
  const ldy = dirX * sin + dirY * cos;
  const hw = obb.w / 2;
  const hd = obb.d / 2;

  let tmin = -Infinity;
  let tmax = Infinity;
  if (Math.abs(ldx) < 1e-12) {
    if (lox < -hw || lox > hw) return null;
  } else {
    let t1 = (-hw - lox) / ldx;
    let t2 = (hw - lox) / ldx;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
  }
  if (Math.abs(ldy) < 1e-12) {
    if (loy < -hd || loy > hd) return null;
  } else {
    let t1 = (-hd - loy) / ldy;
    let t2 = (hd - loy) / ldy;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
  }
  if (tmax < tmin) return null;
  const t = tmin >= 0 ? tmin : tmax;
  return t >= 0 ? t : null;
}

// bearing 0..360, compass -> world unit vector, per §1.1.
function bearingVec(bearingDeg: number): { x: number; y: number } {
  const rad = (bearingDeg * Math.PI) / 180;
  return { x: Math.sin(rad), y: Math.cos(rad) };
}

// Results-preserving pre-filter: an OBB whose bounding circle can't reach the horizon from this
// view point can never be hit, so it's dropped before the O(rays x obbs) inner loop rather than
// tested per ray.
function reachableObbs(view: ViewPoint, obbs: OBB[]): OBB[] {
  return obbs.filter((o) => {
    const halfDiag = Math.hypot(o.w / 2, o.d / 2);
    return Math.hypot(o.c.x - view.p.x, o.c.y - view.p.y) - halfDiag <= view.horizon;
  });
}

// §2.4 hit_v: weighted fraction of rays from `view` that strike an OBB in `obbs` within horizon.
// Rays within bearings 240-300 (the low-sun arc) are weighted 1.5, else 1.
function hitFraction(view: ViewPoint, obbs: OBB[], rayCount: number): number {
  const near = reachableObbs(view, obbs);
  let weightedHits = 0;
  let weightedTotal = 0;
  for (let i = 0; i < rayCount; i++) {
    const bearing = (360 * i) / rayCount;
    const weight = bearing >= 240 && bearing <= 300 ? 1.5 : 1;
    const dir = bearingVec(bearing);
    let minT = Infinity;
    for (const obb of near) {
      const t = rayHitsOBB(view.p, dir.x, dir.y, obb);
      if (t !== null && t < minT) minT = t;
    }
    weightedTotal += weight;
    if (minT <= view.horizon) weightedHits += weight;
  }
  return weightedTotal > 0 ? weightedHits / weightedTotal : 0;
}

// §3.8/§2.4 windCourt: unweighted hit fraction restricted to rays within +-45deg of wind.bearingFrom.
function windwardHitFraction(view: ViewPoint, obbs: OBB[], rayCount: number, bearingFrom: number): number {
  const near = reachableObbs(view, obbs);
  let hits = 0;
  let total = 0;
  for (let i = 0; i < rayCount; i++) {
    const bearing = (360 * i) / rayCount;
    if (circularDiff(bearing, bearingFrom) > 45) continue;
    const dir = bearingVec(bearing);
    let minT = Infinity;
    for (const obb of near) {
      const t = rayHitsOBB(view.p, dir.x, dir.y, obb);
      if (t !== null && t < minT) minT = t;
    }
    total++;
    if (minT <= view.horizon) hits++;
  }
  return total > 0 ? hits / total : 0;
}

function plateau(x: number, tol: number): number {
  return x <= tol ? 0 : (x - tol) / (90 - tol);
}

export function longAxisBearingOf(obb: OBB): number {
  return normalizeAngle(90 - obb.angle) % 180;
}

// Standalone solar/windVolume terms (§2.4), reused by the seed's angle solve (which only uses
// these two — enclosure/chain/sprawl are zero for the seed since no field exists yet to enclose).
export function solarTerm(shape: Shape, obb: OBB, solarTolerance: number): number {
  if (shape !== 'bar') return 0;
  return -plateau(Math.abs(longAxisBearingOf(obb) - 90), solarTolerance);
}

// Squares' domain for bestDelta is [0, 45] (4-fold face symmetry); 15 is the same proportion of
// that range (1/3) as the bar windVolume term's 30deg tolerance is of its own [0, 90] domain.
const SQUARE_WIND_TOLERANCE = 15;

export function windVolumeTerm(shape: Shape, obb: OBB, bearingFrom: number): number {
  if (shape === 'square') {
    let bestDelta = 45;
    for (let i = 0; i < 4; i++) {
      const faceBearing = normalizeAngle(90 - (obb.angle + i * 90));
      bestDelta = Math.min(bestDelta, circularDiff(faceBearing, bearingFrom));
    }
    // Corner-into-wind (bestDelta = 45) is a single sharp global optimum in the unplateaued
    // formula, which — same failure mode as solar (§0.5 item 3) — pulls every square toward the
    // identical absolute angle whenever enclosure/windCourt are flat (T0.4 caught this: two
    // unrelated squares landing on the exact same angle). Plateau it the same way solar and the
    // bar windVolume term already are, so squares keep a zero-cost band to vary inside once the
    // neighbour term goes quiet, instead of collapsing onto one angle.
    const x = 45 - bestDelta; // 0 at the optimum, 45 at worst (face-on)
    return x <= SQUARE_WIND_TOLERANCE ? 0 : -(x - SQUARE_WIND_TOLERANCE) / (45 - SQUARE_WIND_TOLERANCE);
  }
  const longAxisBearing = longAxisBearingOf(obb);
  const diff = Math.min(Math.abs(longAxisBearing - (bearingFrom % 180)), 180 - Math.abs(longAxisBearing - (bearingFrom % 180)));
  return -plateau(diff, 30);
}

export type ScoreTerm = 'enclosure' | 'solar' | 'windCourt' | 'windVolume' | 'chain' | 'sprawl';

export interface Score {
  total: number;
  enclosure: number;
  solar: number;
  windCourt: number;
  windVolume: number;
  chain: number;
  sprawl: number;
  decisive: ScoreTerm[];
}

export interface ScoreContext {
  views: ViewPoint[];
  hitWithoutByView: number[]; // precomputed once per placement
  windwardWithoutByView: number[];
  fieldObbs: OBB[];
  centroid: Vec2;
  envelopeHalf: number;
  prevId: string;
  prevPrevId: string | null;
  params: Params;
}

// Precompute the once-per-placement baseline (view points + "without candidate" hit fractions).
// prevId/prevPrevId are placement-level (constant across all candidates for this placement) —
// needed for the chain term, which depends only on which parent a candidate picks.
export function buildScoreContext(
  fieldObbs: OBB[],
  p0: Vec2,
  prevId: string,
  prevPrevId: string | null,
  runningFootprintArea: number,
  params: Params,
  envelope?: OBB,
): ScoreContext {
  const { views } = computeViewPoints(fieldObbs, p0, params);
  const rays = params.rotation.rays;
  const hitWithoutByView = views.map((v) => hitFraction(v, fieldObbs, rays));
  const windwardWithoutByView = views.map((v) => windwardHitFraction(v, fieldObbs, rays, params.wind.bearingFrom));

  let cx = 0;
  let cy = 0;
  for (const o of fieldObbs) {
    cx += o.c.x;
    cy += o.c.y;
  }
  const centroid = { x: cx / fieldObbs.length, y: cy / fieldObbs.length };

  // Sprawl's envelopeHalf (§2.4): "ctx.envelope half-diagonal, or sqrt(packingFactor * Sigma
  // default area)/2 in a single-parcel run." When a parcel envelope is known (filling a parcel's
  // volumes inside it, §2.9), use its own half-diagonal directly. Otherwise (a standalone
  // single-parcel run, no enclosing envelope) fall back to the running accumulated footprint area
  // as a causally-available proxy, with a floor so the term isn't degenerate on the first few
  // placements.
  let envelopeHalf: number;
  if (envelope) {
    envelopeHalf = Math.hypot(envelope.w, envelope.d) / 2;
  } else {
    const packingFactor = params.development?.packingFactor ?? 3;
    envelopeHalf = Math.sqrt(packingFactor * Math.max(runningFootprintArea, 400)) / 2;
  }

  return { views, hitWithoutByView, windwardWithoutByView, fieldObbs, centroid, envelopeHalf, prevId, prevPrevId, params };
}

// §2.4 — score one candidate. `weights` is passed separately (not always params.rotation.weights)
// so the decisive-term re-max can zero one weight without mutating params.
export function scoreCandidate(
  obb: OBB,
  shape: Shape,
  ctx: ScoreContext,
  sprawlPoint: Vec2 = obb.c,
): Omit<Score, 'total' | 'decisive'> {
  const { views, hitWithoutByView, windwardWithoutByView, fieldObbs, centroid, envelopeHalf, params } = ctx;
  const rays = params.rotation.rays;
  const withObbs = [...fieldObbs, obb];

  let encNum = 0;
  let encDen = 0;
  let wcNum = 0;
  let wcDen = 0;
  const target = params.rotation.enclosureTarget;
  for (let i = 0; i < views.length; i++) {
    const v = views[i]!;
    const hitWith = hitFraction(v, withObbs, rays);
    encNum += v.area * (Math.min(hitWith, target) - Math.min(hitWithoutByView[i]!, target));
    encDen += v.area;

    const wcWith = windwardHitFraction(v, withObbs, rays, params.wind.bearingFrom);
    wcNum += v.area * (wcWith - windwardWithoutByView[i]!);
    wcDen += v.area;
  }
  const enclosure = encDen > 0 ? encNum / encDen : 0;
  const windCourt = wcDen > 0 ? wcNum / wcDen : 0;

  const solar = solarTerm(shape, obb, params.rotation.solarTolerance);
  const windVolume = windVolumeTerm(shape, obb, params.wind.bearingFrom);
  // Measured from the attach point, not the rotated centre: `place()` anchors rotation at the
  // attaching face, so as |relAngle| grows the centre swings off to the side of that fixed point —
  // sprawl computed from obb.c would then covertly penalise rotation itself (fighting R3, "rotation
  // is never dialled") any time it's the only term left to decide a placement. The attach point
  // depends on which face/lateral/gap was chosen, not on the rotation solved for it.
  // Clamped to [-1, 1] per §2.4's "all terms are in [-1, 1] before weighting" invariant — early in
  // generation the field is small relative to envelopeHalf, and an unclamped term here swings past
  // -1 and dominates the total, wrongly deciding placements that enclosure/windCourt/windVolume tie on.
  const sprawl = -Math.min(1, Math.hypot(sprawlPoint.x - centroid.x, sprawlPoint.y - centroid.y) / envelopeHalf);
  const chain = 0; // filled in by the caller, which knows parent identity per candidate

  return { enclosure, solar, windCourt, windVolume, chain, sprawl };
}

export function chainTermFor(parentId: string, ctx: ScoreContext): number {
  if (parentId === ctx.prevId) return 1;
  if (ctx.prevPrevId && parentId === ctx.prevPrevId) return 0.5;
  return 0;
}

export function weightedTotal(terms: Omit<Score, 'total' | 'decisive'>, weights: Params['rotation']['weights']): number {
  return (
    weights.enclosure * terms.enclosure +
    weights.solar * terms.solar +
    weights.windCourt * terms.windCourt +
    weights.windVolume * terms.windVolume +
    weights.chain * terms.chain +
    weights.sprawl * terms.sprawl
  );
}
