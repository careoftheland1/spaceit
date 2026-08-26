// §3.3 Void extraction. Rasterise, classify enclosed-vs-exterior by sightline (not proximity),
// then split the enclosed area into distinct pockets with a distance-transform watershed. No
// frames, no nominal courts to seed from — this is the geometric method rev 1.3's lattice-seeded
// candidate step is replaced by. Court-vs-throat is not decided here: every region found here
// (basin or leftover ridge) is handed to voids.ts unlabeled, and voids.ts decides kind from the
// region's own computed hit fraction — labeling it here by watershed-basin-vs-ridge would smuggle
// back a topological/width proxy for the same decision this file just stopped making on the
// enclosed/exterior boundary.
import type { OBB, Vec2 } from './params.js';
import { buildRaster, cellCenter, cellIndex, inGrid, type Raster } from './raster.js';
import { distanceTransform2D } from './dt.js';
import { sightlineAt, OPEN_HIT_THRESHOLD } from './sightline.js';
import { MIN_COURT_RADIUS } from './palette.js';

export interface RegionInfo {
  cells: { col: number; row: number }[];
  minCol: number;
  maxCol: number;
  minRow: number;
  maxRow: number;
}

export interface ExtractedRegion {
  region: RegionInfo;
  centre: Vec2; // the region's DT maximum
  dtAtCentre: number; // ft
}

export interface ExtractionResult {
  raster: Raster;
  dtToSolidFt: Float64Array; // distance to nearest SOLID cell, ft, one per raster cell
  regions: ExtractedRegion[];
}

function dtFeetOf(mask: Uint8Array, raster: Raster): Float64Array {
  const sq = distanceTransform2D(mask, raster.cols, raster.rows);
  const out = new Float64Array(sq.length);
  for (let i = 0; i < sq.length; i++) out[i] = Math.sqrt(sq[i]!) * raster.cell;
  return out;
}

// Enclosed vs. exterior, by the same sightline test §3.6 uses to report per-void enclosure — not by
// proximity to a wall. (The generator's placement-time objective scores enclosure the same way in
// spirit — hit fraction of a ray sweep — but via its own analytic ray-OBB test for speed inside the
// search loop, per sightline.ts's header note; this reuses the raster-marching version directly since
// extraction isn't on that hot path.) A cell is enclosed if a ray sweep from its centre mostly strikes
// mass before escaping; open ground next to a single building still reads as open, because most rays
// cast from it escape freely.
//
// Horizon: an unbounded ray (capped only by leaving the raster) was tried first and over-includes —
// a point anywhere near a multi-volume cluster typically has *several* different volumes visible at
// different bearings, so "mostly hits something eventually" ends up true across the whole cluster's
// neighborhood, not just its tight pockets. sightlineForVoid avoids this by scaling its horizon to
// the void's own width, which isn't known yet here (that's what this pass is computing). So this
// reuses `sightline.horizonMin` — the spec's own floor for "how far a sightline reading bothers
// looking," already independent of gap.max — rather than inventing a second distance constant.
//
// Ray count here is deliberately lower than the 360 used for the per-void reported reading
// (sightlineForVoid): this runs once per raster cell (tens of thousands of cells) rather than once
// per void, and the mask only needs to distinguish open from enclosed, not report a precise fraction.
const CLASSIFY_RAYS = 16;

function computeEnclosedMask(raster: Raster, horizon: number): Uint8Array {
  const enc = new Uint8Array(raster.cols * raster.rows);
  for (let row = 0; row < raster.rows; row++) {
    for (let col = 0; col < raster.cols; col++) {
      const idx = cellIndex(raster, col, row);
      if (raster.SOLID[idx]) continue;
      const origin = cellCenter(raster, col, row);
      const sample = sightlineAt(raster, raster.SOLID, origin, horizon, CLASSIFY_RAYS, 0);
      if (sample.hitFraction >= OPEN_HIT_THRESHOLD) enc[idx] = 1;
    }
  }
  return enc;
}

