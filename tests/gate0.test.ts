// T0.1–T0.3, T0.5, T0.6 (§0.4), re-verified now that the real rotation objective (§7 step 1) is
// wired in. These are structural properties that hold regardless of what the objective produces,
// so they're unaffected by the objective going live — T0.4 (the one that actually depends on it)
// lives in gate0b.test.ts. Test configs use smaller candidateCounts than the true default (10)
// where the count itself isn't what's being checked — full-field scoring is the expensive part.
import { describe, expect, it } from 'vitest';
import { footprintById, PALETTE } from '../core/palette.js';
import { generateParcel, type Annotation, type Slot } from '../core/accrete.js';
import { resolveState } from '../core/resolve.js';
import { overlaps, separation } from '../core/geom.js';
import { longAxisBearingOf } from '../core/objective.js';
import { DEFAULT_PARAMS, type Params } from '../core/params.js';

function checkFieldValidity(list: Slot[], gap: { min: number; max: number }): void {
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      expect(overlaps(list[i]!.obb, list[j]!.obb)).toBe(false);
    }
  }
  const byId = new Map(list.map((s) => [s.id, s]));
  for (const s of list) {
    if (!s.attach || !s.parentId) continue;
    const parent = byId.get(s.parentId);
    if (!parent) continue; // parent not in this subset
    const sep = separation(s.obb, parent.obb);
    expect(sep).toBeGreaterThanOrEqual(gap.min - 1e-6);
    expect(sep).toBeLessThanOrEqual(gap.max + 1e-6);
  }
  for (const s of list) {
    const fp = footprintById(s.footprint);
    expect(s.obb.w).toBeCloseTo(fp.w, 9);
    expect(s.obb.d).toBeCloseTo(fp.d, 9);
  }
}

describe('T0.1 Identity', () => {
  it('generate({candidateCount: 1}) yields one volume: seed at origin, full, no parent, angle solved against sun/wind', () => {
    const { slots, order } = generateParcel({ ...DEFAULT_PARAMS, candidateCount: 1 });
    expect(order).toEqual(['V0']);
    const seed = slots['V0']!;
    expect(seed.parentId).toBeNull();
    expect(seed.attach).toBeNull();
    expect(seed.state).toBe('full');
    expect(seed.obb.c.x).toBeCloseTo(0, 9);
    expect(seed.obb.c.y).toBeCloseTo(0, 9);
    expect(seed.flags).toContain('seed');
    // §2.3.1: seed angle solved with solar + wind only. At defaults the solar plateau is
    // satisfied (bar long axis within solarTolerance of E-W).
    const diff = Math.abs(longAxisBearingOf(seed.obb) - 90);
    expect(diff).toBeLessThanOrEqual(DEFAULT_PARAMS.rotation.solarTolerance + 1e-9);
  });
});

describe('T0.2 Field validity', () => {
  const configs: Partial<Params>[] = [
    { candidateCount: 6 },
    { candidateCount: 5, entryBearing: 90 },
    { candidateCount: 5, gap: { min: 6, max: 6 } },
    { candidateCount: 6, wind: { bearingFrom: 45 } },
  ];

  it.each(configs)(
    'holds at config %#',
    (overrides) => {
      const params: Params = { ...DEFAULT_PARAMS, ...overrides };
      const { slots, order } = generateParcel(params);
      const list = order.map((id) => slots[id]!);
      checkFieldValidity(list, params.gap);

      for (const s of list) {
        if (s.id === 'V0') continue;
        expect(s.parentId).not.toBeNull();
        expect(s.attach).not.toBeNull();
      }
    },
    30_000,
  );
});

describe('T0.3 Determinism', () => {
  it(
    'two calls with identical params produce identical fields to 1e-9',
    () => {
      const params: Params = { ...DEFAULT_PARAMS, candidateCount: 6 };
      const a = generateParcel(params);
      const b = generateParcel(params);
      expect(a.order).toEqual(b.order);
      for (const id of a.order) {
        const sa = a.slots[id]!;
        const sb = b.slots[id]!;
        expect(sa.obb.c.x).toBeCloseTo(sb.obb.c.x, 9);
        expect(sa.obb.c.y).toBeCloseTo(sb.obb.c.y, 9);
        expect(sa.obb.angle).toBeCloseTo(sb.obb.angle, 9);
        expect(sa.footprint).toBe(sb.footprint);
        expect(sa.parentId).toBe(sb.parentId);
        expect(sa.score.total).toBeCloseTo(sb.score.total, 9);
      }
    },
    30_000,
  );
});

describe('T0.5 Gradient survives omission', () => {
  it(
    "omitting any subset leaves every remaining volume's chainDepth, band and tier unchanged",
    () => {
      const params: Params = { ...DEFAULT_PARAMS, candidateCount: 6 };
      const { slots, order } = generateParcel(params);
      const before = order.map((id) => {
        const s = slots[id]!;
        return { id, chainDepth: s.chainDepth, band: s.band, tier: s.tier };
      });

      const omitted = new Set(order.filter((_, i) => i > 0 && i % 2 === 0));
      const annotations: Annotation[] = [...omitted].map((id) => ({
        bind: { slotId: id },
        state: 'omitted',
        reason: { kind: 'preference' },
        pinned: true,
      }));
      for (const id of order) resolveState(slots[id]!, annotations);

      const after = order.map((id) => {
        const s = slots[id]!;
        return { id, chainDepth: s.chainDepth, band: s.band, tier: s.tier };
      });
      expect(after).toEqual(before);
      for (const id of omitted) expect(slots[id]!.state).toBe('omitted');
    },
    30_000,
  );
});

describe('T0.6 Subset validity', () => {
  it(
    "any subset of the field, treated as built, passes T0.2's checks",
    () => {
      const params: Params = { ...DEFAULT_PARAMS, candidateCount: 6 };
      const { slots, order } = generateParcel(params);
      const full = order.map((id) => slots[id]!);
      checkFieldValidity(full, params.gap);

      const evens = full.filter((_, i) => i % 2 === 0);
      checkFieldValidity(evens, params.gap);

      const firstHalf = full.slice(0, Math.ceil(full.length / 2));
      checkFieldValidity(firstHalf, params.gap);
    },
    30_000,
  );
});

describe('palette sanity', () => {
  it('every palette entry has area = w*d and span = min(w,d)', () => {
    for (const fp of PALETTE) {
      expect(fp.area).toBe(fp.w * fp.d);
      expect(fp.span).toBe(Math.min(fp.w, fp.d));
    }
  });
});
