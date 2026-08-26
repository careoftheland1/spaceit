// §3.4 Width W, §3.5 Boundary/H/porosity, §3.6 Enclosure (via sightline.ts), §3.10 Typing.
// Assembles extract.ts's raw regions into the reported Void record. Adapted from rev 1.3's void
// module (boundary walk, W-square DP, typing) per §7's build-order note: those pieces carry over,
// only the candidate/seeding step (§3.3) is replaced.
import type { OBB, Params, Polygon, Vec2, VoidTypingThresholds } from './params.js';
import { cellCenter, cellIndex, type Raster } from './raster.js';
import { extract, type ExtractedRegion, type RegionInfo } from './extract.js';
import { sightlineForVoid, OPEN_HIT_THRESHOLD, type VoidEnclosure } from './sightline.js';
import { computeShade, type ShadeResult as SunShadeResult, type ShadowCaster } from './sun.js';
import { evaluateWind, type WindResult } from './wind.js';
import { MIN_COURT_RADIUS } from './palette.js';

export type OccupancyType = 'passage' | 'seat' | 'gather' | 'yard' | 'none';
export type WidthClass = 'sliver' | 'passage' | 'court' | 'plaza';
export type EnclosureClass = 'open' | 'cornered' | 'enclosed';
export type ShadeClass = 'exposed' | 'partial' | 'sheltered';
export type VoidFlag = 'leaks' | 'sub_court';

export interface Opening {
  midpoint: Vec2;
  length: number;
  outwardNormal: Vec2;
  kind: 'breezeway' | 'open';
  sheltered: boolean;
}

export type ShadeResult = SunShadeResult;

export interface Void {
  id: string;
  region: RegionInfo;
  polygon: Polygon;
  bbox: { min: Vec2; max: Vec2 };
  area: number;
  W: number;
  Wsquare: number;
  centre: Vec2;
  H: { mean: number; min: number; max: number };
  HW: number;
  boundary: { wallLength: number; openingLength: number; porosity: number };
  openings: Opening[];
  enclosure: VoidEnclosure;
  wind: WindResult;
  shade: ShadeResult;
  kind: 'court' | 'throat';
  type: OccupancyType;
  classes: { width: WidthClass; enclosure: EnclosureClass; shade: ShadeClass };
  flags: VoidFlag[];
}

function largestInscribedSquare(raster: Raster, info: RegionInfo): number {
  const w = info.maxCol - info.minCol + 1;
  const h = info.maxRow - info.minRow + 1;
  const present = new Uint8Array(w * h);
  for (const c of info.cells) present[(c.row - info.minRow) * w + (c.col - info.minCol)] = 1;
  const dp = new Array<number>(w * h).fill(0);
  let best = 0;
  for (let row = 0; row < h; row++) {
    for (let col = 0; col < w; col++) {
      const here = row * w + col;
      if (!present[here]) continue;
      dp[here] = row === 0 || col === 0 ? 1 : 1 + Math.min(dp[here - 1]!, dp[here - w]!, dp[here - w - 1]!);
      if (dp[here]! > best) best = dp[here]!;
    }
  }
  return best * raster.cell;
}

function shoelaceArea(pts: Vec2[]): number {
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]!;
    const b = pts[(i + 1) % pts.length]!;
    sum += a.x * b.y - b.x * a.y;
  }
  return sum / 2;
}

type Side = 'S' | 'E' | 'N' | 'W';
const NORMAL: Record<Side, Vec2> = { S: { x: 0, y: -1 }, N: { x: 0, y: 1 }, E: { x: 1, y: 0 }, W: { x: -1, y: 0 } };

interface RawOpeningEdge {
  side: Side;
  line: number;
  pos: number;
}

interface BoundaryResult {
  wallLength: number;
  openingLength: number;
  openings: Opening[];
  polygon: Polygon;
  wallHeightLenSum: number;
  wallHeightMin: number;
  wallHeightMax: number;
}

