// Gate 1 (§3.9, §7 step 2): cornering pass/fail plus the angle-0 negative control. Mirrors
// cli/gate1.ts as an automated assertion.
import { describe, expect, it } from 'vitest';
import { generateParcel } from '../core/accrete.js';
import { DEFAULT_PARAMS } from '../core/params.js';
import type { OBB } from '../core/params.js';
import { resolveState, builtObbsOf, builtHeightsOf } from '../core/resolve.js';
import { evaluateVoids, type Void } from '../core/voids.js';

function meanCourtHit(voids: Void[]): number {
  const hits = voids.filter((v) => v.kind === 'court').map((v) => v.enclosure.hitFraction);
  return hits.length > 0 ? hits.reduce((a, b) => a + b, 0) / hits.length : 0;
}

describe('Gate 1', () => {
  it(
    'cornering: at defaults, >=1 court has hit >= 0.6, largestGap <= 60deg, porosity > 0.05',
    () => {
      const { slots, order } = generateParcel(DEFAULT_PARAMS);
      for (const id of order) resolveState(slots[id]!, []);
      const obbs: OBB[] = builtObbsOf(slots, order);
      const heights = builtHeightsOf(slots, order);
      const voids = evaluateVoids(obbs, heights, DEFAULT_PARAMS, false); // cornering only — shade isn't needed
      const courts = voids.filter((v) => v.kind === 'court');

      const passingCourt = courts.find((v) => v.enclosure.hitFraction >= 0.6 && v.enclosure.largestGapDeg <= 60 && v.boundary.porosity > 0.05);
      expect(passingCourt).toBeDefined();
    },
    60_000,
  );

  it(
    'negative control: forcing every angle to 0 lowers mean court hit',
    () => {
      const { slots, order } = generateParcel(DEFAULT_PARAMS);
      for (const id of order) resolveState(slots[id]!, []);
      const obbs: OBB[] = builtObbsOf(slots, order);
      const heights = builtHeightsOf(slots, order);
      const voids = evaluateVoids(obbs, heights, DEFAULT_PARAMS, false);
      const flatObbs: OBB[] = obbs.map((o) => ({ ...o, angle: 0 }));
      const flatVoids = evaluateVoids(flatObbs, heights, DEFAULT_PARAMS, false);

      expect(meanCourtHit(flatVoids)).toBeLessThan(meanCourtHit(voids));
    },
    60_000,
  );
});
