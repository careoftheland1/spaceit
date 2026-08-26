// Gate 4 (§7 step 4): omitting bounding volumes re-extracts, never regenerates; tierRule='program'
// takes tier off the gradient entirely. Mirrors cli/gate4.ts as automated assertions.
import { describe, expect, it } from 'vitest';
import { generateParcel, type Annotation } from '../core/accrete.js';
import { DEFAULT_PARAMS } from '../core/params.js';
import type { Params } from '../core/params.js';
import { resolveState, builtObbsOf, builtHeightsOf } from '../core/resolve.js';
import { evaluateVoids } from '../core/voids.js';

describe('Gate 4', () => {
  it(
    'omitting the two volumes nearest a court drops its enclosure without regenerating the field',
    () => {
      const { slots, order } = generateParcel(DEFAULT_PARAMS);
      for (const id of order) resolveState(slots[id]!, []);
      const before = builtObbsOf(slots, order);
      const beforeHeights = builtHeightsOf(slots, order);
      const beforeVoids = evaluateVoids(before, beforeHeights, DEFAULT_PARAMS, false);
      const target = beforeVoids.find((v) => v.kind === 'court' && v.enclosure.hitFraction >= 0.6 && v.enclosure.largestGapDeg <= 60 && v.boundary.porosity > 0.05);
      expect(target).toBeDefined();

      const nearest = order
        .map((id) => ({ id, d: Math.hypot(slots[id]!.obb.c.x - target!.centre.x, slots[id]!.obb.c.y - target!.centre.y) }))
        .sort((a, b) => a.d - b.d)
        .slice(0, 2)
        .map((x) => x.id);

      const snapshot = new Map(order.map((id) => [id, { ...slots[id]!.obb }]));
      const annotations: Annotation[] = nearest.map((id) => ({ bind: { slotId: id }, state: 'omitted', reason: { kind: 'preference' }, pinned: true }));
      for (const id of order) resolveState(slots[id]!, annotations, slots);

      // No regeneration: every other volume's geometry is byte-identical to before the omission.
      for (const id of order) {
        if (nearest.includes(id)) continue;
        const snap = snapshot.get(id)!;
        const now = slots[id]!.obb;
        expect(now.c.x).toBe(snap.c.x);
        expect(now.c.y).toBe(snap.c.y);
        expect(now.angle).toBe(snap.angle);
      }
      for (const id of nearest) expect(slots[id]!.state).toBe('omitted');

      const after = builtObbsOf(slots, order);
      const afterHeights = builtHeightsOf(slots, order);
      expect(after.length).toBe(before.length - 2);
      const afterVoids = evaluateVoids(after, afterHeights, DEFAULT_PARAMS, false);
      const survivor = afterVoids
        .filter((v) => v.kind === 'court')
        .map((v) => ({ v, d: Math.hypot(v.centre.x - target!.centre.x, v.centre.y - target!.centre.y) }))
        .sort((a, b) => a.d - b.d)[0];
      const hitAfter = survivor && survivor.d < target!.W * 2 ? survivor.v.enclosure.hitFraction : 0;

      expect(hitAfter).toBeLessThan(target!.enclosure.hitFraction);
    },
    60_000,
  );

  it(
    "tierRule='program': overridden slots take their annotated tier, everything else is habitable",
    () => {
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

      for (const id of order) {
        const expected = (overrideIds as readonly string[]).includes(id) ? overrides[id]! : 'habitable';
        expect(slots[id]!.tier).toBe(expected);
      }

      // Rotation is still solved normally — tier assignment doesn't collapse angle variety.
      const angles = order.map((id) => slots[id]!.obb.angle);
      const mod90 = angles.map((a) => ((a % 90) + 90) % 90);
      const mean = mod90.reduce((a, b) => a + b, 0) / mod90.length;
      const stdDev = Math.sqrt(mod90.reduce((a, b) => a + (b - mean) ** 2, 0) / mod90.length);
      expect(stdDev).toBeGreaterThan(0);
    },
    60_000,
  );
});