// §3.3: "seeds = local maxima of DT with DT >= minCourtRadius." A strict 3x3-neighbour local max is
// too sensitive to single-cell DT wiggle: a long connective corridor (the enclosed mask is often one
// connected region, not several) has a local bump every few cells along its length, each technically
// a 3x3 local max, and each would seed its own basin — the exact over-segmentation this tool exists
// to not produce. Non-maximum suppression over a radius fixes this: a candidate only survives if
// nothing within `minRadius` (not just the immediate ring) beats it. The natural radius is
// `minRadius` itself — a peak that isn't even the best point within one palette-scale of itself
// isn't a distinct pocket, it's a wiggle on the way to one. (Unlike §2.5's view-point peaks, there
// is no "near >= 2 volumes" restriction here — that condition is specific to the generator's pocket
// search, not to extraction.)
function localMaxima(dtFt: Float64Array, raster: Raster, mask: Uint8Array, minRadius: number): { col: number; row: number; dt: number }[] {
  const peaks: { col: number; row: number; dt: number }[] = [];
  const radiusCells = Math.max(1, Math.ceil(minRadius / raster.cell));
  for (let row = 0; row < raster.rows; row++) {
    for (let col = 0; col < raster.cols; col++) {
      const idx = cellIndex(raster, col, row);
      if (!mask[idx]) continue;
      const here = dtFt[idx]!;
      if (here < minRadius) continue;
      let isMax = true;
      for (let dr = -radiusCells; dr <= radiusCells && isMax; dr++) {
        for (let dc = -radiusCells; dc <= radiusCells; dc++) {
          if (dr === 0 && dc === 0) continue;
          const nc = col + dc;
          const nr = row + dr;
          if (!inGrid(raster, nc, nr)) continue;
          if (dtFt[cellIndex(raster, nc, nr)]! > here) {
            isMax = false;
            break;
          }
        }
      }
      if (isMax) peaks.push({ col, row, dt: here });
    }
  }
  return peaks;
}

function neighborsOf(raster: Raster, idx: number): number[] {
  const col = idx % raster.cols;
  const row = Math.floor(idx / raster.cols);
  const out: number[] = [];
  if (inGrid(raster, col + 1, row)) out.push(cellIndex(raster, col + 1, row));
  if (inGrid(raster, col - 1, row)) out.push(cellIndex(raster, col - 1, row));
  if (inGrid(raster, col, row + 1)) out.push(cellIndex(raster, col, row + 1));
  if (inGrid(raster, col, row - 1)) out.push(cellIndex(raster, col, row - 1));
  return out;
}

// 8-connected neighbors. Watershed ridges (throat cells, §3.3) are naturally one-cell-wide
// diagonal lines; grouping them with 4-connectivity shatters a single ridge into a fragment at
// every diagonal turn (observed: a continuous ridge split into dozens of 1-2 cell "throats").
// Courts/basins come from the watershed labeling directly, not from this function, so widening
// connectivity here only affects how throat fragments are merged into regions.
function neighborsOf8(raster: Raster, idx: number): number[] {
  const col = idx % raster.cols;
  const row = Math.floor(idx / raster.cols);
  const out: number[] = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      if (inGrid(raster, col + dc, row + dr)) out.push(cellIndex(raster, col + dc, row + dr));
    }
  }
  return out;
}

// §3.3: "basins = watershed of -DT over ENC from seeds." A priority-flood watershed: cells are
// claimed in descending DT order (equivalent to ascending -DT, so the seeds — DT maxima — flood
// first). A cell reached from more than one basin becomes a ridge and stays unlabeled; ridge cells,
// plus anything DT never reaches minCourtRadius along, fall out as throats (grouped below).
function watershed(raster: Raster, mask: Uint8Array, dtFt: Float64Array, seeds: { col: number; row: number }[]): Int32Array {
  const labels = new Int32Array(raster.cols * raster.rows);
  interface HeapItem {
    idx: number;
    dt: number;
  }
  const heap: HeapItem[] = [];
  const push = (item: HeapItem) => {
    heap.push(item);
    let i = heap.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heap[p]!.dt >= heap[i]!.dt) break;
      [heap[p], heap[i]] = [heap[i]!, heap[p]!];
      i = p;
    }
  };
  const pop = (): HeapItem | undefined => {
    if (heap.length === 0) return undefined;
    const top = heap[0]!;
    const last = heap.pop()!;
    if (heap.length > 0) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = 2 * i + 2;
        let m = i;
        if (l < heap.length && heap[l]!.dt > heap[m]!.dt) m = l;
        if (r < heap.length && heap[r]!.dt > heap[m]!.dt) m = r;
        if (m === i) break;
        [heap[i], heap[m]] = [heap[m]!, heap[i]!];
        i = m;
      }
    }
    return top;
  };

  let nextLabel = 1;
  for (const s of seeds) {
    const idx = cellIndex(raster, s.col, s.row);
    if (labels[idx] !== 0) continue;
    labels[idx] = nextLabel++;
    for (const n of neighborsOf(raster, idx)) {
      if (mask[n] && labels[n] === 0) push({ idx: n, dt: dtFt[n]! });
    }
  }

  for (;;) {
    const item = pop();
    if (!item) break;
    if (labels[item.idx] !== 0) continue;
    const neighborLabels = new Set<number>();
    for (const n of neighborsOf(raster, item.idx)) {
      const label = labels[n]!;
      if (mask[n] && label > 0) neighborLabels.add(label);
    }
    if (neighborLabels.size === 0) continue;
    if (neighborLabels.size === 1) {
      const label = [...neighborLabels][0]!;
      labels[item.idx] = label;
      for (const n of neighborsOf(raster, item.idx)) {
        if (mask[n] && labels[n] === 0) push({ idx: n, dt: dtFt[n]! });
      }
    }
    // size > 1: ridge cell between two basins — left unlabeled, becomes part of a throat.
  }
  return labels;
}