// §3.5 boundary walk over the region's cells: classify each boundary edge (wall vs opening) and
// stitch the same edges into the region's rectilinear outline in one pass. Each wall edge is
// attributed to its owning volume via the raster's per-cell HEIGHT (populated by buildRaster from
// the parallel `heights` passed through extract()), accumulating H.mean's `Σ(height·len)` alongside
// `Σ len` (== wallLength) and the min/max height touching this region's wall.
function traceBoundary(raster: Raster, info: RegionInfo, rhoCore: number, dtToSolidFt: Float64Array): BoundaryResult {
  let wallLength = 0;
  let openingLength = 0;
  let wallHeightLenSum = 0;
  let wallHeightMin = Infinity;
  let wallHeightMax = -Infinity;
  const rawOpenings: RawOpeningEdge[] = [];
  const edgeMap = new Map<string, string>();
  const corner = (i: number, j: number) => `${i},${j}`;
  const inGrid = (col: number, row: number) => col >= 0 && col < raster.cols && row >= 0 && row < raster.rows;

  const emit = (fromI: number, fromJ: number, toI: number, toJ: number, side: Side, neighborCol: number, neighborRow: number) => {
    const neighborInGrid = inGrid(neighborCol, neighborRow);
    const isWall = neighborInGrid && raster.SOLID[cellIndex(raster, neighborCol, neighborRow)] === 1;
    if (isWall) {
      wallLength += raster.cell;
      const height = raster.HEIGHT[cellIndex(raster, neighborCol, neighborRow)]!;
      wallHeightLenSum += height * raster.cell;
      if (height < wallHeightMin) wallHeightMin = height;
      if (height > wallHeightMax) wallHeightMax = height;
    } else {
      openingLength += raster.cell;
      rawOpenings.push({ side, line: side === 'S' || side === 'N' ? fromJ : fromI, pos: side === 'S' || side === 'N' ? fromI : fromJ });
    }
    edgeMap.set(corner(fromI, fromJ), corner(toI, toJ));
  };

  const cellSet = new Set(info.cells.map((c) => corner(c.col, c.row)));
  const inRegion = (col: number, row: number) => cellSet.has(corner(col, row));

  for (const { col, row } of info.cells) {
    if (!inRegion(col, row - 1)) emit(col, row, col + 1, row, 'S', col, row - 1);
    if (!inRegion(col + 1, row)) emit(col + 1, row, col + 1, row + 1, 'E', col + 1, row);
    if (!inRegion(col, row + 1)) emit(col + 1, row + 1, col, row + 1, 'N', col, row + 1);
    if (!inRegion(col - 1, row)) emit(col, row + 1, col, row, 'W', col - 1, row);
  }

  // Merge contiguous same-line opening edges into Opening runs.
  const groups = new Map<string, RawOpeningEdge[]>();
  for (const e of rawOpenings) {
    const key = `${e.side}:${e.line}`;
    const arr = groups.get(key) ?? [];
    arr.push(e);
    groups.set(key, arr);
  }
  const openings: Opening[] = [];
  for (const [key, edges] of groups) {
    const side = key.split(':')[0] as Side;
    const line = Number(key.split(':')[1]);
    edges.sort((a, b) => a.pos - b.pos);
    let runStart = 0;
    for (let i = 1; i <= edges.length; i++) {
      const breakHere = i === edges.length || edges[i]!.pos !== edges[i - 1]!.pos + 1;
      if (!breakHere) continue;
      const first = edges[runStart]!;
      const last = edges[i - 1]!;
      const length = (last.pos - first.pos + 1) * raster.cell;
      let midpoint: Vec2;
      if (side === 'S') midpoint = { x: raster.minX + ((first.pos + last.pos + 1) / 2) * raster.cell, y: raster.minY + line * raster.cell };
      else if (side === 'N') midpoint = { x: raster.minX + ((first.pos + last.pos + 1) / 2) * raster.cell, y: raster.minY + (line + 1) * raster.cell };
      else if (side === 'E') midpoint = { x: raster.minX + (line + 1) * raster.cell, y: raster.minY + ((first.pos + last.pos + 1) / 2) * raster.cell };
      else midpoint = { x: raster.minX + line * raster.cell, y: raster.minY + ((first.pos + last.pos + 1) / 2) * raster.cell };

      // §3.5: "breezeway" when the run lies within rho_core of the built volumes flanking it. The
      // generated-gap range [gap.min, gap.max] has half-width <= rho_core by construction (rho_core
      // = closingFactor * gap.max), so distance-to-nearest-solid at the midpoint is the direct test.
      const midCell = { col: Math.floor((midpoint.x - raster.minX) / raster.cell), row: Math.floor((midpoint.y - raster.minY) / raster.cell) };
      const distToSolid = inGrid(midCell.col, midCell.row) ? dtToSolidFt[cellIndex(raster, midCell.col, midCell.row)]! : Infinity;
      const kind: Opening['kind'] = distToSolid <= rhoCore ? 'breezeway' : 'open';

      openings.push({ midpoint, length, outwardNormal: NORMAL[side], kind, sheltered: false });
      runStart = i;
    }
  }

  // Stitch directed edges into closed loops; the outer boundary is the loop of largest |area|.
  const visited = new Set<string>();
  let polygon: Polygon = [];
  let bestArea = -Infinity;
  for (const start of edgeMap.keys()) {
    if (visited.has(start)) continue;
    const loopKeys: string[] = [];
    let cur = start;
    while (!visited.has(cur)) {
      visited.add(cur);
      loopKeys.push(cur);
      const next = edgeMap.get(cur);
      if (!next) break;
      cur = next;
    }
    const pts = loopKeys.map((k) => {
      const [i, j] = k.split(',').map(Number) as [number, number];
      return { x: raster.minX + i * raster.cell, y: raster.minY + j * raster.cell };
    });
    if (pts.length < 3) continue;
    const area = Math.abs(shoelaceArea(pts));
    if (area > bestArea) {
      bestArea = area;
      polygon = pts;
    }
  }

  return { wallLength, openingLength, openings, polygon, wallHeightLenSum, wallHeightMin, wallHeightMax };
}

