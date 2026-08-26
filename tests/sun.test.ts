// §3.7, §7 step 3: unit test against known solar positions (default site Jun 21 noon ~ 81.5deg,
// Dec 21 ~ 34.7deg). Ported from rev 1.3's sun.test.ts; shadowPolygon now takes an OBB caster
// (rotation-aware) instead of an axis-aligned square footprint.
import { describe, expect, it } from 'vitest';
import { buildDate, shadowPolygon, sunPosition, type ShadowCaster } from '../core/sun.js';
import { DEFAULT_PARAMS } from '../core/params.js';

const { lat, lon, utcOffsetHours } = DEFAULT_PARAMS.sun;

describe('sunPosition', () => {
  it('Jun 21 noon altitude ~= 81.5 deg at the default site', () => {
    const noon = buildDate('2026-06-21', 12, 0, utcOffsetHours);
    const pos = sunPosition(noon, lat, lon);
    expect(Math.abs((pos.altitude * 180) / Math.PI - 81.5)).toBeLessThan(1.5);
  });

  it('Dec 21 noon altitude ~= 34.7 deg at the default site', () => {
    const noon = buildDate('2026-12-21', 12, 0, utcOffsetHours);
    const pos = sunPosition(noon, lat, lon);
    expect(Math.abs((pos.altitude * 180) / Math.PI - 34.7)).toBeLessThan(1.5);
  });

  it('bearing is a compass degree in [0, 360)', () => {
    const noon = buildDate('2026-06-21', 12, 0, utcOffsetHours);
    const pos = sunPosition(noon, lat, lon);
    expect(pos.bearing).toBeGreaterThanOrEqual(0);
    expect(pos.bearing).toBeLessThan(360);
  });
});

describe('shadowPolygon', () => {
  const caster: ShadowCaster = { obb: { c: { x: 0, y: 0 }, w: 4.2, d: 4.2, angle: 0 }, height: 3.0 };

  it('is null when the sun is below the horizon', () => {
    const poly = shadowPolygon(caster, { altitude: -0.1, bearing: 180 }, 0);
    expect(poly).toBeNull();
  });

  it('grows longer as the sun gets lower (Dec 21 shadow reaches further than Jun 21 at noon)', () => {
    const summerNoon = sunPosition(buildDate('2026-06-21', 12, 0, utcOffsetHours), lat, lon);
    const winterNoon = sunPosition(buildDate('2026-12-21', 12, 0, utcOffsetHours), lat, lon);

    const extent = (poly: { x: number; y: number }[]) => {
      const xs = poly.map((p) => p.x);
      const ys = poly.map((p) => p.y);
      return Math.max(...xs) - Math.min(...xs) + (Math.max(...ys) - Math.min(...ys));
    };

    const summerPoly = shadowPolygon(caster, summerNoon, 0)!;
    const winterPoly = shadowPolygon(caster, winterNoon, 0)!;
    expect(extent(winterPoly)).toBeGreaterThan(extent(summerPoly));
  });

  it('degenerates to the footprint itself at the zenith (altitude ~ 90deg, L ~ 0)', () => {
    const poly = shadowPolygon(caster, { altitude: Math.PI / 2 - 1e-6, bearing: 180 }, 0)!;
    const xs = poly.map((p) => p.x);
    const ys = poly.map((p) => p.y);
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(4.2, 2);
    expect(Math.max(...ys) - Math.min(...ys)).toBeCloseTo(4.2, 2);
  });

  it('rotated OBBs cast a hull of both the footprint and its shifted corners (8 or fewer vertices)', () => {
    const rotated: ShadowCaster = { obb: { c: { x: 0, y: 0 }, w: 6, d: 4, angle: 30 }, height: 5 };
    const sun = sunPosition(buildDate('2026-06-21', 10, 0, utcOffsetHours), lat, lon);
    const poly = shadowPolygon(rotated, sun, 0)!;
    expect(poly.length).toBeGreaterThanOrEqual(3);
    expect(poly.length).toBeLessThanOrEqual(8);
  });
});
