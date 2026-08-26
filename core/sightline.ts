// §3.6 Enclosure by sightline — the evaluation-time reading, reported per void. Rays march along
// the raster in cell steps (distinct from objective.ts's analytic ray-OBB test, which drives the
// generator's placement search under a tight time budget; this one is the reported reading and can
// afford to be literal about what §3.6 specifies).
import type { Vec2 } from './params.js';
import { cellIndex, inGrid, worldToCell, type Raster } from './raster.js';

// §3.6: "open" is hit < 0.5. The one enclosure threshold in the tool — extraction's enclosed/exterior
// mask, court-vs-throat kind, and the reported enclosure class all read the same boundary, so a
// cell/void that would be called "open" is never separately called "enclosed" by another consumer.
export const OPEN_HIT_THRESHOLD = 0.5;

export interface SightlineSample {
  hitFraction: number;
  largestGapDeg: number;
  meanHitDistance: number;
  windwardBlocked: number;
  lowSunBlocked: number;
}

function bearingVec(bearingDeg: number): Vec2 {
  const rad = (bearingDeg * Math.PI) / 180;
  return { x: Math.sin(rad), y: Math.cos(rad) };
}

function circularDiff(a: number, b: number): number {
  const na = ((a % 360) + 360) % 360;
  const nb = ((b % 360) + 360) % 360;
  const d = Math.abs(na - nb);
  return Math.min(d, 360 - d);
}

// One ray: march from `origin` in direction `dir`, `raster.cell` at a time, until it enters SOLID,
// leaves the raster, or exceeds `horizon`. Returns the hit distance, or null if it escapes.
function castRay(raster: Raster, solid: Uint8Array, origin: Vec2, dir: Vec2, horizon: number): number | null {
  const step = raster.cell;
  const steps = Math.ceil(horizon / step);
  for (let i = 1; i <= steps; i++) {
    const dist = i * step;
    if (dist > horizon) return null;
    const x = origin.x + dir.x * dist;
    const y = origin.y + dir.y * dist;
    const { col, row } = worldToCell(raster, x, y);
    if (!inGrid(raster, col, row)) return null;
    if (solid[cellIndex(raster, col, row)]) return dist;
  }
  return null;
}

// §3.6, one sample point: cast `rayCount` rays, classify each hit/escape, and report the
// per-point statistics. Ray weighting (the low-sun 1.5x used by the generator's objective, §2.4)
// is not part of this reading — §3.6 defines hitFraction as an unweighted fraction of rays.
export function sightlineAt(raster: Raster, solid: Uint8Array, origin: Vec2, horizon: number, rayCount: number, windBearingFrom: number): SightlineSample {
  let hits = 0;
  let hitDistSum = 0;
  const escapes: boolean[] = new Array(rayCount);
  let windwardHits = 0;
  let windwardTotal = 0;
  let lowSunHits = 0;
  let lowSunTotal = 0;

  for (let i = 0; i < rayCount; i++) {
    const bearing = (360 * i) / rayCount;
    const dir = bearingVec(bearing);
    const dist = castRay(raster, solid, origin, dir, horizon);
    const hit = dist !== null;
    escapes[i] = !hit;
    if (hit) {
      hits++;
      hitDistSum += dist!;
    }
    if (circularDiff(bearing, windBearingFrom) <= 45) {
      windwardTotal++;
      if (hit) windwardHits++;
    }
    if (bearing >= 240 && bearing <= 300) {
      lowSunTotal++;
      if (hit) lowSunHits++;
    }
  }

  let largestGapRays = 0;
  if (escapes.every((e) => e)) {
    largestGapRays = rayCount;
  } else {
    let run = 0;
    for (let i = 0; i < rayCount * 2; i++) {
      if (escapes[i % rayCount]) {
        run++;
        largestGapRays = Math.max(largestGapRays, run);
      } else {
        run = 0;
      }
    }
  }

  return {
    hitFraction: hits / rayCount,
    largestGapDeg: Math.min((largestGapRays * 360) / rayCount, 360),
    meanHitDistance: hits > 0 ? hitDistSum / hits : 0,
    windwardBlocked: windwardTotal > 0 ? windwardHits / windwardTotal : 0,
    lowSunBlocked: lowSunTotal > 0 ? lowSunHits / lowSunTotal : 0,
  };
}

export interface VoidEnclosure {
  hitFraction: number;
  largestGapDeg: number;
  meanHitDistance: number;
  windwardBlocked: number;
  lowSunBlocked: number;
  samplePoints: Vec2[];
}

// §3.6: sample points are the DT maximum, plus — when samplePoints === 5 — four points at half
// the DT radius toward the cardinal directions. Void values are the mean over sample points, with
// largestGap taking the max instead (a single wide-open cardinal shouldn't be averaged away).
export function sightlineForVoid(
  raster: Raster,
  solid: Uint8Array,
  centre: Vec2,
  dtAtCentre: number,
  params: { rays: number; samplePoints: 1 | 5; horizonFactor: number; horizonMin: number },
  windBearingFrom: number,
): VoidEnclosure {
  const points: Vec2[] = [centre];
  if (params.samplePoints === 5) {
    const r = dtAtCentre / 2;
    points.push({ x: centre.x, y: centre.y + r }, { x: centre.x + r, y: centre.y }, { x: centre.x, y: centre.y - r }, { x: centre.x - r, y: centre.y });
  }

  // §3.6: horizon = max(horizonMin, horizonFactor * W), and W (§3.4) = 2 * DT(centre).
  const horizon = Math.max(params.horizonMin, params.horizonFactor * 2 * dtAtCentre);
  const samples = points.map((p) => sightlineAt(raster, solid, p, horizon, params.rays, windBearingFrom));

  const mean = (f: (s: SightlineSample) => number) => samples.reduce((a, s) => a + f(s), 0) / samples.length;

  return {
    hitFraction: mean((s) => s.hitFraction),
    largestGapDeg: Math.max(...samples.map((s) => s.largestGapDeg)),
    meanHitDistance: mean((s) => s.meanHitDistance),
    windwardBlocked: mean((s) => s.windwardBlocked),
    lowSunBlocked: mean((s) => s.lowSunBlocked),
    samplePoints: points,
  };
}