function widthClassOf(W: number, [c0, c1, c2]: [number, number, number]): WidthClass {
  return W < c0 ? 'sliver' : W < c1 ? 'passage' : W < c2 ? 'court' : 'plaza';
}
function shadeClassOf(hoursAbove: number, [c0, c1]: [number, number]): ShadeClass {
  return hoursAbove < c0 ? 'exposed' : hoursAbove < c1 ? 'partial' : 'sheltered';
}
// §3.6: cornered is the condition the tool exists to produce.
function enclosureClassOf(hit: number, largestGapDeg: number): EnclosureClass {
  if (hit >= 0.85 && largestGapDeg <= 30) return 'enclosed';
  if (hit >= OPEN_HIT_THRESHOLD || largestGapDeg > 30) return 'cornered';
  return 'open';
}

// Court vs. throat is an enclosure question, not a width one — but "enclosed" alone isn't sufficient:
// a 1-cell nook wedged into a re-entrant corner between two close rotated volumes hits nearly every
// ray within inches (hitFraction near 1) without being room-scale in any sense a person could use.
// So a court needs both: enclosed (hit fraction) AND at least the smallest thing the palette builds
// (MIN_COURT_RADIUS, §palette.ts) across it. A throat has no such floor — it's allowed to be narrow,
// that's what makes it a throat rather than a court, open-at-both-ends or not. Width beyond that
// floor is reported (`W`) but doesn't further gate the kind.
function kindOf(hitFraction: number, dtAtCentre: number): 'court' | 'throat' {
  return hitFraction >= OPEN_HIT_THRESHOLD && dtAtCentre >= MIN_COURT_RADIUS ? 'court' : 'throat';
}

// §3.10 — first match wins.
function typeOf(kind: 'court' | 'throat', W: number, HW: number, midShade: number, t: VoidTypingThresholds, shadeThreshold: number): OccupancyType {
  if (kind === 'throat' || W < t.Wpass || HW > t.HWdark) return 'passage';
  if (W >= t.Wgather) return 'gather';
  if (midShade >= shadeThreshold) return 'seat';
  return 'yard';
}

export interface VoidParams {
  gap: Params['gap'];
  extraction: Params['extraction'];
  sightline: Params['sightline'];
  wind: Params['wind'];
  voidTyping: Params['voidTyping'];
  sun: Params['sun'];
  northBearingOfY: Params['northBearingOfY'];
}

const ZERO_SHADE: ShadeResult = { samples: [], daylightHours: 0, shadedHours: 0, hoursAbove: 0, atReportTimes: {}, windows: [] };

