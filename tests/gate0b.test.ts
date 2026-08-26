// Gate 0b (§0.4): T0.4 — the test that the live objective is actually producing variety, not a
// grid. Runs at the true default (10 candidates); this is the expensive one.
import { describe, expect, it } from 'vitest';
import { generateParcel } from '../core/accrete.js';
import { DEFAULT_PARAMS } from '../core/params.js';

function circularDiffMod(a: number, b: number, mod: number): number {
  const d = Math.abs(a - b) % mod;
  return Math.min(d, mod - d);
}

describe('T0.4 No grid', () => {
  it(
    'angle spread, no near-parallel attached pairs, no coincident angles outside the solar-plateau allowance',
    () => {
      const { slots, order } = generateParcel(DEFAULT_PARAMS);
      const list = order.map((id) => slots[id]!);

      // Standard deviation of angles mod 90 >= 12deg.
      const mod90 = list.map((s) => ((s.obb.angle % 90) + 90) % 90);
      const mean = mod90.reduce((a, b) => a + b, 0) / mod90.length;
      const variance = mod90.reduce((a, b) => a + (b - mean) ** 2, 0) / mod90.length;
      const stdDev = Math.sqrt(variance);
      console.log(`T0.4: angle spread (std dev mod 90) = ${stdDev.toFixed(2)} deg`);
      expect(stdDev).toBeGreaterThanOrEqual(12);

      // No attached pair within 5deg of parallel (mod 90).
      for (const s of list) {
        if (!s.parentId) continue;
        const parent = slots[s.parentId]!;
        const diff = circularDiffMod(s.obb.angle, parent.obb.angle, 90);
        expect(diff).toBeGreaterThan(5);
      }

      // No two volumes share an angle within 1deg unless both are bars on the solar plateau —
      // and at most half the field may be such a pair member.
      const solarTol = DEFAULT_PARAMS.rotation.solarTolerance;
      const onPlateau = (s: (typeof list)[number]) => {
        if (s.shape !== 'bar') return false;
        const longAxisBearing = ((90 - s.obb.angle) % 180 + 180) % 180;
        return Math.abs(longAxisBearing - 90) <= solarTol;
      };
      const plateauMembers = new Set<string>();
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          const a = list[i]!;
          const b = list[j]!;
          const diff = circularDiffMod(a.obb.angle, b.obb.angle, 360);
          if (diff < 1) {
            const allowed = onPlateau(a) && onPlateau(b);
            expect(allowed).toBe(true);
            plateauMembers.add(a.id);
            plateauMembers.add(b.id);
          }
        }
      }
      expect(plateauMembers.size).toBeLessThanOrEqual(Math.floor(list.length / 2));
    },
    60_000,
  );
});
