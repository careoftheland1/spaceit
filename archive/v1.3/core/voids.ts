// §3.3 Extraction, §3.4 Width W, §3.5 Boundary/H/porosity, §3.9 Typing and classification.
// Wind (§3.7) is not built yet (§7 step 6) — `wind` is always the zero placeholder.
import type { Band, Params, Polygon, Square, Vec2, VoidBand } from './params.js';
import type { Lattice, Slot, Volume } from './lattice.js';
import {
  type Raster,
  buildRaster,
  cellCenter,
  cellIndex,
  forEachCellInSquare,
  inGrid,
  worldToCell,
} from './raster.js';
import { type ShadeResult, computeShade } from './sun.js';

export type OccupancyType = 'passage' | 'seat' | 'gather' | 'yard' | 'none';
export type WidthClass = 'sliver' | 'passage' | 'court' | 'plaza';
export type EnclosureClass = 'open' | 'semi' | 'enclosed' | 'well';
export type ShadeClass = 'exposed' | 'partial' | 'sheltered';
export type VoidFlag = 'collapsed' | 'gap_inactive' | 'leaks';
type Side = 'S' | 'E' | 'N' | 'W';

export interface Opening {
  midpoint: Vec2;
  length: number;
  outwardNormal: Side;
  kind: 'gap' | 'omitted' | 'deferred';
  sheltered: boolean;
}

export interface VoidRecord {
  id: string;
  frameSlotId: string;
  scale: number;
  band: VoidBand;
  nominalInterior: Square;
  polygon: Polygon;
  bbox: { min: Vec2; max: Vec2 };
  area: number;
  W: number;
  Wnominal: number;
  H: { mean: number; min: number; max: number };
  HW: number;
  boundary: { wallLength: number; openingLength: number; porosity: number };
  openings: Opening[];
  wind: { exposure: number; shelteredFraction: number };
  shade: ShadeResult;
  type: OccupancyType;
  classes: { width: WidthClass; enclosure: EnclosureClass; shade: ShadeClass };
  flags: VoidFlag[];
}

const ZERO_SHADE: ShadeResult = {
  samples: [],
  daylightHours: 0,
  shadedHours: 0,
  hoursAbove: 0,
  atReportTimes: {},
  windows: [],
};

function frameChildElementEdge(F: Slot, params: Params): number {
  const s = F.effectiveScale;
  const k = params.ringCount[s - 1]!;
  const g = params.gapFraction[s - 1]!;
  const G = k + (k - 1) * g;
  return F.built!.edge / G;
}

// §3.3 step 1 — CAND: the frame's nominal court, plus non-built children's nominal footprints,
// plus the un-built remainder of scaled children. No slot is deferred/omitted/scaled yet (state
// resolution, §2.5, is not built) so the extra unions are dead code today but written for when it
// is.
function buildCandMask(raster: Raster, lattice: Lattice, F: Slot, params: Params): { mask: Uint8Array; court: Square } {
  const mask = new Uint8Array(raster.cols * raster.rows);
  const e = frameChildElementEdge(F, params);
  const court: Square = { cx: F.built!.cx, cy: F.built!.cy, edge: F.built!.edge - 2 * e };
  forEachCellInSquare(raster, court, (col, row) => {
    mask[cellIndex(raster, col, row)] = 1;
  });
  for (const childId of F.children) {
    const child = lattice.slots[childId]!;
    if (child.built === null) {
      forEachCellInSquare(raster, child.nominal, (col, row) => {
        mask[cellIndex(raster, col, row)] = 1;
      });
    } else if (child.state === 'scaled') {
      forEachCellInSquare(raster, child.nominal, (col, row) => {
        mask[cellIndex(raster, col, row)] = 1;
      });
      forEachCellInSquare(raster, child.built, (col, row) => {
        mask[cellIndex(raster, col, row)] = 0;
      });
    }
  }
  return { mask, court };
}

function isOpen(raster: Raster, mask: Uint8Array, idx: number): boolean {
  return mask[idx] === 1 && raster.SOLID[idx] === 0 && raster.OUT[idx] === 0;
}

