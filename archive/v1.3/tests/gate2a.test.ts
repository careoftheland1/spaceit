// Gate 2a — shading model, pass/fail (§3.8, §7 step 2): the solstice flip. Jun 21: cluster
// courts `yard`, compound `gather`. Dec 21: cluster courts `seat`. Compound is `gather` on both
// dates (decided by width alone, before shade is consulted, §3.9).
import { describe, expect, it } from 'vitest';
import { generateEvaluated } from '../core/evaluate.js';
import { DEFAULT_PARAMS, type Params } from '../core/params.js';

function paramsForDate(date: string): Params {
  return { ...DEFAULT_PARAMS, depth: 2, sun: { ...DEFAULT_PARAMS.sun, date } };
}

describe('Gate 2a — solstice flip at depth 2 defaults', () => {
  it('Jun 21: every cluster court types yard, compound court types gather', () => {
    const { voids } = generateEvaluated(paramsForDate('2026-06-21'), true);
    const clusterVoids = voids.filter((v) => v.scale === 1);
    const compound = voids.find((v) => v.scale === 2)!;
    expect(clusterVoids).toHaveLength(8);
    for (const v of clusterVoids) expect(v.type).toBe('yard');
    expect(compound.type).toBe('gather');
  }, 20_000);

  it('Dec 21: every cluster court types seat, compound court types gather', () => {
    const { voids } = generateEvaluated(paramsForDate('2026-12-21'), true);
    const clusterVoids = voids.filter((v) => v.scale === 1);
    const compound = voids.find((v) => v.scale === 2)!;
    expect(clusterVoids).toHaveLength(8);
    for (const v of clusterVoids) expect(v.type).toBe('seat');
    expect(compound.type).toBe('gather');
  }, 20_000);
});
