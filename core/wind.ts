// §3.8 Wind. Per opening: how directly it faces the wind, and whether something upwind shelters
// it. Redundant with `enclosure.windwardBlocked` (§3.6) for a court as a whole — kept because it
// is per-opening and names which breezeway the wind actually enters by. No rev 1.3 file existed to
// carry this over from (wind was a stub there, §7 preamble note); this is written fresh from §3.8's
// formulas, reusing the same raster-marching primitive sightline.ts uses for its own rays.
import type { Vec2 } from './params.js';
import { cellIndex, inGrid, worldToCell, type Raster } from './raster.js';
import type { Opening } from './voids.js';

export interface WindResult {
  exposure: number;
  shelteredFraction: number;
}

function bearingVec(bearingDeg: number): Vec2 {
  const rad = (bearingDeg * Math.PI) / 180;
  return { x: Math.sin(rad), y: Math.cos(rad) };
}

// March from `origin` toward `dir`, `raster.cell` at a time, up to `distance` ft. True if SOLID is
// hit before running out of distance or leaving the raster.
function marchHitsSolid(raster: Raster, solid: Uint8Array, origin: Vec2, dir: Vec2, distance: number): boolean {
  const step = raster.cell;
  const steps = Math.ceil(distance / step);
  for (let i = 1; i <= steps; i++) {
    const d = i * step;
    if (d > distance) return false;
    const x = origin.x + dir.x * d;
    const y = origin.y + dir.y * d;
    const { col, row } = worldToCell(raster, x, y);
    if (!inGrid(raster, col, row)) return false;
    if (solid[cellIndex(raster, col, row)]) return true;
  }
  return false;
}

// §3.8: facing = max(0, dot(outwardNormal, what_from)); sheltered if an upwind march of 5*H.mean
// hits a built volume of height >= 0.5*H.mean before it would reach this opening. Every volume
// shares one wallHeight (R11), so "height >= 0.5*H.mean" is automatically true of anything the
// march can hit — the march itself (does anything stand upwind at all) is the only live condition.
export function evaluateWind(openings: Opening[], hMean: number, bearingFrom: number, raster: Raster, solid: Uint8Array): WindResult {
  if (openings.length === 0) return { exposure: 0, shelteredFraction: 0 };
  const upwind = bearingVec(bearingFrom);
  const marchDistance = 5 * hMean;

  let lengthSum = 0;
  let exposureSum = 0;
  let shelteredLengthSum = 0;

  for (const o of openings) {
    const facing = Math.max(0, o.outwardNormal.x * upwind.x + o.outwardNormal.y * upwind.y);
    const sheltered = marchHitsSolid(raster, solid, o.midpoint, upwind, marchDistance);
    o.sheltered = sheltered;
    lengthSum += o.length;
    exposureSum += o.length * facing * (sheltered ? 0 : 1);
    if (sheltered) shelteredLengthSum += o.length;
  }

  return {
    exposure: lengthSum > 0 ? exposureSum / lengthSum : 0,
    shelteredFraction: lengthSum > 0 ? shelteredLengthSum / lengthSum : 0,
  };
}