// §3.3 step 3 — seed = cell at F's centre; else nearest OPEN cell in CAND.
function findSeed(raster: Raster, mask: Uint8Array, cx: number, cy: number): { col: number; row: number } | null {
  const center = worldToCell(raster, cx, cy);
  if (inGrid(raster, center.col, center.row)) {
    const idx = cellIndex(raster, center.col, center.row);
    if (isOpen(raster, mask, idx)) return center;
  }
  let best: { col: number; row: number; d: number } | null = null;
  for (let row = 0; row < raster.rows; row++) {
    for (let col = 0; col < raster.cols; col++) {
      const idx = cellIndex(raster, col, row);
      if (!isOpen(raster, mask, idx)) continue;
      const dc = col - center.col;
      const dr = row - center.row;
      const d = dc * dc + dr * dr;
      if (!best || d < best.d) best = { col, row, d };
    }
  }
  return best ? { col: best.col, row: best.row } : null;
}

interface RegionInfo {
  region: Uint8Array;
  cells: { col: number; row: number }[];
  minCol: number;
  maxCol: number;
  minRow: number;
  maxRow: number;
}

// §3.3 step 4 — 4-connected component of OPEN containing the seed. Disconnected slivers of
// CAND∧OPEN not reachable from the seed are simply not part of `region` (discarded).
function floodFill(raster: Raster, mask: Uint8Array, seed: { col: number; row: number }): RegionInfo {
  const region = new Uint8Array(raster.cols * raster.rows);
  const stack: { col: number; row: number }[] = [seed];
  const cells: { col: number; row: number }[] = [];
  region[cellIndex(raster, seed.col, seed.row)] = 1;
  let minCol = seed.col;
  let maxCol = seed.col;
  let minRow = seed.row;
  let maxRow = seed.row;

  while (stack.length > 0) {
    const { col, row } = stack.pop()!;
    cells.push({ col, row });
    if (col < minCol) minCol = col;
    if (col > maxCol) maxCol = col;
    if (row < minRow) minRow = row;
    if (row > maxRow) maxRow = row;

    const neighbors: [number, number][] = [
      [col + 1, row],
      [col - 1, row],
      [col, row + 1],
      [col, row - 1],
    ];
    for (const [nc, nr] of neighbors) {
      if (!inGrid(raster, nc, nr)) continue;
      const nidx = cellIndex(raster, nc, nr);
      if (region[nidx]) continue;
      if (!isOpen(raster, mask, nidx)) continue;
      region[nidx] = 1;
      stack.push({ col: nc, row: nr });
    }
  }
  return { region, cells, minCol, maxCol, minRow, maxRow };
}

