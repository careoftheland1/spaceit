// Gate 6 (§7 step 6): development level. Run with `npx tsx cli/gate6.ts`.
import { generateDevelopment, classifyVoidLevel } from '../core/development.js';
import { DEFAULT_PARAMS } from '../core/params.js';
import type { Params } from '../core/params.js';
import { overlaps, separation } from '../core/geom.js';
import { resolveState, builtObbsOf, builtHeightsOf } from '../core/resolve.js';
import { evaluateVoids } from '../core/voids.js';
import { angleSpreadDeg } from '../core/summary.js';

function main(): void {
  const params: Params = { ...DEFAULT_PARAMS, development: { parcelCount: 6, laneWidth: 16, packingFactor: 3, entryBearing: 180 } };
  const dev = params.development!;
  const { development, parcels } = generateDevelopment(params);
  const order = development.parcels;
  console.log(`parcels: ${order.length}`);

  const checks: Record<string, boolean> = {};

  checks['6 parcels'] = order.length === 6;

  checks['envelopes at angle 0'] = order.every((id) => parcels[id]!.envelope.angle === 0);

  let anyOverlap = false;
  for (let i = 0; i < order.length; i++) {
    for (let j = i + 1; j < order.length; j++) {
      if (overlaps(parcels[order[i]!]!.envelope, parcels[order[j]!]!.envelope)) anyOverlap = true;
    }
  }
  checks['no envelope overlaps'] = !anyOverlap;

  let lanesInRange = true;
  for (const id of order) {
    const p = parcels[id]!;
    if (!p.parentId) continue;
    const sep = separation(p.envelope, parcels[p.parentId]!.envelope);
    if (sep < dev.laneWidth - 1e-6 || sep > 1.5 * dev.laneWidth + 1e-6) lanesInRange = false;
  }
  checks['lanes within [laneWidth, 1.5*laneWidth]'] = lanesInRange;

  const bearings = order.map((id) => parcels[id]!.entryBearing);
  const allMultOf90 = bearings.every((b) => Math.abs(b % 90) < 1e-6);
  checks['entry bearings continuous (not all multiples of 90deg)'] = !allMultOf90;
  console.log(`  bearings: ${bearings.map((b) => b.toFixed(1)).join(', ')}`);

  const interiorCount = order.filter((id) => parcels[id]!.interior).length;
  checks['>= 1 parcel interior'] = interiorCount >= 1;
  console.log(`  interior parcels: ${interiorCount} of ${order.length}`);

  let volumesClear = true;
  for (const id of order) {
    const p = parcels[id]!;
    for (const sid of p.order) {
      const s = p.slots[sid]!;
      // Generation-time validity (accrete.ts's ctx.envelope/neighbours checks, §2.3.3) already
      // enforces this; re-verified here directly from each slot's own geometry.
      const hw = s.obb.w / 2;
      const hd = s.obb.d / 2;
      const rad = (s.obb.angle * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      for (const [lx, ly] of [
        [hw, hd],
        [hw, -hd],
        [-hw, hd],
        [-hw, -hd],
      ] as [number, number][]) {
        const x = s.obb.c.x + lx * cos - ly * sin;
        const y = s.obb.c.y + lx * sin + ly * cos;
        const env = p.envelope;
        if (x < env.c.x - env.w / 2 - 1e-6 || x > env.c.x + env.w / 2 + 1e-6 || y < env.c.y - env.d / 2 - 1e-6 || y > env.c.y + env.d / 2 + 1e-6) volumesClear = false;
      }
    }
  }
  checks["each parcel's volumes inside its envelope"] = volumesClear;

  const allObbs = order.flatMap((id) => {
    const p = parcels[id]!;
    for (const sid of p.order) resolveState(p.slots[sid]!, []);
    return builtObbsOf(p.slots, p.order);
  });
  const allHeights = order.flatMap((id) => {
    const p = parcels[id]!;
    return builtHeightsOf(p.slots, p.order);
  });
  const voids = evaluateVoids(allObbs, allHeights, params, false);
  const levels = voids.map((v) => classifyVoidLevel(v.centre, v.bbox, parcels));
  const parcelVoids = levels.filter((l) => l.level === 'parcel').length;
  const commonsVoids = levels.filter((l) => l.level === 'development').length;
  console.log(`  voids: ${parcelVoids} parcel-level, ${commonsVoids} commons`);
  checks['commons voids distinguished from parcel courts'] = parcelVoids > 0 && commonsVoids > 0;

  console.log('\ncriteria:');
  let pass = true;
  for (const [name, ok] of Object.entries(checks)) {
    console.log(`  ${ok ? 'PASS' : 'FAIL'}: ${name}`);
    pass &&= ok;
  }

  // Grid-read check (reported, not gated, §7/§8 item 9).
  const allVolumeAngles = order.flatMap((id) => parcels[id]!.order.map((sid) => parcels[id]!.slots[sid]!.obb.angle));
  const wholeSpread = angleSpreadDeg(allVolumeAngles);
  const perParcelSpreads = order.map((id) => angleSpreadDeg(parcels[id]!.order.map((sid) => parcels[id]!.slots[sid]!.obb.angle)));
  const meanPerParcelSpread = perParcelSpreads.reduce((a, b) => a + b, 0) / perParcelSpreads.length;
  const seedBarAngles = order.map((id) => parcels[id]!.slots['V0']!.obb.angle % 90);
  const allSeedsEW = seedBarAngles.every((a) => Math.min(a, 90 - a) <= 5);
  console.log(`\ngrid-read check (reported): whole-development spread=${wholeSpread.toFixed(1)}deg, mean per-parcel spread=${meanPerParcelSpread.toFixed(1)}deg`);
  console.log(`  seed bar angles mod 90: ${seedBarAngles.map((a) => a.toFixed(1)).join(', ')} -- all within 5deg of E-W: ${allSeedsEW}`);

  console.log(`\nGate 6: ${pass ? 'PASS' : 'FAIL'}`);
  if (!pass) process.exitCode = 1;
}

main();
