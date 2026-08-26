// Gate 1 (§3.9, §7 step 2): cornering pass/fail plus the angle-0 negative control. Run with
// `npx tsx cli/gate1.ts`.
import { generateParcel } from '../core/accrete.js';
import { DEFAULT_PARAMS } from '../core/params.js';
import { resolveState, builtObbsOf, builtHeightsOf } from '../core/resolve.js';
import { evaluateVoids, type Void } from '../core/voids.js';
import type { OBB } from '../core/params.js';

function meanCourtHit(voids: Void[]): number {
  const hits = voids.filter((v) => v.kind === 'court').map((v) => v.enclosure.hitFraction);
  return hits.length > 0 ? hits.reduce((a, b) => a + b, 0) / hits.length : 0;
}

function main(): void {
  const { slots, order } = generateParcel(DEFAULT_PARAMS);
  for (const id of order) resolveState(slots[id]!, []);
  const obbs: OBB[] = builtObbsOf(slots, order);
  const heights = builtHeightsOf(slots, order);

  const voids = evaluateVoids(obbs, heights, DEFAULT_PARAMS, false); // cornering only — shade isn't needed
  const courts = voids.filter((v) => v.kind === 'court');

  console.log(`field: ${order.length} volumes, ${courts.length} courts, ${voids.length - courts.length} throats`);
  for (const v of courts) {
    console.log(
      `  ${v.id}: W=${v.W.toFixed(1)}ft hit=${v.enclosure.hitFraction.toFixed(3)} gap=${v.enclosure.largestGapDeg.toFixed(1)}deg porosity=${v.boundary.porosity.toFixed(3)} type=${v.type} flags=${v.flags.join(',') || '-'}`,
    );
  }

  // §3.9 Cornering: >= 1 court with hit >= 0.6, largestGap <= 60deg, porosity > 0.05.
  const passingCourt = courts.find((v) => v.enclosure.hitFraction >= 0.6 && v.enclosure.largestGapDeg <= 60 && v.boundary.porosity > 0.05);
  console.log(`\ncornering: ${passingCourt ? `PASS (${passingCourt.id})` : 'FAIL'}`);

  // Negative control: same field, every angle forced to 0. Mean court hit must be lower.
  const flatObbs: OBB[] = obbs.map((o) => ({ ...o, angle: 0 }));
  const flatVoids = evaluateVoids(flatObbs, heights, DEFAULT_PARAMS, false);
  const liveMeanHit = meanCourtHit(voids);
  const flatMeanHit = meanCourtHit(flatVoids);
  console.log(`negative control: live mean hit=${liveMeanHit.toFixed(3)}, flat(angle=0) mean hit=${flatMeanHit.toFixed(3)}`);
  const controlLoses = flatMeanHit < liveMeanHit;
  console.log(`negative control: ${controlLoses ? 'PASS (flat loses, rotation is producing enclosure)' : 'FAIL (flat did not lose — R3/R4 not holding)'}`);

  const pass = Boolean(passingCourt) && controlLoses;
  console.log(`\nGate 1: ${pass ? 'PASS' : 'FAIL'}`);
  if (!pass) process.exitCode = 1;
}

main();
