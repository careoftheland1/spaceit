// Fenestration addendum v1 + resolutions v2. Unit tests against hand-built fixtures for the pure
// percent/shape/exception rules (fast, exact), plus one integration test against a real generated
// field (slow, matches exports.test.ts's own pattern) for the acceptance checks that only make
// sense at that scale — resolutions v2 §2/§9's "at least one tall-narrow and one square" assertion.
import { describe, expect, it } from 'vitest';
import { generateParcel } from '../core/accrete.js';
import {
  ARID_LAT_MAX,
  ARID_LAT_MIN,
  DOOR_HEIGHT_FT,
  DOOR_WIDTH_FT,
  isAridCandidate,
  NORTH_FRACTION_OF_SOUTH,
  planFenestration,
  SHAPE_THRESHOLD_SQFT,
  southPercentOfFloorArea,
  VENT_HEIGHT_CAP_FT,
  type CourtVoidLike,
  type MassLike,
} from '../core/fenestration.js';
import { DEFAULT_PARAMS } from '../core/params.js';
import { resolveState, builtObbsOf, builtHeightsOf } from '../core/resolve.js';
import { evaluateVoids } from '../core/voids.js';
import { buildRenderJson, toBuildit } from '../ui/exports.js';

const NORTH_BEARING_OF_Y = 0;

function mass(overrides: Partial<MassLike> = {}): MassLike {
  return { slotId: 'V0', cx: 0, cy: 0, w: 16, d: 24, angle: 0, h: 10, ...overrides };
}

// A court void whose polygon contains a point 3ft outward from the given wall's midpoint —
// matches fenestration.ts's COURT_TEST_OFFSET_FT so `facesCourt` reads true for that wall only.
function courtFacing(pointNearWall: { x: number; y: number }): CourtVoidLike {
  return { kind: 'court', polygon: [[pointNearWall.x - 2, pointNearWall.y - 2], [pointNearWall.x + 2, pointNearWall.y - 2], [pointNearWall.x + 2, pointNearWall.y + 2], [pointNearWall.x - 2, pointNearWall.y + 2]] };
}

function throatFacing(pointNearWall: { x: number; y: number }): CourtVoidLike {
  return { kind: 'throat', polygon: [[pointNearWall.x - 2, pointNearWall.y - 2], [pointNearWall.x + 2, pointNearWall.y - 2], [pointNearWall.x + 2, pointNearWall.y + 2], [pointNearWall.x - 2, pointNearWall.y + 2]] };
}

describe('southPercentOfFloorArea — resolutions v2 §5 ramp', () => {
  it('clamps below the low anchor', () => {
    expect(southPercentOfFloorArea(31.9, 1000)).toEqual({ percent: 0.07, usedFallback: false });
    expect(southPercentOfFloorArea(31.9, 2000)).toEqual({ percent: 0.07, usedFallback: false });
  });
  it('clamps above the high anchor', () => {
    expect(southPercentOfFloorArea(31.9, 4800)).toEqual({ percent: 0.12, usedFallback: false });
    expect(southPercentOfFloorArea(31.9, 6000)).toEqual({ percent: 0.12, usedFallback: false });
  });
  it('interpolates linearly between the anchors, e.g. Tucson ~2400ft', () => {
    const { percent } = southPercentOfFloorArea(31.9, 2400);
    expect(percent).toBeCloseTo(0.077, 3);
    expect(percent).toBeGreaterThan(0.07);
    expect(percent).toBeLessThan(0.12);
  });
  it('reproduces the calibrated figure at Portal-equivalent elevation (~4800ft)', () => {
    expect(southPercentOfFloorArea(31.9, 4800).percent).toBe(0.12);
  });
  it('falls back to the latitude seam when elevationFt is absent, and says so', () => {
    // Seam is |lat| >= 32 (2°N of the 31.9 default, v1's own placeholder) — so the tool's own
    // default site reads LOW under the fallback, even though its actual elevation (~4800ft) is the
    // ramp's calibrated HIGH anchor. That gap only closes when elevationFt is actually supplied.
    expect(southPercentOfFloorArea(31.9, undefined)).toEqual({ percent: 0.07, usedFallback: true });
    expect(southPercentOfFloorArea(35, undefined)).toEqual({ percent: 0.12, usedFallback: true });
    expect(southPercentOfFloorArea(20, undefined)).toEqual({ percent: 0.07, usedFallback: true });
  });
});

describe('isAridCandidate — §4.1', () => {
  it('accepts the arid band and its edges', () => {
    expect(isAridCandidate(31.9)).toBe(true);
    expect(isAridCandidate(ARID_LAT_MIN)).toBe(true);
    expect(isAridCandidate(ARID_LAT_MAX)).toBe(true);
    expect(isAridCandidate(-31.9)).toBe(true); // southern hemisphere, by |lat|
  });
  it('declines outside the band', () => {
    expect(isAridCandidate(47.6)).toBe(false);
    expect(isAridCandidate(5)).toBe(false);
  });
});