// §3.4 — largest inscribed axis-aligned square of cells, by DP over the region's bbox sub-grid.
function largestInscribedSquare(raster: Raster, info: RegionInfo): number {
  const w = info.maxCol - info.minCol + 1;
  const h = info.maxRow - info.minRow + 1;
  const dp: number[] = new Array(w * h).fill(0);
  let best = 0;
  for (let row = 0; row < h; row++) {
    for (let col = 0; col < w; col++) {
      const idx = cellIndex(raster, col + info.minCol, row + info.minRow);
      if (!info.region[idx]) continue;
      const here = row * w + col;
      if (row === 0 || col === 0) {
        dp[here] = 1;
      } else {
        dp[here] = 1 + Math.min(dp[here - 1]!, dp[here - w]!, dp[here - w - 1]!);
      }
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

interface RawOpeningEdge {
  side: Side;
  line: number; // row for S/N, col for E/W
  pos: number; // col for S/N, row for E/W
}

interface BoundaryResult {
  wallLength: number;
  openingLength: number;
  heightLens: { height: number; len: number }[];
  openings: Opening[];
  polygon: Polygon;
}

// §3.5 boundary walk, done as a single pass over region cells that both classifies each boundary
// edge (wall vs opening, per §3.5) and collects the directed edges that stitch into the region's
// rectilinear outline (§3.3 step 5), since both are the same walk over the same edges.
function traceBoundary(raster: Raster, info: RegionInfo, volumes: Volume[]): BoundaryResult {
  let wallLength = 0;
  let openingLength = 0;
  const heightLens: { height: number; len: number }[] = [];
  const rawOpenings: RawOpeningEdge[] = [];
  const edgeMap = new Map<string, string>();
  const corner = (i: number, j: number) => `${i},${j}`;

  const emit = (fromI: number, fromJ: number, toI: number, toJ: number, side: Side, neighborCol: number, neighborRow: number) => {
    const neighborInGrid = inGrid(raster, neighborCol, neighborRow);
    const neighborIdx = neighborInGrid ? cellIndex(raster, neighborCol, neighborRow) : -1;
    const isWall = neighborInGrid && raster.SOLID[neighborIdx] === 1;

    if (isWall) {
      wallLength += raster.cell;
      const owner = raster.ownerVolume[neighborIdx] ?? -1;
      if (owner >= 0) heightLens.push({ height: volumes[owner]!.height, len: raster.cell });
    } else {
      openingLength += raster.cell;
      if (side === 'S' || side === 'N') {
        rawOpenings.push({ side, line: side === 'S' ? fromJ : fromJ, pos: fromI });
      } else {
        rawOpenings.push({ side, line: fromI, pos: fromJ });
      }
    }
    edgeMap.set(corner(fromI, fromJ), corner(toI, toJ));
  };

  for (const { col, row } of info.cells) {
    // South edge: (col,row) -> (col+1,row)
    if (!inGrid(raster, col, row - 1) || !info.region[cellIndex(raster, col, row - 1)]) {
      emit(col, row, col + 1, row, 'S', col, row - 1);
    }
    // East edge: (col+1,row) -> (col+1,row+1)
    if (!inGrid(raster, col + 1, row) || !info.region[cellIndex(raster, col + 1, row)]) {
      emit(col + 1, row, col + 1, row + 1, 'E', col + 1, row);
    }
    // North edge: (col+1,row+1) -> (col,row+1)
    if (!inGrid(raster, col, row + 1) || !info.region[cellIndex(raster, col, row + 1)]) {
      emit(col + 1, row + 1, col, row + 1, 'N', col, row + 1);
    }
    // West edge: (col,row+1) -> (col,row)
    if (!inGrid(raster, col - 1, row) || !info.region[cellIndex(raster, col - 1, row)]) {
      emit(col, row + 1, col, row, 'W', col - 1, row);
    }
  }

  // Merge contiguous same-line opening edges into Opening runs (§3.5 "merge straight runs").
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
      if (breakHere) {
        const first = edges[runStart]!;
        const last = edges[i - 1]!;
        const length = (last.pos - first.pos + 1) * raster.cell;
        let midpoint: Vec2;
        if (side === 'S') {
          midpoint = { x: raster.minX + ((first.pos + last.pos + 1) / 2) * raster.cell, y: raster.minY + line * raster.cell };
        } else if (side === 'N') {
          midpoint = { x: raster.minX + ((first.pos + last.pos + 1) / 2) * raster.cell, y: raster.minY + (line + 1) * raster.cell };
        } else if (side === 'E') {
          midpoint = { x: raster.minX + (line + 1) * raster.cell, y: raster.minY + ((first.pos + last.pos + 1) / 2) * raster.cell };
        } else {
          midpoint = { x: raster.minX + line * raster.cell, y: raster.minY + ((first.pos + last.pos + 1) / 2) * raster.cell };
        }
        openings.push({ midpoint, length, outwardNormal: side, kind: 'gap', sheltered: false });
        runStart = i;
      }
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

  return { wallLength, openingLength, heightLens, openings, polygon };
}

function widthClassOf(W: number, [c0, c1, c2]: [number, number, number]): WidthClass {
  return W < c0 ? 'sliver' : W < c1 ? 'passage' : W < c2 ? 'court' : 'plaza';
}
function enclosureClassOf(HW: number, [c0, c1, c2]: [number, number, number]): EnclosureClass {
  return HW < c0 ? 'open' : HW < c1 ? 'semi' : HW < c2 ? 'enclosed' : 'well';
}
function shadeClassOf(hoursAbove: number, [c0, c1]: [number, number]): ShadeClass {
  return hoursAbove < c0 ? 'exposed' : hoursAbove < c1 ? 'partial' : 'sheltered';
}

// §3.9 — first match wins.
function typeOf(W: number, HW: number, midShade: number, params: Params): OccupancyType {
  const t = params.voidTyping;
  if (W < t.Wpass || HW > t.HWdark) return 'passage';
  if (W >= t.Wgather) return 'gather';
  if (midShade >= params.sun.shadeThreshold) return 'seat';
  return 'yard';
}

export function extractVoids(lattice: Lattice, raster: Raster, params: Params, computeShadeCurve = true): VoidRecord[] {
  const frames = Object.values(lattice.slots).filter((s) => s.role === 'frame' && s.built !== null);
  const voids: VoidRecord[] = [];

  for (const F of frames) {
    const { mask, court } = buildCandMask(raster, lattice, F, params);
    const seed = findSeed(raster, mask, F.built!.cx, F.built!.cy);
    const band: VoidBand = F.id === 'R' ? 'shared' : F.band;

    if (!seed) {
      voids.push({
        id: `V:${F.id}`,
        frameSlotId: F.id,
        scale: F.scale,
        band,
        nominalInterior: court,
        polygon: [],
        bbox: { min: { x: court.cx, y: court.cy }, max: { x: court.cx, y: court.cy } },
        area: 0,
        W: 0,
        Wnominal: court.edge,
        H: { mean: 0, min: 0, max: 0 },
        HW: 0,
        boundary: { wallLength: 0, openingLength: 0, porosity: 0 },
        openings: [],
        wind: { exposure: 0, shelteredFraction: 0 },
        shade: ZERO_SHADE,
        type: 'none',
        classes: {
          width: widthClassOf(0, params.voidTyping.widthClasses),
          enclosure: enclosureClassOf(0, params.voidTyping.enclosureClasses),
          shade: shadeClassOf(0, params.voidTyping.shadeClasses),
        },
        flags: ['collapsed'],
      });
      continue;
    }

    const info = floodFill(raster, mask, seed);
    const area = info.cells.length * raster.cell * raster.cell;
    const W = largestInscribedSquare(raster, info);
    const boundary = traceBoundary(raster, info, lattice.volumes);
    const wallLength = boundary.wallLength;
    const openingLength = boundary.openingLength;
    const porosity = wallLength + openingLength > 0 ? openingLength / (wallLength + openingLength) : 0;

    const heights = boundary.heightLens;
    const Hmean =
      heights.length > 0 ? heights.reduce((a, h) => a + h.height * h.len, 0) / heights.reduce((a, h) => a + h.len, 0) : 0;
    const Hmin = heights.length > 0 ? Math.min(...heights.map((h) => h.height)) : 0;
    const Hmax = heights.length > 0 ? Math.max(...heights.map((h) => h.height)) : 0;
    const HW = W > 0 ? Hmean / W : 0;

    const bbox = {
      min: { x: raster.minX + info.minCol * raster.cell, y: raster.minY + info.minRow * raster.cell },
      max: { x: raster.minX + (info.maxCol + 1) * raster.cell, y: raster.minY + (info.maxRow + 1) * raster.cell },
    };

    const flags: VoidFlag[] = [];
    let type: OccupancyType;
    let shade: ShadeResult;

    if (wallLength === 0) {
      flags.push('leaks');
      type = 'none';
      shade = ZERO_SHADE;
    } else {
      if (F.id === 'R' && lattice.params.depth >= 1 && porosity === 0) flags.push('gap_inactive');

      if (computeShadeCurve) {
        const regionCells: Vec2[] = info.cells.map(({ col, row }) => cellCenter(raster, col, row));
        shade = computeShade(regionCells, bbox, lattice.volumes, lattice.params.sun, lattice.params.northBearingOfY);
      } else {
        shade = ZERO_SHADE;
      }
      const midShade = shade.atReportTimes[params.sun.middayTime] ?? 0;
      type = typeOf(W, HW, midShade, params);
    }

    voids.push({
      id: `V:${F.id}`,
      frameSlotId: F.id,
      scale: F.scale,
      band,
      nominalInterior: court,
      polygon: boundary.polygon,
      bbox,
      area,
      W,
      Wnominal: court.edge,
      H: { mean: Hmean, min: Hmin, max: Hmax },
      HW,
      boundary: { wallLength, openingLength, porosity },
      openings: boundary.openings,
      wind: { exposure: 0, shelteredFraction: 0 },
      shade,
      type,
      classes: {
        width: widthClassOf(W, params.voidTyping.widthClasses),
        enclosure: enclosureClassOf(HW, params.voidTyping.enclosureClasses),
        shade: shadeClassOf(shade.hoursAbove, params.voidTyping.shadeClasses),
      },
      flags,
    });
  }

  return voids;
}

export function extractVoidsFromParams(lattice: Lattice, params: Params, computeShadeCurve = true): VoidRecord[] {
  const raster = buildRaster(lattice.summary.envelopeEdge, lattice.volumes);
  return extractVoids(lattice, raster, params, computeShadeCurve);
}
