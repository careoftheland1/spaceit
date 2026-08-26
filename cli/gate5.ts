// Gate 5 (§7 step 5): site-mode auto-substitution. Run with `npx tsx cli/gate5.ts`.
import { corners } from '../core/geom.js';
import { generateParcel, type Slot } from '../core/accrete.js';
import { DEFAULT_PARAMS } from '../core/params.js';
import { defaultFootprintOf } from '../core/palette.js';
import { resolveState } from '../core/resolve.js';
import type { Obstacle, Site } from '../core/params.js';

// A small obstacle over the volume's far corner (away from its attachment) conflicts with the
// full-size footprint without necessarily conflicting with a smaller substitute.
function obstacleOverFarCorner(slot: Slot): Obstacle {
  const far = corners(slot.obb)[2]!;
  return { id: `obs-${slot.id}`, label: 'test obstacle', kind: 'soft', clearance: 1, geometry: { circle: { c: far, r: 1 } } };
}

function main(): void {
  let pass = true;

  // 1: habitable bar -> substituted to the service bar, same face, same angle.
  {
    const { slots, order } = generateParcel(DEFAULT_PARAMS);
    const id = order.find((i) => slots[i]!.tier === 'habitable' && slots[i]!.shape === 'bar' && slots[i]!.parentId)!;
    const slot = slots[id]!;
    const obstacle = obstacleOverFarCorner(slot);
    const site: Site = { origin: { lat: 0, lon: 0 }, northBearingOfY: 0, obstacles: [obstacle], placement: { tx: 0, ty: 0 } };
    resolveState(slot, [], slots, site);
    const expected = defaultFootprintOf('service', slot.shape).id;
    const ok = slot.state === 'scaled' && slot.stateSource === 'auto' && slot.builtFootprint === expected && slot.built?.angle === slot.obb.angle;
    console.log(`1. habitable bar -> service substitute: ${ok ? 'PASS' : 'FAIL'} (state=${slot.state}, footprint=${slot.builtFootprint}, angle same=${slot.built?.angle === slot.obb.angle})`);
    pass &&= ok;
  }

  // 2: service square in conflict -> omitted, cannot_scale_service.
  {
    const { slots, order } = generateParcel(DEFAULT_PARAMS);
    const id = order.find((i) => slots[i]!.tier === 'service' && slots[i]!.shape === 'square' && slots[i]!.parentId)!;
    const slot = slots[id]!;
    const obstacle: Obstacle = { id: `obs-${id}`, label: 'test', kind: 'soft', clearance: 0, geometry: { circle: { c: slot.obb.c, r: 6 } } };
    const site: Site = { origin: { lat: 0, lon: 0 }, northBearingOfY: 0, obstacles: [obstacle], placement: { tx: 0, ty: 0 } };
    resolveState(slot, [], slots, site);
    const ok = slot.state === 'omitted' && slot.flags.includes('cannot_scale_service');
    console.log(`2. service square in conflict -> omitted: ${ok ? 'PASS' : 'FAIL'} (state=${slot.state}, flags=${slot.flags.join(',')})`);
    pass &&= ok;
  }

  // 3: pinned full over a conflict -> stays full, flagged conflict_overridden.
  {
    const { slots, order } = generateParcel(DEFAULT_PARAMS);
    const id = order.find((i) => slots[i]!.tier === 'habitable' && slots[i]!.shape === 'bar' && slots[i]!.parentId)!;
    const slot = slots[id]!;
    const obstacle = obstacleOverFarCorner(slot);
    const site: Site = { origin: { lat: 0, lon: 0 }, northBearingOfY: 0, obstacles: [obstacle], placement: { tx: 0, ty: 0 } };
    resolveState(slot, [{ bind: { slotId: id }, state: 'full', reason: { kind: 'preference' }, pinned: true }], slots, site);
    const ok = slot.state === 'full' && slot.built === slot.obb && slot.flags.includes('conflict_overridden');
    console.log(`3. pinned full over conflict -> conflict_overridden: ${ok ? 'PASS' : 'FAIL'} (state=${slot.state}, flags=${slot.flags.join(',')})`);
    pass &&= ok;
  }

  // 4: an existing (paper-mode) field, attached to a site after the fact, keeps identical geometry
  //    -- only state/built/flags change, per-slot, without regenerating.
  {
    const { slots, order } = generateParcel(DEFAULT_PARAMS);
    const snapshot = new Map(order.map((i) => [i, { ...slots[i]!.obb }]));
    const id = order.find((i) => slots[i]!.tier === 'habitable' && slots[i]!.shape === 'bar' && slots[i]!.parentId)!;
    const obstacle = obstacleOverFarCorner(slots[id]!);
    const site: Site = { origin: { lat: 0, lon: 0 }, northBearingOfY: 0, obstacles: [obstacle], placement: { tx: 0, ty: 0 } };
    for (const i of order) resolveState(slots[i]!, [], slots, site);

    let identical = true;
    for (const i of order) {
      const before = snapshot.get(i)!;
      const now = slots[i]!.obb;
      if (before.c.x !== now.c.x || before.c.y !== now.c.y || before.angle !== now.angle || before.w !== now.w || before.d !== now.d) identical = false;
    }
    const annotated = slots[id]!.stateSource === 'auto' && slots[id]!.state === 'scaled';
    const ok = identical && annotated;
    console.log(`4. paper field loaded into site mode -> identical geometry, now annotated: ${ok ? 'PASS' : 'FAIL'} (geometry identical=${identical}, ${id} auto-resolved=${annotated})`);
    pass &&= ok;
  }

  console.log(`\nGate 5: ${pass ? 'PASS' : 'FAIL'}`);
  if (!pass) process.exitCode = 1;
}

main();
