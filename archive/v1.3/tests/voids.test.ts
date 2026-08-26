// Gate 0b: T0.5, T0.6 (§0.4). Plus general extraction sanity (§3.3–3.5).
import { describe, expect, it } from 'vitest';
import { generateEvaluated } from '../core/evaluate.js';
import { DEFAULT_PARAMS, type Params } from '../core/params.js';

describe('T0.5 Growth', () => {
  it('depth 1 at defaults: exactly 8 volumes; one void; W >= 2.4 m; >= 4 openings of positive width', () => {
    const params: Params = { ...DEFAULT_PARAMS, depth: 1 };
    const { lattice, voids } = generateEvaluated(params, false);

    expect(lattice.summary.unitCount).toBe(8);
    expect(voids).toHaveLength(1);

    const v = voids[0]!;
    expect(v.W).toBeGreaterThanOrEqual(2.4);
    const positiveOpenings = v.openings.filter((o) => o.length > 0);
    expect(positiveOpenings.length).toBeGreaterThanOrEqual(4);
  });
});

describe('T0.6 Gap does work', () => {
  it('depth 1, k=3, g=0: root void porosity 0, flagged gap_inactive', () => {
    const params: Params = { ...DEFAULT_PARAMS, depth: 1, gapFraction: [0, 0, 0] };
    const { voids } = generateEvaluated(params, false);
    expect(voids).toHaveLength(1);
    expect(voids[0]!.boundary.porosity).toBeCloseTo(0, 9);
    expect(voids[0]!.flags).toContain('gap_inactive');
  });

  it('defaults: porosity > 0', () => {
    const params: Params = { ...DEFAULT_PARAMS, depth: 1 };
    const { voids } = generateEvaluated(params, false);
    expect(voids[0]!.boundary.porosity).toBeGreaterThan(0);
    expect(voids[0]!.flags).not.toContain('gap_inactive');
  });
});

describe('Extraction sanity', () => {
  it('one Void per built frame (depth 2 defaults: 8 clusters + 1 compound = 9 voids)', () => {
    const { voids } = generateEvaluated({ ...DEFAULT_PARAMS, depth: 2 }, false);
    expect(voids).toHaveLength(9);
    expect(voids.filter((v) => v.scale === 1)).toHaveLength(8);
    expect(voids.filter((v) => v.scale === 2)).toHaveLength(1);
  });

  it('polygon area matches the raster area within cell-rounding tolerance', () => {
    const { lattice, voids } = generateEvaluated({ ...DEFAULT_PARAMS, depth: 1 }, false);
    const v = voids[0]!;
    // Shoelace area of the traced polygon should be close to the raster-cell area.
    let shoelace = 0;
    for (let i = 0; i < v.polygon.length; i++) {
      const a = v.polygon[i]!;
      const b = v.polygon[(i + 1) % v.polygon.length]!;
      shoelace += a.x * b.y - b.x * a.y;
    }
    shoelace = Math.abs(shoelace / 2);
    expect(shoelace).toBeCloseTo(v.area, 1);
    expect(v.area).toBeGreaterThan(0);
    void lattice;
  });

  it('depth 0: no frames, no voids', () => {
    const { voids } = generateEvaluated({ ...DEFAULT_PARAMS, depth: 0 }, false);
    expect(voids).toHaveLength(0);
  });

  it('court_collapsed geometry (k=2, g=0) produces a collapsed void, type none', () => {
    const params: Params = { ...DEFAULT_PARAMS, depth: 1, ringCount: [2, 2, 2], gapFraction: [0, 0, 0] };
    const { voids } = generateEvaluated(params, false);
    expect(voids).toHaveLength(1);
    expect(voids[0]!.type).toBe('none');
    expect(voids[0]!.flags).toContain('collapsed');
  });
});
