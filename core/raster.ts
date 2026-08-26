// §3.2 Raster, adapted for rev 2's rotated footprints: point-in-OBB (`contains`, §2.2) replaces
// rev 1.3's point-in-square test. This version rasterizes an explicit list of OBBs over their own
// bounding box + margin — used both by objective.ts's per-placement view points (§2.5) and, once
// extract.ts exists (§7 step 2), by void extraction.
import type { OBB, Vec2 } from './params.js';
import { contains } from './geom.js';

export interface Raster {
  cell: number;
  cols: number;
  rows: number;
  minX: number;
  minY: number;
  SOLID: Uint8Array;
  // Per-cell height of whichever obb (by index into the `obbs` passed to buildRaster) owns that
  // solid cell; 0 elsewhere. Only populated when buildRaster is given a parallel `heights` array
  // (extraction does; objective.ts's placement-search raster doesn't need it and leaves it zeroed).
  HEIGHT: Float64Array;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function cellIndex(r: Raster, col: number, row: number): number {
  return row * r.cols + col;
}
export function inGrid(r: Raster, col: number, row: number): boolean {
  return col >= 0 && col < r.cols && row >= 0 && row < r.rows;
}
export function cellCenter(r: Raster, col: number, row: number): Vec2 {
  return { x: r.minX + (col + 0.5) * r.cell, y: r.minY + (row + 0.5) * r.cell };
}
export function worldToCell(r: Raster, x: number, y: number): { col: number; row: number } {
  return { col: Math.floor((x - r.minX) / r.cell), row: Math.floor((y - r.minY) / r.cell) };
}

export function buildRaster(obbs: OBB[], marginFt: number, heights?: number[]): Raster {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const obb of obbs) {
    const diag = Math.hypot(obb.w / 2, obb.d / 2);
    minX = Math.min(minX, obb.c.x - diag);
    maxX = Math.max(maxX, obb.c.x + diag);
    minY = Math.min(minY, obb.c.y - diag);
    maxY = Math.max(maxY, obb.c.y + diag);
  }
  minX -= marginFt;
  maxX += marginFt;
  minY -= marginFt;
  maxY += marginFt;

  const spanX = Math.max(maxX - minX, marginFt);
  const spanY = Math.max(maxY - minY, marginFt);
  const envelopeSide = Math.max(spanX, spanY);
  const cell = clamp(envelopeSide / 400, 0.25, 1.0);
  const cols = Math.max(1, Math.ceil(spanX / cell));
  const rows = Math.max(1, Math.ceil(spanY / cell));

  const raster: Raster = { cell, cols, rows, minX, minY, SOLID: new Uint8Array(cols * rows), HEIGHT: new Float64Array(cols * rows) };
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const { x, y } = cellCenter(raster, col, row);
      for (let i = 0; i < obbs.length; i++) {
        if (contains(obbs[i]!, { x, y })) {
          const idx = cellIndex(raster, col, row);
          raster.SOLID[idx] = 1;
          if (heights) raster.HEIGHT[idx] = heights[i]!;
          break;
        }
      }
    }
  }
  return raster;
}
