// Gate 5 (§7 step 5): site-mode auto-substitution. Mirrors cli/gate5.ts as automated assertions.
import { describe, expect, it } from 'vitest';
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

describe('Gate 5', () => {
  it(
    'a soft obstacle over a habitable bar substitutes the service bar, same face and angle',
    () => {
      const { slots, order } = generateParcel(DEFAULT_PARAMS);
      const id = order.find((i) => slots[i]!.tier === 'habitable' && slots[i]!.shape === 'bar' && slots[i]!.parentId)!;
      const slot = slots[id]!;
      const obstacle = obstacleOverFarCorner(slot);
      const site: Site = { origin: { lat: 0, lon: 0 }, northBearingOfY: 0, obstacles: [obstacle], placement: { tx: 0, ty: 0 } };
      const originalFace = slot.attach!.parentFace;
      resolveState(slot, [], slots, site);

      expect(slot.state).toBe('scaled');
      expect(slot.stateSource).toBe('auto');
      expect(slot.builtFootprint).toBe(defaultFootprintOf('service', slot.shape).id);
      expect(slot.built!.angle).toBe(slot.obb.angle);
      expect(slot.attach!.parentFace).toBe(originalFace); // same face, unchanged
    },
    30_000,
  );

  it(
    'a service volume in conflict cannot step down: omitted, cannot_scale_service',
    () => {
      const { slots, order } = generateParcel(DEFAULT_PARAMS);
      const id = order.find((i) => slots[i]!.tier === 'service' && slots[i]!.shape === 'square' && slots[i]!.parentId)!;
      const slot = slots[id]!;
      const obstacle: Obstacle = { id: `obs-${id}`, label: 'test', kind: 'soft', clearance: 0, geometry: { circle: { c: slot.obb.c, r: 6 } } };
      const site: Site = { origin: { lat: 0, lon: 0 }, northBearingOfY: 0, obstacles: [obstacle], placement: { tx: 0, ty: 0 } };
      resolveState(slot, [], slots, site);

      expect(slot.state).toBe('omitted');
      expect(slot.flags).toContain('cannot_scale_service');
    },
    30_000,
  );

  it(
    'a pinned full state over a conflict stays full, flagged conflict_overridden',
    () => {
      const { slots, order } = generateParcel(DEFAULT_PARAMS);
      const id = order.find((i) => slots[i]!.tier === 'habitable' && slots[i]!.shape === 'bar' && slots[i]!.parentId)!;
      const slot = slots[id]!;
      const obstacle = obstacleOverFarCorner(slot);
      const site: Site = { origin: { lat: 0, lon: 0 }, northBearingOfY: 0, obstacles: [obstacle], placement: { tx: 0, ty: 0 } };
      resolveState(slot, [{ bind: { slotId: id }, state: 'full', reason: { kind: 'preference' }, pinned: true }], slots, site);

      expect(slot.state).toBe('full');
      expect(slot.built).toBe(slot.obb);
      expect(slot.flags).toContain('conflict_overridden');
    },
    30_000,
  );

  it(
    'a paper-mode field attached to a site afterward keeps identical geometry, only annotated',
    () => {
      const { slots, order } = generateParcel(DEFAULT_PARAMS);
      const snapshot = new Map(order.map((i) => [i, { ...slots[i]!.obb }]));
      const id = order.find((i) => slots[i]!.tier === 'habitable' && slots[i]!.shape === 'bar' && slots[i]!.parentId)!;
      const obstacle = obstacleOverFarCorner(slots[id]!);
      const site: Site = { origin: { lat: 0, lon: 0 }, northBearingOfY: 0, obstacles: [obstacle], placement: { tx: 0, ty: 0 } };
      for (const i of order) resolveState(slots[i]!, [], slots, site);

      for (const i of order) {
        const before = snapshot.get(i)!;
        const now = slots[i]!.obb;
        expect(now.c.x).toBe(before.c.x);
        expect(now.c.y).toBe(before.c.y);
        expect(now.angle).toBe(before.angle);
        expect(now.w).toBe(before.w);
        expect(now.d).toBe(before.d);
      }
      expect(slots[id]!.stateSource).toBe('auto');
      expect(slots[id]!.state).toBe('scaled');
    },
    30_000,
  );
});
