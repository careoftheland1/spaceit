// Gate 1 (§3.8 closed form, §7 step 1): depth 2, defaults, no annotations.
// Tolerance is deliberately cell-sized: §3.8 itself says "to cell rounding."
import { describe, expect, it } from 'vitest';
import { generateEvaluated } from '../core/evaluate.js';
import { DEFAULT_PARAMS } from '../core/params.js';

describe('Gate 1 — closed form at depth 2 defaults', () => {
  const { voids, voidsSummary } = generateEvaluated({ ...DEFAULT_PARAMS, depth: 2 }, false);
  const cellTol = 0.15; // cell ~ 0.121 m at these defaults

  it('every cluster court: W = 5.88, HW = 0.510', () => {
    const clusterVoids = voids.filter((v) => v.scale === 1);
    expect(clusterVoids).toHaveLength(8);
    for (const v of clusterVoids) {
      expect(v.W).toBeGreaterThan(5.88 - cellTol);
      expect(v.W).toBeLessThanOrEqual(5.88 + 1e-9);
      expect(v.HW).toBeCloseTo(0.51, 1);
    }
  });

  it('compound court: W = 19.99, HW = 0.150', () => {
    const compound = voids.find((v) => v.scale === 2)!;
    expect(compound.W).toBeGreaterThan(19.99 - cellTol);
    expect(compound.W).toBeLessThanOrEqual(19.99 + 1e-9);
    expect(compound.HW).toBeCloseTo(0.15, 1);
  });

  it('ratio compound.W / cluster.W = G = 3.40, to cell rounding', () => {
    const compound = voids.find((v) => v.scale === 2)!;
    const cluster = voids.find((v) => v.scale === 1)!;
    expect(compound.W / cluster.W).toBeCloseTo(3.4, 0);
    expect(compound.W / cluster.W).toBeGreaterThan(3.2);
    expect(compound.W / cluster.W).toBeLessThan(3.6);
  });

  it('byScale[2] is undefined (one void), byScale[1] has 8 voids', () => {
    const s1 = voidsSummary.byScale.find((s) => s.scale === 1)!;
    const s2 = voidsSummary.byScale.find((s) => s.scale === 2)!;
    expect(s1.voidCount).toBe(8);
    expect(s2.voidCount).toBe(1);
    expect(s2.verdict).toBe('undefined');
  });
});
