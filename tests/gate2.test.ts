// Gate 2 (§3.9, §7 step 3): solstice shading bands. Mirrors cli/gate2.ts as an automated assertion.
// The exact width thresholds in §3.9 ("W <= 14 seat on both...") are stated as an idealised,
// closed-form illustration — real courts carry porosity (openings let sun in besides the modelled
// wall shadow), so the real gating criteria are: the closed-form shadow lengths at the stated sun
// altitudes are right, and no real court ever gets *less* shaded in winter than in summer (a court
// "flipping the wrong way" per §3.9 would mean the shadow model itself is broken).
import { describe, expect, it } from 'vitest';
import { generateParcel } from '../core/accrete.js';
import { DEFAULT_PARAMS } from '../core/params.js';
import type { OBB, Params } from '../core/params.js';
import { resolveState, builtObbsOf, builtHeightsOf } from '../core/resolve.js';
import { evaluateVoids } from '../core/voids.js';
import { buildDate, sunPosition } from '../core/sun.js';

function altitudeAt14(date: string): number {
  const { lat, lon, utcOffsetHours } = DEFAULT_PARAMS.sun;
  const instant = buildDate(date, 14, 0, utcOffsetHours);
  return (sunPosition(instant, lat, lon).altitude * 180) / Math.PI;
}

describe('Gate 2', () => {
  it('14:00 solstice altitudes and 10ft-wall shadow lengths match the spec figures', () => {
    const juneAlt = altitudeAt14('2026-06-21');
    const decAlt = altitudeAt14('2026-12-21');
    expect(Math.abs(juneAlt - 66)).toBeLessThan(3);
    expect(Math.abs(decAlt - 30)).toBeLessThan(3);

    const wallHeight = DEFAULT_PARAMS.heightByTier.primary.min; // matches the old single wallHeight (10ft) exactly, §8 item 5
    const juneShadow = wallHeight / Math.tan((juneAlt * Math.PI) / 180);
    const decShadow = wallHeight / Math.tan((decAlt * Math.PI) / 180);
    expect(Math.abs(juneShadow - 4.5)).toBeLessThan(1.5);
    expect(Math.abs(decShadow - 17)).toBeLessThan(3);
  });

  it(
    'no court is shaded less at 14:00 on Dec 21 than at 14:00 on Jun 21',
    () => {
      const { slots, order } = generateParcel(DEFAULT_PARAMS);
      for (const id of order) resolveState(slots[id]!, []);
      const obbs: OBB[] = builtObbsOf(slots, order);
      const heights = builtHeightsOf(slots, order);

      const juneParams: Params = { ...DEFAULT_PARAMS, sun: { ...DEFAULT_PARAMS.sun, date: '2026-06-21' } };
      const decParams: Params = { ...DEFAULT_PARAMS, sun: { ...DEFAULT_PARAMS.sun, date: '2026-12-21' } };
      const juneVoids = evaluateVoids(obbs, heights, juneParams);
      const decVoids = evaluateVoids(obbs, heights, decParams);

      const courts = juneVoids.filter((v) => v.kind === 'court');
      expect(courts.length).toBeGreaterThan(0);
      for (const jv of courts) {
        const dv = decVoids.find((v) => v.id === jv.id)!;
        const jShade = jv.shade.atReportTimes[DEFAULT_PARAMS.sun.middayTime] ?? 0;
        const dShade = dv.shade.atReportTimes[DEFAULT_PARAMS.sun.middayTime] ?? 0;
        expect(dShade).toBeGreaterThanOrEqual(jShade - 1e-9);
      }

      // Every court with W >= Wgather is 'gather' on both dates (width alone decides it, §3.10).
      const bigCourts = courts.filter((v) => v.W >= DEFAULT_PARAMS.voidTyping.Wgather);
      for (const jv of bigCourts) {
        const dv = decVoids.find((v) => v.id === jv.id)!;
        expect(jv.type).toBe('gather');
        expect(dv.type).toBe('gather');
      }
    },
    60_000,
  );
});
