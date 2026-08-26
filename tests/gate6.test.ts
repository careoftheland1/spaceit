// Gate 6 (§7 step 6): development level. Mirrors cli/gate6.ts as automated assertions.
//
// The "interior parcel" criterion required a closure term in development.ts's envelope-level
// objective (not in the spec text): after 2-3 envelopes are placed, every candidate's enclosure
// term saturates to exactly 0 (the found pockets are already at/above enclosureTarget from every
// reachable candidate's horizon), leaving `chain` as the sole discriminator — the same class of
// "small term becomes the sole decider once the main signal goes flat" failure T0.4 caught at the
// volume level, but here it locks the field into a strict linear chain that can never loop back to
// surround one of its own members. Closure activates only once enclosure has saturated for every
// candidate at a placement (the mirror-image trigger of §2.3.1's courtSeedModules bootstrap, which
// activates before any pocket exists) and rewards proximity to the nearest already-placed envelope
// that isn't the candidate's parent or grandparent — see development.ts for the full reasoning.
// It's computed locally in development.ts's own loop, not folded into objective.ts's shared
// Score/weights, so it cannot affect the volume-level generation Gates 0-5 already validate
// (confirmed: cli/gate1.ts's output is byte-identical before and after this change).
import { describe, expect, it } from 'vitest';
import { classifyVoidLevel, generateDevelopment } from '../core/development.js';
import { DEFAULT_PARAMS } from '../core/params.js';
import type { Params } from '../core/params.js';
import { overlaps, separation } from '../core/geom.js';
import { resolveState, builtObbsOf, builtHeightsOf } from '../core/resolve.js';
import { evaluateVoids } from '../core/voids.js';

const params: Params = { ...DEFAULT_PARAMS, development: { parcelCount: 6, laneWidth: 16, packingFactor: 3, entryBearing: 180 } };

describe('Gate 6', () => {
  it(
    'defaults produce 6 non-overlapping, axis-aligned envelopes with lanes in range and continuous entry bearings',
    () => {
      const { development, parcels } = generateDevelopment(params);
      const order = development.parcels;
      const dev = params.development!;

      expect(order.length).toBe(6);
      for (const id of order) expect(parcels[id]!.envelope.angle).toBe(0);

      for (let i = 0; i < order.length; i++) {
        for (let j = i + 1; j < order.length; j++) {
          expect(overlaps(parcels[order[i]!]!.envelope, parcels[order[j]!]!.envelope)).toBe(false);
        }
      }

      for (const id of order) {
        const p = parcels[id]!;
        if (!p.parentId) continue;
        const sep = separation(p.envelope, parcels[p.parentId]!.envelope);
        expect(sep).toBeGreaterThanOrEqual(dev.laneWidth - 1e-6);
        expect(sep).toBeLessThanOrEqual(1.5 * dev.laneWidth + 1e-6);
      }

      const bearings = order.map((id) => parcels[id]!.entryBearing);
      expect(bearings.every((b) => Math.abs(b % 90) < 1e-6)).toBe(false);
    },
    120_000,
  );

  it(
    "each parcel's volumes stay inside its own envelope",
    () => {
      const { development, parcels } = generateDevelopment(params);
      for (const id of development.parcels) {
        const p = parcels[id]!;
        for (const sid of p.order) {
          const s = p.slots[sid]!;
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
            expect(x).toBeGreaterThanOrEqual(p.envelope.c.x - p.envelope.w / 2 - 1e-6);
            expect(x).toBeLessThanOrEqual(p.envelope.c.x + p.envelope.w / 2 + 1e-6);
            expect(y).toBeGreaterThanOrEqual(p.envelope.c.y - p.envelope.d / 2 - 1e-6);
            expect(y).toBeLessThanOrEqual(p.envelope.c.y + p.envelope.d / 2 + 1e-6);
          }
        }
      }
    },
    120_000,
  );

  it(
    'commons voids are distinguished from parcel courts',
    () => {
      const { development, parcels } = generateDevelopment(params);
      const allObbs = development.parcels.flatMap((id) => {
        const p = parcels[id]!;
        for (const sid of p.order) resolveState(p.slots[sid]!, []);
        return builtObbsOf(p.slots, p.order);
      });
      const allHeights = development.parcels.flatMap((id) => {
        const p = parcels[id]!;
        return builtHeightsOf(p.slots, p.order);
      });
      const voids = evaluateVoids(allObbs, allHeights, params, false);
      const levels = voids.map((v) => classifyVoidLevel(v.centre, v.bbox, parcels));
      expect(levels.some((l) => l.level === 'parcel')).toBe(true);
      expect(levels.some((l) => l.level === 'development')).toBe(true);
    },
    120_000,
  );

  it(
    'at defaults, >= 1 parcel is interior (surrounded on all 4 sides within 2*laneWidth)',
    () => {
      const { development, parcels } = generateDevelopment(params);
      const interiorCount = development.parcels.filter((id) => parcels[id]!.interior).length;
      expect(interiorCount).toBeGreaterThanOrEqual(1);
    },
    120_000,
  );
});
