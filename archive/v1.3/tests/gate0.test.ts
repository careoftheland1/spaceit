// Gate 0a: T0.1–T0.4 (§0.4). T0.7 (visual sign-off) is produced by cli/acceptance.ts and is a
// human gate, not asserted here.
import { describe, expect, it } from 'vitest';
import { generate } from '../core/lattice.js';
import { DEFAULT_PARAMS, deriveGrowth, type Params } from '../core/params.js';

function withDepth(depth: Params['depth'], overrides: Partial<Params> = {}): Params {
  return { ...DEFAULT_PARAMS, depth, settlementMode: depth === 3, ...overrides };
}

describe('T0.1 Identity', () => {
  it('generate({depth: 0}) yields one slot, scale 0, full, one volume of edge unitEdge, no built ring', () => {
    const lat = generate(withDepth(0));
    expect(Object.keys(lat.slots)).toEqual(['R']);
    const root = lat.slots['R']!;
    expect(root.scale).toBe(0);
    expect(root.state).toBe('full');
    expect(lat.volumes).toHaveLength(1);
    expect(lat.volumes[0]!.footprint.edge).toBeCloseTo(DEFAULT_PARAMS.unitEdge, 9);
    expect(lat.volumes[0]!.footprint.cx).toBeCloseTo(0, 9);
    expect(lat.volumes[0]!.footprint.cy).toBeCloseTo(0, 9);
  });
});

describe('T0.2 Grain invariance', () => {
  it.each([0, 1, 2, 3] as const)(
    'depth %i: every built mass has edge exactly unitEdge with gradientCoupling.strength = 0',
    (depth) => {
      const lat = generate(withDepth(depth));
      expect(lat.params.gradientCoupling.strength).toBe(0);
      for (const v of lat.volumes) {
        expect(v.footprint.edge).toBeCloseTo(DEFAULT_PARAMS.unitEdge, 9);
      }
      expect(lat.volumes.length).toBeGreaterThan(0);
    },
  );
});

describe('T0.3 Envelope', () => {
  it.each([0, 1, 2, 3] as const)(
    'depth %i: bounding box of nominal unit footprints is exactly unitEdge * Π growth[s], outer faces flush',
    (depth) => {
      const params = withDepth(depth);
      const lat = generate(params);
      const growth = deriveGrowth(params);
      const expectedEdge = params.unitEdge * growth.slice(0, depth).reduce((a, b) => a * b, 1);

      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const v of lat.volumes) {
        minX = Math.min(minX, v.footprint.cx - v.footprint.edge / 2);
        maxX = Math.max(maxX, v.footprint.cx + v.footprint.edge / 2);
        minY = Math.min(minY, v.footprint.cy - v.footprint.edge / 2);
        maxY = Math.max(maxY, v.footprint.cy + v.footprint.edge / 2);
      }

      expect(maxX - minX).toBeCloseTo(expectedEdge, 6);
      expect(maxY - minY).toBeCloseTo(expectedEdge, 6);
      expect(minX).toBeCloseTo(-expectedEdge / 2, 6);
      expect(maxX).toBeCloseTo(expectedEdge / 2, 6);
      expect(minY).toBeCloseTo(-expectedEdge / 2, 6);
      expect(maxY).toBeCloseTo(expectedEdge / 2, 6);
      expect(lat.summary.envelopeEdge).toBeCloseTo(expectedEdge, 9);
    },
  );
});

describe('T0.4 Degenerate identity', () => {
  it('depth 1, k=3, g=0: eight units tile the ring band with no overlap/gap, G=3, court edge = unitEdge', () => {
    const params = withDepth(1, { ringCount: [3, 3, 3], gapFraction: [0, 0, 0] });
    const lat = generate(params);
    const u = params.unitEdge;

    expect(lat.volumes).toHaveLength(8);
    expect(lat.rings[0]!.growth).toBeCloseTo(3, 9);
    expect(lat.summary.envelopeEdge).toBeCloseTo(3 * u, 9);

    // No overlap, no gap: sort by cx then cy and verify adjacent tiles share edges exactly.
    const xs = [...new Set(lat.volumes.map((v) => Math.round(v.footprint.cx * 1e9) / 1e9))].sort(
      (a, b) => a - b,
    );
    expect(xs).toHaveLength(3);
    expect(xs[1]! - xs[0]!).toBeCloseTo(u, 9);
    expect(xs[2]! - xs[1]!).toBeCloseTo(u, 9);

    // The hole in the wall (interior court) is exactly one unit square: the ring band occupies
    // the outer u-wide frame of the 3u x 3u envelope, leaving a u x u gap in the middle, and no
    // unit sits at the centre.
    const centreOccupied = lat.volumes.some(
      (v) => Math.abs(v.footprint.cx) < 1e-6 && Math.abs(v.footprint.cy) < 1e-6,
    );
    expect(centreOccupied).toBe(false);
    expect(lat.rings[0]!.courtNominal).toBeCloseTo(u, 9);
  });
});