describe('planFenestration — shape follows area (§4.5 v1, §2 resolutions v2)', () => {
  it('a small, low-multiplier volume comes out tall-narrow on its south wall', () => {
    const m = mass({ w: 10, d: 10 }); // 100 ft², palette's own smallest class
    const { openings, debug } = planFenestration(m, [m], [], { tier: 'service', band: 'intimate', lat: 31.9, lon: -109.1, elevationFt: 4800, northBearingOfY: NORTH_BEARING_OF_Y, date: '2026-06-21' });
    const south = openings.find((o) => o.wall === 'front')!;
    expect(south).toBeDefined();
    expect(south.type).toBe('window');
    expect(south.width).toBe(1);
    expect(south.height).toBeLessThanOrEqual(SHAPE_THRESHOLD_SQFT);
    expect(south.sill).toBe(0);
    const southDebug = debug.find((d) => d.wall === 'front')!;
    expect(southDebug.targetGlazingArea).toBeLessThanOrEqual(SHAPE_THRESHOLD_SQFT);
  });

  it('a large, full-multiplier volume comes out square on its south wall', () => {
    const m = mass({ w: 24, d: 16 }); // 384 ft², the primary-tier default footprint
    const { openings } = planFenestration(m, [m], [], { tier: 'primary', band: 'public', lat: 31.9, lon: -109.1, elevationFt: 4800, northBearingOfY: NORTH_BEARING_OF_Y, date: '2026-06-21' });
    const south = openings.find((o) => o.wall === 'front')!;
    expect(south).toBeDefined();
    expect(south.width).toBeCloseTo(south.height, 6);
    expect(south.width).toBeGreaterThan(1);
    expect(south.width * south.height).toBeGreaterThan(SHAPE_THRESHOLD_SQFT);
    expect(south.sill).toBe(0);
    expect(south.recommendedOverhangFt).toBeGreaterThan(0);
  });

  it('north gets exactly south/3 of the allowed percent (§1.2 resolutions v2)', () => {
    const m = mass({ w: 24, d: 16 });
    const { debug } = planFenestration(m, [m], [], { tier: 'primary', band: 'public', lat: 31.9, lon: -109.1, elevationFt: 4800, northBearingOfY: NORTH_BEARING_OF_Y, date: '2026-06-21' });
    const south = debug.find((d) => d.wall === 'front')!;
    const north = debug.find((d) => d.wall === 'back')!;
    expect(north.allowedPercent).toBeCloseTo(south.allowedPercent * NORTH_FRACTION_OF_SOUTH, 10);
  });

  it('east and west get no solar window; one becomes the guaranteed door, the other a cross-vent (isolated volume, no court anywhere)', () => {
    const m = mass({ w: 24, d: 16 });
    const { openings } = planFenestration(m, [m], [], { tier: 'primary', band: 'public', lat: 31.9, lon: -109.1, elevationFt: 4800, northBearingOfY: NORTH_BEARING_OF_Y, date: '2026-06-21' });
    const east = openings.find((o) => o.wall === 'right')!;
    const west = openings.find((o) => o.wall === 'left')!;
    // No court/throat anywhere — chooseDoorWall's fallback picks E/W (not S/N, to keep their solar
    // windows intact) — E first by enumeration order.
    expect(east.type).toBe('door');
    expect(west.type).toBe('window');
    expect(west.height).toBe(VENT_HEIGHT_CAP_FT); // airflow, secondary: cross-vent opposite the door
  });

  it('a court-facing wall becomes the door regardless of band/tier — flow decides placement, not program', () => {
    const m = mass({ w: 24, d: 16 }); // east (right) wall midpoint = (12, 0)
    const voids = [courtFacing({ x: 15, y: 0 })];
    for (const [tier, band] of [
      ['primary', 'public'],
      ['service', 'intimate'],
    ] as const) {
      const { openings } = planFenestration(m, [m], voids, { tier, band, lat: 31.9, lon: -109.1, elevationFt: 4800, northBearingOfY: NORTH_BEARING_OF_Y, date: '2026-06-21' });
      const east = openings.find((o) => o.wall === 'right')!;
      expect(east).toBeDefined();
      expect(east.type).toBe('door');
      expect(east.width).toBe(DOOR_WIDTH_FT);
      expect(east.height).toBe(DOOR_HEIGHT_FT);
      expect(east.sill).toBe(0);
      expect(east.recommendedOverhangFt).toBeUndefined(); // doors don't carry the solar-glazing overhang note
    }
  });

  it('every volume gets exactly one door, whatever its walls face', () => {
    const m = mass({ w: 24, d: 16 });
    const fixtures: CourtVoidLike[][] = [
      [], // isolated, no court or throat anywhere
      [courtFacing({ x: 15, y: 0 })], // court on east only
      [throatFacing({ x: 15, y: 0 })], // throat on east only
      [courtFacing({ x: 0, y: 11 }), courtFacing({ x: 15, y: 0 })], // court on north AND east
    ];
    for (const voids of fixtures) {
      const { openings } = planFenestration(m, [m], voids, { tier: 'habitable', band: 'domestic', lat: 31.9, lon: -109.1, elevationFt: 4800, northBearingOfY: NORTH_BEARING_OF_Y, date: '2026-06-21' });
      expect(openings.filter((o) => o.type === 'door').length).toBe(1);
    }
  });

  it('a court beats a throat when a volume faces both, all else equal', () => {
    const m = mass({ w: 24, d: 16 });
    // east faces a throat, west faces a court — court should win the door regardless of enumeration order.
    const voids = [throatFacing({ x: 15, y: 0 }), courtFacing({ x: -15, y: 0 })];
    const { openings } = planFenestration(m, [m], voids, { tier: 'habitable', band: 'domestic', lat: 31.9, lon: -109.1, elevationFt: 4800, northBearingOfY: NORTH_BEARING_OF_Y, date: '2026-06-21' });
    const door = openings.find((o) => o.type === 'door')!;
    expect(door.wall).toBe('left'); // west — the court-facing wall
  });

  it('never more than one opening per wall', () => {
    const m = mass({ w: 24, d: 16 });
    const voids = [courtFacing({ x: 15, y: 0 }), courtFacing({ x: 0, y: 20 })];
    const { openings } = planFenestration(m, [m], voids, { tier: 'primary', band: 'public', lat: 31.9, lon: -109.1, elevationFt: 4800, northBearingOfY: NORTH_BEARING_OF_Y, date: '2026-06-21' });
    const wallsSeen = openings.map((o) => o.wall);
    expect(new Set(wallsSeen).size).toBe(wallsSeen.length);
    expect(openings.length).toBeLessThanOrEqual(4);
  });

  it('every emitted opening has sill 0, with no exceptions', () => {
    const m = mass({ w: 24, d: 16 });
    const voids = [courtFacing({ x: 15, y: 0 })];
    const { openings } = planFenestration(m, [m], voids, { tier: 'primary', band: 'public', lat: 31.9, lon: -109.1, elevationFt: 4800, northBearingOfY: NORTH_BEARING_OF_Y, date: '2026-06-21' });
    for (const o of openings) expect(o.sill).toBe(0);
  });
});

