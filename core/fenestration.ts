// Fenestration addendum v1 + resolutions v2 (spec/fenestration-addendum-v1.md,
// spec/fenestration-resolutions-v2.md). Experimental, opt-in — only reached when `toBuildit` is
// called with `{ fenestration: 'drylands' }` (ui/exports.ts). The plain export path never touches
// this file.
//
// Deliberately does NOT reuse `Opening` (voids.ts) — that's a courtyard-boundary gap, an exterior-
// space concept. This module places wall-face fenestration, which rev 2.0 explicitly disclaims
// ("no wall openings", both spec revisions §7). Hence a new module, a new vocabulary.
import * as SunCalc from 'suncalc';
import type { Vec2 } from './params.js';
import { shadowPolygon, sunPosition, type ShadowCaster } from './sun.js';

// Structural subsets of ui/exports.ts's RenderMass/RenderVoid — core.ts must not depend on ui.ts
// (backwards relative to how the rest of this codebase is layered: ui already depends on core).
// A real RenderMass/RenderVoid satisfies these structurally; nothing here needs the whole shape.
export interface MassLike {
  slotId: string;
  cx: number;
  cy: number;
  w: number;
  d: number;
  angle: number;
  h: number;
}

export interface CourtVoidLike {
  kind: 'court' | 'throat';
  polygon: [number, number][];
}

export type WallSide = 'front' | 'back' | 'left' | 'right';
export type Cardinal = 'N' | 'E' | 'S' | 'W';

// FaceIndex order (params.ts:9): 0=+x, 1=+y, 2=-x, 3=-y, before rotation. Verified against
// shapeit/src/App.jsx's own wall geometry (front=+z, back=-z, right=+x, left=-x local, rotated by
// `rot` about Three.js's Y axis) that `rot: mass.angle` — already how toBuildit maps rotation,
// unchanged by this module — produces IDENTICAL world-facing directions between the two tools when
// this fixed correspondence is used. Not a guess: derived from both tools' own rotation matrices.
const FACE_TO_WALL: Record<0 | 1 | 2 | 3, WallSide> = { 0: 'right', 1: 'back', 2: 'left', 3: 'front' };
const LOCAL_NORMAL: Record<0 | 1 | 2 | 3, Vec2> = { 0: { x: 1, y: 0 }, 1: { x: 0, y: 1 }, 2: { x: -1, y: 0 }, 3: { x: 0, y: -1 } };

export interface WallFace {
  side: WallSide;
  length: number; // ft — the wall's own span (mass.w for front/back, mass.d for left/right)
  normal: Vec2; // plan-space (spaceit x,y), world, post-rotation
  midpoint: Vec2; // plan-space, world
  bearingDeg: number; // true compass bearing of `normal`, 0..360
  cardinal: Cardinal; // nearest of N/E/S/W
  facesCourt: boolean;
  // Door-priority addendum — a throat is the tight connective passage directly between two
  // volumes (narrower than a court, no minimum width), so a wall opening onto one is at least as
  // strong a circulation signal as a court, sometimes a stronger one. Kept as its own flag rather
  // than folded into facesCourt so callers can still rank a court above a throat when both apply.
  facesThroat: boolean;
}

