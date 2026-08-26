// Orchestration only — combines generate() (untouched: params.ts/lattice.ts) with raster.ts,
// voids.ts and summary.ts. Kept out of lattice.ts deliberately so the generator stays untouched.
import { generate, type Lattice } from './lattice.js';
import type { Params } from './params.js';
import { buildRaster } from './raster.js';
import { extractVoids, type VoidRecord } from './voids.js';
import { summarizeVoids, type VoidsSummary } from './summary.js';

export interface EvaluatedLattice {
  lattice: Lattice;
  voids: VoidRecord[];
  voidsSummary: VoidsSummary;
}

export function generateEvaluated(params: Params, computeShadeCurve = true): EvaluatedLattice {
  const lattice = generate(params);
  const raster = buildRaster(lattice.summary.envelopeEdge, lattice.volumes);
  const voids = extractVoids(lattice, raster, params, computeShadeCurve);
  const voidsSummary = summarizeVoids(voids);
  return { lattice, voids, voidsSummary };
}