describe('toBuildit with the drylands strategy — opt-in, doesn\'t touch the plain export path', () => {
  it('plain export (no options) still produces openings: [] on everything', () => {
    const { slots, order } = generateParcel(DEFAULT_PARAMS);
    for (const id of order) resolveState(slots[id]!, []);
    const obbs = builtObbsOf(slots, order);
    const heights = builtHeightsOf(slots, order);
    const voids = evaluateVoids(obbs, heights, DEFAULT_PARAMS, false);
    const render = buildRenderJson(DEFAULT_PARAMS, slots, order, voids);
    const project = toBuildit(render);
    for (const v of project.volumes) expect(v.openings).toEqual([]);
  }, 60_000);

  it('drylands strategy on the default (arid) site produces at least one tall-narrow and one square window', () => {
    // DEFAULT_PARAMS.sun.elevationFt is now 4500 (Portal, AZ's own elevation) — no override needed.
    const { slots, order } = generateParcel(DEFAULT_PARAMS);
    for (const id of order) resolveState(slots[id]!, []);
    const obbs = builtObbsOf(slots, order);
    const heights = builtHeightsOf(slots, order);
    const voids = evaluateVoids(obbs, heights, DEFAULT_PARAMS, false);
    const render = buildRenderJson(DEFAULT_PARAMS, slots, order, voids);
    const project = toBuildit(render, { fenestration: 'drylands' });

    const windows = project.volumes.flatMap((v) => v.openings).filter((o) => o.type === 'window');
    expect(windows.some((w) => w.width === 1)).toBe(true); // tall-narrow reachable
    expect(windows.some((w) => w.width > 1 && w.width === w.height)).toBe(true); // square reachable
    for (const v of project.volumes) for (const o of v.openings) expect(o.sill).toBe(0);
  }, 60_000);

  it('declines outright on a non-arid site — openings: [] and a reported reason', () => {
    const nonAridParams = { ...DEFAULT_PARAMS, sun: { ...DEFAULT_PARAMS.sun, lat: 47.6, lon: -122.3 } };
    const { slots, order } = generateParcel(nonAridParams);
    for (const id of order) resolveState(slots[id]!, []);
    const obbs = builtObbsOf(slots, order);
    const heights = builtHeightsOf(slots, order);
    const voids = evaluateVoids(obbs, heights, nonAridParams, false);
    const render = buildRenderJson(nonAridParams, slots, order, voids);

    let declinedReason = '';
    const project = toBuildit(render, { fenestration: 'drylands', onFenestrationDeclined: (reason) => { declinedReason = reason; } });
    for (const v of project.volumes) expect(v.openings).toEqual([]);
    expect(declinedReason).toContain('declined');
  }, 60_000);
});