function connectedComponents(raster: Raster, mask: Uint8Array): { col: number; row: number }[][] {
  const visited = new Uint8Array(raster.cols * raster.rows);
  const comps: { col: number; row: number }[][] = [];
  for (let row = 0; row < raster.rows; row++) {
    for (let col = 0; col < raster.cols; col++) {
      const idx = cellIndex(raster, col, row);
      if (!mask[idx] || visited[idx]) continue;
      const comp: { col: number; row: number }[] = [];
      const stack = [idx];
      visited[idx] = 1;
      while (stack.length > 0) {
        const cur = stack.pop()!;
        const c = cur % raster.cols;
        const r = Math.floor(cur / raster.cols);
        comp.push({ col: c, row: r });
        for (const n of neighborsOf8(raster, cur)) {
          if (!mask[n] || visited[n]) continue;
          visited[n] = 1;
          stack.push(n);
        }
      }
      comps.push(comp);
    }
  }
  return comps;
}

function regionFromCells(cells: { col: number; row: number }[]): RegionInfo {
  let minCol = Infinity;
  let maxCol = -Infinity;
  let minRow = Infinity;
  let maxRow = -Infinity;
  for (const c of cells) {
    minCol = Math.min(minCol, c.col);
    maxCol = Math.max(maxCol, c.col);
    minRow = Math.min(minRow, c.row);
    maxRow = Math.max(maxRow, c.row);
  }
  return { cells, minCol, maxCol, minRow, maxRow };
}

function peakOf(raster: Raster, dtFt: Float64Array, cells: { col: number; row: number }[]): { centre: Vec2; dt: number } {
  let best = cells[0]!;
  let bestDt = -Infinity;
  for (const c of cells) {
    const dt = dtFt[cellIndex(raster, c.col, c.row)]!;
    if (dt > bestDt) {
      bestDt = dt;
      best = c;
    }
  }
  return { centre: cellCenter(raster, best.col, best.row), dt: bestDt };
}

export interface ExtractionParams {
  gap: { min: number; max: number };
  sightline: { horizonMin: number };
}

export function extract(obbs: OBB[], params: ExtractionParams, heights?: number[]): ExtractionResult {
  const marginFt = 2 * params.gap.max;
  const raster = buildRaster(obbs, marginFt, heights);

  const dtToSolidFt = dtFeetOf(raster.SOLID, raster);
  const enc = computeEnclosedMask(raster, params.sightline.horizonMin);

  const peaks = localMaxima(dtToSolidFt, raster, enc, MIN_COURT_RADIUS);
  const labels = watershed(raster, enc, dtToSolidFt, peaks);

  const byLabel = new Map<number, { col: number; row: number }[]>();
  const throatMask = new Uint8Array(raster.SOLID.length);
  for (let row = 0; row < raster.rows; row++) {
    for (let col = 0; col < raster.cols; col++) {
      const idx = cellIndex(raster, col, row);
      if (!enc[idx]) continue;
      const label = labels[idx]!;
      if (label > 0) {
        const arr = byLabel.get(label) ?? [];
        arr.push({ col, row });
        byLabel.set(label, arr);
      } else {
        throatMask[idx] = 1;
      }
    }
  }

  const regions: ExtractedRegion[] = [];
  for (const [, cells] of byLabel) {
    const info = regionFromCells(cells);
    const { centre, dt } = peakOf(raster, dtToSolidFt, cells);
    regions.push({ region: info, centre, dtAtCentre: dt });
  }
  for (const comp of connectedComponents(raster, throatMask)) {
    const info = regionFromCells(comp);
    const { centre, dt } = peakOf(raster, dtToSolidFt, comp);
    regions.push({ region: info, centre, dtAtCentre: dt });
  }

  return { raster, dtToSolidFt, regions };
}