// The four walls of one mass, world-space, each carrying enough to run every rule below.
export function wallsOf(mass: MassLike, voids: CourtVoidLike[], northBearingOfY: number): WallFace[] {
  const rad = (mass.angle * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const hw = mass.w / 2;
  const hd = mass.d / 2;

  return ([0, 1, 2, 3] as const).map((face) => {
    const local = LOCAL_NORMAL[face];
    const normal: Vec2 = { x: local.x * cos - local.y * sin, y: local.x * sin + local.y * cos };
    const length = face === 0 || face === 2 ? mass.d : mass.w;
    const offset = face === 0 || face === 2 ? hw : hd;
    const midpoint: Vec2 = { x: mass.cx + normal.x * offset, y: mass.cy + normal.y * offset };
    const planBearing = (Math.atan2(normal.x, normal.y) * 180) / Math.PI;
    const bearingDeg = ((planBearing + northBearingOfY) % 360 + 360) % 360;
    const cardinal = nearestCardinal(bearingDeg);
    const facesCourt = pointFacesVoidKind(midpoint, normal, voids, 'court');
    const facesThroat = pointFacesVoidKind(midpoint, normal, voids, 'throat');
    return { side: FACE_TO_WALL[face], length, normal, midpoint, bearingDeg, cardinal, facesCourt, facesThroat };
  });
}

function nearestCardinal(bearingDeg: number): Cardinal {
  const idx = Math.round(bearingDeg / 90) % 4;
  return (['N', 'E', 'S', 'W'] as const)[idx]!;
}

// Sample a point a modest distance outside the wall, along its outward normal, and test it against
// every void of the given kind's polygon (ray-casting — void polygons from the boundary walk
// aren't guaranteed convex, unlike sun.ts's shadow polygons).
const COURT_TEST_OFFSET_FT = 3;

function pointFacesVoidKind(midpoint: Vec2, normal: Vec2, voids: CourtVoidLike[], kind: 'court' | 'throat'): boolean {
  const p: Vec2 = { x: midpoint.x + normal.x * COURT_TEST_OFFSET_FT, y: midpoint.y + normal.y * COURT_TEST_OFFSET_FT };
  return voids.some((v) => v.kind === kind && pointInPolygon(p, v.polygon));
}

function pointInPolygon(p: Vec2, polygon: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i]!;
    const [xj, yj] = polygon[j]!;
    const crosses = yi > p.y !== yj > p.y;
    if (crosses && p.x < ((xj - xi) * (p.y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// ---------------------------------------------------------------------------------------------
// §4.1 The desert check.
export const ARID_LAT_MIN = 15;
export const ARID_LAT_MAX = 40;

export function isAridCandidate(lat: number): boolean {
  const abs = Math.abs(lat);
  return abs >= ARID_LAT_MIN && abs <= ARID_LAT_MAX;
}

// ---------------------------------------------------------------------------------------------
// §5 (resolutions v2) — south's percent of floor area, ramped by elevation. Upper anchor (12% at
// 4800ft) is calibrated against built work at Koku's own site; the lower anchor (7% at 2000ft) is
// the published sun-tempered rung. The ramp between them is interpolation, not a physical model.
const RAMP_LOW_ELEV_FT = 2000;
const RAMP_LOW_PERCENT = 0.07;
const RAMP_HIGH_ELEV_FT = 4800;
const RAMP_HIGH_PERCENT = 0.12;

// Fallback when elevationFt isn't supplied: v1's latitude seam. Not the intended long-term rule —
// see spec/fenestration-addendum-v1.md §4.2's note that this is a placeholder replaced by the ramp
// whenever elevation is actually known.
const LATITUDE_SEAM_DEG = 32;

export interface SouthPercentResult {
  percent: number;
  usedFallback: boolean;
}

export function southPercentOfFloorArea(lat: number, elevationFt: number | undefined): SouthPercentResult {
  if (elevationFt === undefined) {
    const percent = Math.abs(lat) >= LATITUDE_SEAM_DEG ? RAMP_HIGH_PERCENT : RAMP_LOW_PERCENT;
    return { percent, usedFallback: true };
  }
  if (elevationFt <= RAMP_LOW_ELEV_FT) return { percent: RAMP_LOW_PERCENT, usedFallback: false };
  if (elevationFt >= RAMP_HIGH_ELEV_FT) return { percent: RAMP_HIGH_PERCENT, usedFallback: false };
  const t = (elevationFt - RAMP_LOW_ELEV_FT) / (RAMP_HIGH_ELEV_FT - RAMP_LOW_ELEV_FT);
  return { percent: RAMP_LOW_PERCENT + t * (RAMP_HIGH_PERCENT - RAMP_LOW_PERCENT), usedFallback: false };
}

// §1.2 (resolutions v2) — orientation limits off the same Mazria/Balcomb lineage: north/east not
// exceeding 4%, west not exceeding 2%. This strategy takes east and west to 0 outright (a
// deliberate tightening for hot-arid, not the published ceiling) and sets north at south/3, which
// lands under the published 4% cap across the whole 7-12% south range this ramp produces.
export const NORTH_FRACTION_OF_SOUTH = 1 / 3;

// §2 (resolutions v2) — without these, the shape rule's tall-narrow branch is unreachable at any
// realistic palette footprint (core/palette.ts's smallest is 96 ft²). Not optional refinement.
export const TIER_MULTIPLIER: Record<'service' | 'habitable' | 'primary', number> = { service: 0.5, habitable: 0.8, primary: 1.0 };
export const BAND_MULTIPLIER: Record<'public' | 'domestic' | 'intimate', number> = { public: 1.0, domestic: 0.9, intimate: 0.8 };

// §3 (resolutions v2) — self-shading discount, clamped so a shaded wall still gets daylight (never
// driven to 0) and an unshaded wall is never inflated above the published percent (never above 1).
export const WINTER_SUN_FACTOR_MIN = 0.5;
export const WINTER_SUN_FACTOR_MAX = 1.0;

// §4.5 v1, §8 (resolutions v2) — the ventilate exception's own width rule was never given directly;
// this mirrors the south/north mechanism at a smaller, explicitly inferred percent. Flagged in both
// addenda as unconfirmed — first thing to replace with a real number.
export const VENT_PERCENT_OF_FLOOR_AREA_INFERRED = 0.03;

export const DOOR_WIDTH_FT = 3;
export const DOOR_HEIGHT_FT = 7;
export const SHAPE_THRESHOLD_SQFT = 6; // area of a 1x6 — beyond this, tall-narrow becomes square
export const MIN_WIDTH_FT = 1;
export const VENT_HEIGHT_CAP_FT = 1;

export interface FenestrationInput {
  tier: 'service' | 'habitable' | 'primary';
  band: 'public' | 'domestic' | 'intimate';
  lat: number;
  lon: number;
  elevationFt: number | undefined;
  northBearingOfY: number;
  date: string; // used only to pick N/S hemisphere solstice; the actual sample date is fixed below
}

export interface FenestrationOpening {
  wall: WallSide;
  type: 'window' | 'door';
  pos: 0; // §4.5 v1 — one per wall, centred; no split-along-wall logic
  width: number;
  height: number;
  sill: 0;
  recommendedOverhangFt?: number; // §7 (resolutions v2) — advisory only; Shape It's schema has no field for it
}

interface WallDebug {
  wall: WallSide;
  cardinal: Cardinal;
  allowedPercent: number;
  winterSunFactor: number;
  targetGlazingArea: number;
}

export interface FenestrationResult {
  openings: FenestrationOpening[];
  debug: WallDebug[]; // per-wall factors, for the CLI to print (resolutions v2 §10's instruction)
}

// Solstice used for §3's winterSunFactor and §7's overhang calc. Northern-hemisphere sites read
// their own December solstice as "winter"; southern-hemisphere sites read June. Year is arbitrary
// (only month/day matter for a solar-geometry sample) — 2026 to match this project's own dates.
function solsticeDates(lat: number): { winter: string; summer: string } {
  return lat >= 0 ? { winter: '2026-12-21', summer: '2026-06-21' } : { winter: '2026-06-21', summer: '2026-12-21' };
}

const SUN_SAMPLE_MINUTES = 30;

function daylightSamples(dateStr: string, lat: number, lon: number): Date[] {
  const [y, mo, d] = dateStr.split('-').map(Number) as [number, number, number];
  const noonUtc = new Date(Date.UTC(y, mo - 1, d, 12, 0));
  const times = SunCalc.getTimes(noonUtc, lat, lon);
  if (!times.sunrise || !times.sunset) return [];
  const out: Date[] = [];
  for (let t = times.sunrise.getTime(); t <= times.sunset.getTime(); t += SUN_SAMPLE_MINUTES * 60_000) out.push(new Date(t));
  return out;
}

// §3 (resolutions v2) — that wall's actual solstice direct-sun exposure as a fraction of what an
// unobstructed wall at the same bearing would receive. `others` excludes the wall's own mass.
export function winterSunFactor(wall: WallFace, others: ShadowCaster[], lat: number, lon: number, northBearingOfY: number): number {
  const { winter } = solsticeDates(lat);
  const samples = daylightSamples(winter, lat, lon);
  if (samples.length === 0) return WINTER_SUN_FACTOR_MAX;

  let unobstructed = 0;
  let actual = 0;
  for (const instant of samples) {
    const sun = sunPosition(instant, lat, lon);
    if (sun.altitude <= 0) continue;
    const b = ((sun.bearing - northBearingOfY) * Math.PI) / 180;
    const towardSun: Vec2 = { x: Math.sin(b), y: Math.cos(b) };
    const facing = Math.max(0, wall.normal.x * towardSun.x + wall.normal.y * towardSun.y);
    if (facing <= 0) continue;
    unobstructed += facing;

    const samplePoint: Vec2 = { x: wall.midpoint.x + wall.normal.x * 0.5, y: wall.midpoint.y + wall.normal.y * 0.5 };
    const obstructed = others.some((caster) => {
      const poly = shadowPolygon(caster, sun, northBearingOfY);
      return poly !== null && pointInConvexPolygonLocal(samplePoint, poly);
    });
    if (!obstructed) actual += facing;
  }

  if (unobstructed <= 0) return WINTER_SUN_FACTOR_MAX; // wall gets no direct winter sun regardless of siblings — not an obstruction penalty
  const factor = actual / unobstructed;
  return Math.min(WINTER_SUN_FACTOR_MAX, Math.max(WINTER_SUN_FACTOR_MIN, factor));
}

function pointInConvexPolygonLocal(pt: Vec2, poly: Vec2[]): boolean {
  if (poly.length < 3) return false;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!;
    const b = poly[(i + 1) % poly.length]!;
    const cross = (b.x - a.x) * (pt.y - a.y) - (b.y - a.y) * (pt.x - a.x);
    if (cross < -1e-9) return false;
  }
  return true;
}

// §7 (resolutions v2), option (a) — depth that fully shades a window of the given height at
// summer-solstice solar noon. Per-opening (depends on that opening's own computed height, since
// sill is always 0 in this vernacular — §4.5 v1), not a site-wide constant.
export function recommendedOverhangFt(windowHeightFt: number, lat: number, lon: number): number | undefined {
  const { summer } = solsticeDates(lat);
  const [y, mo, d] = summer.split('-').map(Number) as [number, number, number];
  const noonUtc = new Date(Date.UTC(y, mo - 1, d, 12, 0));
  const times = SunCalc.getTimes(noonUtc, lat, lon);
  if (!times.solarNoon) return undefined;
  const sun = sunPosition(times.solarNoon, lat, lon);
  if (sun.altitude <= 0) return undefined;
  return windowHeightFt / Math.tan(sun.altitude);
}

// §4.5 v1 — shape falls out of the required area, not chosen as a category first.
function shapeFromArea(targetGlazingArea: number): { width: number; height: number } {
  if (targetGlazingArea <= 0) return { width: 0, height: 0 };
  if (targetGlazingArea <= SHAPE_THRESHOLD_SQFT) return { width: MIN_WIDTH_FT, height: targetGlazingArea / MIN_WIDTH_FT };
  const side = Math.sqrt(targetGlazingArea);
  return { width: side, height: side };
}

// One wall's solar plan: the allowed percent (0 off-orientation), the winter sun discount, and the
// resulting window shape — independent of door/vent placement, which planFenestration now decides
// globally across all four walls rather than wall-by-wall (a wall can't know it's "the door wall"
// on its own).
function planWallSolar(wall: WallFace, mass: MassLike, others: ShadowCaster[], input: FenestrationInput): { solarOpening: FenestrationOpening | null; debug: WallDebug } {
  const floorArea = mass.w * mass.d;
  const combinedMultiplier = TIER_MULTIPLIER[input.tier] * BAND_MULTIPLIER[input.band];
  const south = southPercentOfFloorArea(input.lat, input.elevationFt).percent;

  let allowedPercent = 0;
  if (wall.cardinal === 'S') allowedPercent = south * combinedMultiplier;
  else if (wall.cardinal === 'N') allowedPercent = south * NORTH_FRACTION_OF_SOUTH * combinedMultiplier;
  // E/W: allowedPercent stays 0, by rule (§4.5 v1, §1.2 resolutions v2) — no climate exception.

  const factor = allowedPercent > 0 ? winterSunFactor(wall, others, input.lat, input.lon, input.northBearingOfY) : 1;
  const targetGlazingArea = allowedPercent * floorArea * factor;
  const debug: WallDebug = { wall: wall.side, cardinal: wall.cardinal, allowedPercent, winterSunFactor: factor, targetGlazingArea };

  if (targetGlazingArea > 0) {
    const { width, height } = shapeFromArea(targetGlazingArea);
    const overhang = recommendedOverhangFt(height, input.lat, input.lon);
    return { solarOpening: { wall: wall.side, type: 'window', pos: 0, width, height, sill: 0, ...(overhang !== undefined ? { recommendedOverhangFt: overhang } : {}) }, debug };
  }
  return { solarOpening: null, debug };
}

function ventOpeningFor(wall: WallSide, mass: MassLike): FenestrationOpening {
  const ventArea = VENT_PERCENT_OF_FLOOR_AREA_INFERRED * mass.w * mass.d;
  const width = ventArea / VENT_HEIGHT_CAP_FT;
  return { wall, type: 'window', pos: 0, width, height: VENT_HEIGHT_CAP_FT, sill: 0 };
}

const OPPOSITE_WALL: Record<WallSide, WallSide> = { front: 'back', back: 'front', left: 'right', right: 'left' };

// Door placement (Koku): circulation between volumes first, ventilation second, solar gain only as
// a tiebreaker among walls that already serve circulation — never the reason a wall gets picked on
// its own. Previously a door only ever appeared as a court-facing exception gated behind
// band==='public' || tier==='primary', so most volumes (service/intimate/domestic) got no door at
// all; every built volume now gets exactly one.
function chooseDoorWall(walls: WallFace[]): WallFace {
  const flowCandidates = walls.filter((w) => w.facesCourt || w.facesThroat);
  if (flowCandidates.length > 0) {
    const courtRank = (w: WallFace) => (w.facesCourt ? 1 : 0); // court over throat-only, all else equal
    const cardinalRank = (w: WallFace) => (w.cardinal === 'S' ? 2 : w.cardinal === 'N' ? 1 : 0); // solar only breaks ties among flow-eligible walls
    return [...flowCandidates].sort((a, b) => courtRank(b) - courtRank(a) || cardinalRank(b) - cardinalRank(a))[0]!;
  }
  // No court or throat on any side (an isolated volume) — still needs a door, but with no flow
  // signal to place it by. Put it on E or W: those get zero glazing under the percent rule
  // regardless (§4.5 v1), so a door there costs nothing the volume would otherwise have kept,
  // unlike taking it out of the S/N walls' solar windows.
  return walls.find((w) => w.cardinal === 'E') ?? walls.find((w) => w.cardinal === 'W') ?? walls[0]!;
}

// The strategy's public entry point. `others` are every other built mass in the field (siblings +
// the mass's own — this function filters `mass` out itself), reconstructed as sun.ts ShadowCasters
// for winterSunFactor's occlusion test.
export function planFenestration(mass: MassLike, allBuiltMasses: MassLike[], voids: CourtVoidLike[], input: FenestrationInput): FenestrationResult {
  const walls = wallsOf(mass, voids, input.northBearingOfY);
  const others: ShadowCaster[] = allBuiltMasses.filter((m) => m.slotId !== mass.slotId).map((m) => ({ obb: { c: { x: m.cx, y: m.cy }, w: m.w, d: m.d, angle: m.angle }, height: m.h }));

  const plans = walls.map((wall) => ({ wall, ...planWallSolar(wall, mass, others, input) }));
  const debug = plans.map((p) => p.debug);
  const doorWall = chooseDoorWall(walls);

  const bySide = new Map<WallSide, FenestrationOpening | null>();
  for (const plan of plans) {
    if (plan.wall.side === doorWall.side) {
      bySide.set(plan.wall.side, { wall: plan.wall.side, type: 'door', pos: 0, width: DOOR_WIDTH_FT, height: DOOR_HEIGHT_FT, sill: 0 });
    } else if (plan.solarOpening) {
      bySide.set(plan.wall.side, plan.solarOpening);
    } else if (plan.wall.facesCourt || plan.wall.facesThroat) {
      // §4.5 v1's vent-band exception — now reached by any non-door wall the percent rule gave
      // nothing to, not gated by band/tier (that gate only ever decided door-vs-vent; door
      // placement is decided globally above now).
      bySide.set(plan.wall.side, ventOpeningFor(plan.wall.side, mass));
    } else {
      bySide.set(plan.wall.side, null);
    }
  }

  // Air flow, secondary: guarantee a through-breeze path opposite the door if nothing else already
  // opened that wall. Direction-agnostic cross-ventilation (door + opposite opening) rather than a
  // full prevailing-wind model — render.json (Appendix B) carries no wind bearing today, and adding
  // one is a schema change beyond this module's scope.
  const oppositeSide = OPPOSITE_WALL[doorWall.side];
  if (bySide.get(oppositeSide) === null) bySide.set(oppositeSide, ventOpeningFor(oppositeSide, mass));

  const openings: FenestrationOpening[] = [];
  for (const wall of walls) {
    const o = bySide.get(wall.side);
    if (o) openings.push(o);
  }
  return { openings, debug };
}

export interface FenestrationStrategy {
  id: string;
  applies(site: { lat: number; lon: number }): boolean;
  plan(mass: MassLike, allBuiltMasses: MassLike[], voids: CourtVoidLike[], input: FenestrationInput): FenestrationResult;
}

export const DRYLANDS_STRATEGY: FenestrationStrategy = {
  id: 'drylands',
  applies: (site) => isAridCandidate(site.lat),
  plan: planFenestration,
};
