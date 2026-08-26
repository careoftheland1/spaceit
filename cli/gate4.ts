// Gate 4 (§7 step 4): omitting two bounding volumes re-extracts (not regenerates) and drops the
// enclosure they bounded; tierRule='program' with overrides takes tier entirely off the gradient.
// Run with `npx tsx cli/gate4.ts`.
import { generateParcel, type Annotation } from '../core/accrete.js';
import { DEFAULT_PARAMS } from '../core/params.js';
import type { Params } from '../core/params.js';
import { resolveState, builtObbsOf, builtHeightsOf } from '../core/resolve.js';
import { evaluateVoids } from '../core/voids.js';

function omissionCheck(): boolean {
  const { slots, order } = generateParcel(DEFAULT_PARAMS);
  for (const id of order) resolveState(slots[id]!, []);
  const before = builtObbsOf(slots, order);
  const beforeHeights = builtHeightsOf(slots, order);
  const beforeVoids = evaluateVoids(before, beforeHeights, DEFAULT_PARAMS, false);
  const target = beforeVoids.find((v) => v.kind === 'court' && v.enclosure.hitFraction >= 0.6 && v.enclosure.largestGapDeg <= 60 && v.boundary.porosity > 0.05)!;

  // The two built volumes nearest the target court's centre are the ones most plausibly bounding it.
  const nearest = order
    .map((id) => ({ id, d: Math.hypot(slots[id]!.obb.c.x - target.centre.x, slots[id]!.obb.c.y - target.centre.y) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, 2)
    .map((x) => x.id);

  const snapshot = new Map(order.map((id) => [id, { ...slots[id]!.obb }]));
  const annotations: Annotation[] = nearest.map((id) => ({ bind: { slotId: id }, state: 'omitted', reason: { kind: 'preference' }, pinned: true }));
  for (const id of order) resolveState(slots[id]!, annotations, slots);

  let regenerated = false;
  for (const id of order) {
    if (nearest.includes(id)) continue;
    const before = snapshot.get(id)!;
    const now = slots[id]!.obb;
    if (before.c.x !== now.c.x || before.c.y !== now.c.y || before.angle !== now.angle) regenerated = true;
  }

  const after = builtObbsOf(slots, order);
  const afterHeights = builtHeightsOf(slots, order);
  const afterVoids = evaluateVoids(after, afterHeights, DEFAULT_PARAMS, false);
  let nearestAfter: { id: string; d: number; hit: number } | null = null;
  for (const v of afterVoids.filter((v) => v.kind === 'court')) {
    const d = Math.hypot(v.centre.x - target.centre.x, v.centre.y - target.centre.y);
    if (!nearestAfter || d < nearestAfter.d) nearestAfter = { id: v.id, d, hit: v.enclosure.hitFraction };
  }
  // A surviving court must be reasonably close to the original centre to count as "the same court,
  // now weaker" rather than an unrelated one; otherwise the court is gone entirely, i.e. hit -> 0.
  const hitAfter = nearestAfter && nearestAfter.d < target.W * 2 ? nearestAfter.hit : 0;

  console.log(`omitted ${nearest.join(', ')} (nearest to court ${target.id})`);
  console.log(`  hit before=${target.enclosure.hitFraction.toFixed(3)}, after=${hitAfter.toFixed(3)}`);
  console.log(`  no regeneration (other volumes' geometry unchanged): ${!regenerated}`);
  return !regenerated && hitAfter < target.enclosure.hitFraction;
}

function tierProgramCheck(): boolean {
  const overrideIds = ['V3', 'V6', 'V9'] as const;
  const overrides: Record<string, 'primary' | 'habitable' | 'service'> = { V3: 'primary', V6: 'service', V9: 'habitable' };
  const annotations: Annotation[] = overrideIds.map((id) => ({
    bind: { slotId: id },
    state: 'full',
    tierOverride: overrides[id],
    reason: { kind: 'preference' },
    pinned: true,
  }));
  const params: Params = { ...DEFAULT_PARAMS, tierRule: 'program' };
  const { slots, order } = generateParcel(params, annotations);

  let ok = true;
  for (const id of order) {
    const expected = overrideIds.includes(id as (typeof overrideIds)[number]) ? overrides[id] : 'habitable';
    if (slots[id]!.tier !== expected) {
      console.log(`  FAIL: ${id} tier=${slots[id]!.tier}, expected ${expected}`);
      ok = false;
    }
  }

  const angles = order.map((id) => slots[id]!.obb.angle);
  const mod90 = angles.map((a) => ((a % 90) + 90) % 90);
  const mean = mod90.reduce((a, b) => a + b, 0) / mod90.length;
  const stdDev = Math.sqrt(mod90.reduce((a, b) => a + (b - mean) ** 2, 0) / mod90.length);
  console.log(`  tier assignment correct: ${ok}`);
  console.log(`  angle spread (std dev mod 90) = ${stdDev.toFixed(2)} deg — rotation still solved normally under tierRule='program'`);
  return ok && stdDev > 0;
}

function main(): void {
  console.log('--- omission re-extraction ---');
  const a = omissionCheck();
  console.log(`omission check: ${a ? 'PASS' : 'FAIL'}`);

  console.log("\n--- tierRule='program' ---");
  const b = tierProgramCheck();
  console.log(`tier-program check: ${b ? 'PASS' : 'FAIL'}`);

  const pass = a && b;
  console.log(`\nGate 4: ${pass ? 'PASS' : 'FAIL'}`);
  if (!pass) process.exitCode = 1;
}

main();
