// §3.6, §7 step 2: "Unit test against known solar positions (default site Jun 21 noon ≈ 81.5°,
// Dec 21 ≈ 34.7°)."
import { describe, expect, it } from 'vitest';
import { buildDate, shadowPolygon, sunPosition } from '../core/sun.js';
import { DEFAULT_PARAMS } from '../core/params.js';
import type { Volume } from '../core/lattice.js';

const { lat, lon, utcOffsetHours } = DEFAULT_PARAMS.sun;

describe('sunPosition', () => {
  it('Jun 21 noon altitude ~= 81.5 deg at the default site', () => {
    const noon = buildDate('2026-06-21', 12, 0, utcOffsetHours);
    const pos = sunPosition(noon, lat, lon);
    // Civil noon isn't solar noon at this longitude within its UTC-7 zone, so allow a wider
    // band than a single suncalc call's precision — this checks the spec's approximate figure,
    // not exact agreement.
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
  const unit: Volume = {
    slotId: 'test',
    footprint: { cx: 0, cy: 0, edge: 4.2 },
    height: 3.0,
    band: 'public',
    corner: false,
    parentScale: 0,
  };

  it('is null when the sun is below the horizon', () => {
    const poly = shadowPolygon(unit, { altitude: -0.1, bearing: 180 }, 0);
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

    const summerPoly = shadowPolygon(unit, summerNoon, 0)!;
    const winterPoly = shadowPolygon(unit, winterNoon, 0)!;
    expect(extent(winterPoly)).toBeGreaterThan(extent(summerPoly));
  });

  it('degenerates to the footprint itself at the zenith (altitude ~ 90deg, L ~ 0)', () => {
    const poly = shadowPolygon(unit, { altitude: Math.PI / 2 - 1e-6, bearing: 180 }, 0)!;
    const xs = poly.map((p) => p.x);
    const ys = poly.map((p) => p.y);
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(4.2, 2);
    expect(Math.max(...ys) - Math.min(...ys)).toBeCloseTo(4.2, 2);
  });
});