// `obbs` are the built volumes; `heights` is parallel to `obbs` (each volume's own height, §8 item 5
// — `core/height.ts`'s `heightFor`, no longer the single uniform `wallHeight` R11 described). H is
// read per void from the boundary's own wall cells (§3.5's `Σ(height·len)/Σ len`), not assumed.
// `computeShadeCurve = false` skips the full-day integration (§3.7: "the current-slider-time sample
// runs synchronously" — a future interactive caller can opt out of the expensive curve and still get
// openings/enclosure/porosity).
export function evaluateVoids(obbs: OBB[], heights: number[], params: VoidParams, computeShadeCurve = true): Void[] {
  const { raster, dtToSolidFt, regions } = extract(obbs, params, heights);
  const rhoCore = params.extraction.closingFactor * params.gap.max;
  const casters: ShadowCaster[] = obbs.map((obb, i) => ({ obb, height: heights[i]! }));

  return regions.map((r, i) => buildVoid(r, i, raster, dtToSolidFt, rhoCore, casters, params, computeShadeCurve));
}

function buildVoid(r: ExtractedRegion, index: number, raster: Raster, dtToSolidFt: Float64Array, rhoCore: number, casters: ShadowCaster[], params: VoidParams, computeShadeCurve: boolean): Void {
  const info = r.region;
  const area = info.cells.length * raster.cell * raster.cell;
  const W = 2 * r.dtAtCentre;
  const Wsquare = largestInscribedSquare(raster, info);
  const boundary = traceBoundary(raster, info, rhoCore, dtToSolidFt);
  const wallLength = boundary.wallLength;
  const openingLength = boundary.openingLength;
  const porosity = wallLength + openingLength > 0 ? openingLength / (wallLength + openingLength) : 0;

  const hasWall = wallLength > 0;
  const H = hasWall
    ? { mean: boundary.wallHeightLenSum / wallLength, min: boundary.wallHeightMin, max: boundary.wallHeightMax }
    : { mean: 0, min: 0, max: 0 };
  const HW = W > 0 ? H.mean / W : 0;

  const bbox = {
    min: { x: raster.minX + info.minCol * raster.cell, y: raster.minY + info.minRow * raster.cell },
    max: { x: raster.minX + (info.maxCol + 1) * raster.cell, y: raster.minY + (info.maxRow + 1) * raster.cell },
  };

  const flags: VoidFlag[] = [];
  if (!hasWall) flags.push('leaks');
  if (r.dtAtCentre < 1.5 * MIN_COURT_RADIUS) flags.push('sub_court');

  const enclosure = sightlineForVoid(raster, raster.SOLID, r.centre, r.dtAtCentre, params.sightline, params.wind.bearingFrom);
  const kind = kindOf(enclosure.hitFraction, r.dtAtCentre);
  const wind = evaluateWind(boundary.openings, H.mean, params.wind.bearingFrom, raster, raster.SOLID);

  let shade = ZERO_SHADE;
  if (hasWall && computeShadeCurve) {
    const regionCells = info.cells.map((c) => cellCenter(raster, c.col, c.row));
    shade = computeShade(regionCells, bbox, casters, params.sun, params.northBearingOfY);
  }
  const midShade = shade.atReportTimes[params.sun.middayTime] ?? 0;
  const type: OccupancyType = hasWall ? typeOf(kind, W, HW, midShade, params.voidTyping, params.sun.shadeThreshold) : 'none';

  return {
    id: `${kind === 'court' ? 'C' : 'T'}${index}`,
    region: info,
    polygon: boundary.polygon,
    bbox,
    area,
    W,
    Wsquare,
    centre: r.centre,
    H,
    HW,
    boundary: { wallLength, openingLength, porosity },
    openings: boundary.openings,
    enclosure,
    wind,
    shade,
    kind,
    type,
    classes: {
      width: widthClassOf(W, params.voidTyping.widthClasses),
      enclosure: enclosureClassOf(enclosure.hitFraction, enclosure.largestGapDeg),
      shade: shadeClassOf(shade.hoursAbove, params.voidTyping.shadeClasses),
    },
    flags,
  };
}
