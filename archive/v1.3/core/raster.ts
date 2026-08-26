// §3.2 Raster. One global raster over the root square plus a 0.1·E_D margin. Cell-centre
// sampling: a cell belongs to a shape iff its centre lies inside that shape — no polygon
// clipping anywhere downstream.
import type { Square } from './params.js';
import type { Volume } from './lattice.js';

export interface Raster {
  cell: number;
  cols: number;
  rows: number;
  minX: number; // world x of the raster's min corner (col 0's left edge)
  minY: number; // world y of the raster's min corner (row 0's bottom edge)
  SOLID: Uint8Array; // built unit footprints (and, in site mode, solid obstacles — not built yet)
  SOFT: Uint8Array; // soft obstacles; informational only — not built yet, always 0
  OUT: Uint8Array; // outside site.boundary — not built yet (paper mode), always 0
  ownerVolume: Int32Array; // index into the volumes[] passed to buildRaster, or -1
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

export function cellCenter(r: Raster, col: number, row: number): { x: number; y: number } {
  return { x: r.minX + (col + 0.5) * r.cell, y: r.minY + (row + 0.5) * r.cell };
}

export function worldToCell(r: Raster, x: number, y: number): { col: number; row: number } {
  return {
    col: Math.floor((x - r.minX) / r.cell),
    row: Math.floor((y - r.minY) / r.cell),
  };
}

// Column/row range (inclusive) whose cells could possibly have their centre inside `sq`.
function colRowRangeForSquare(r: Raster, sq: Square): { c0: number; c1: number; r0: number; r1: number } {
  const half = sq.edge / 2;
  const lo = worldToCell(r, sq.cx - half, sq.cy - half);
  const hi = worldToCell(r, sq.cx + half, sq.cy + half);
  return {
    c0: clamp(lo.col, 0, r.cols - 1),
    c1: clamp(hi.col, 0, r.cols - 1),
    r0: clamp(lo.row, 0, r.rows - 1),
    r1: clamp(hi.row, 0, r.rows - 1),
  };
}

// Cell-centre-inside-square test with a small epsilon so a cell centre that lands exactly on a
// shared edge between two abutting squares (T0.4's degenerate case) is claimed by exactly one.
const EPS = 1e-9;
function centerInSquare(x: number, y: number, sq: Square): boolean {
  const half = sq.edge / 2;
  return x >= sq.cx - half - EPS && x < sq.cx + half - EPS && y >= sq.cy - half - EPS && y < sq.cy + half - EPS;
}

export function forEachCellInSquare(r: Raster, sq: Square, cb: (col: number, row: number) => void): void {
  const { c0, c1, r0, r1 } = colRowRangeForSquare(r, sq);
  for (let row = r0; row <= r1; row++) {
    for (let col = c0; col <= c1; col++) {
      const { x, y } = cellCenter(r, col, row);
      if (centerInSquare(x, y, sq)) cb(col, row);
    }
  }
}

export function buildRaster(envelopeEdge: number, volumes: Volume[]): Raster {
  const margin = 0.1 * envelopeEdge;
  const half = envelopeEdge / 2 + margin;
  const cell = clamp(envelopeEdge / 400, 0.05, 0.25);
  const span = 2 * half;
  const cols = Math.max(1, Math.ceil(span / cell));
  const rows = cols;
  const minX = -span / 2;
  const minY = -span / 2;

  const n = cols * rows;
  const raster: Raster = {
    cell,
    cols,
    rows,
    minX,
    minY,
    SOLID: new Uint8Array(n),
    SOFT: new Uint8Array(n),
    OUT: new Uint8Array(n),
    ownerVolume: new Int32Array(n).fill(-1),
  };

  volumes.forEach((v, i) => {
    forEachCellInSquare(raster, v.footprint, (col, row) => {
      const idx = cellIndex(raster, col, row);
      raster.SOLID[idx] = 1;
      raster.ownerVolume[idx] = i;
    });
  });

  return raster;
}
