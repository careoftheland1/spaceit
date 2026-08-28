// rev 2.0 §1.1 Primitives, §1.2 Palette (types only — the constant table lives in palette.ts),
// §1.3 Parameters, §1.9 Site. Feet throughout.

export type Tier = 'service' | 'habitable' | 'primary';
export type Shape = 'square' | 'bar';
export type Level = 'volume' | 'parcel' | 'development';
export type SlotState = 'full' | 'scaled' | 'deferred' | 'omitted';
export type Band = 'public' | 'domestic' | 'intimate';
export type FaceIndex = 0 | 1 | 2 | 3; // local order before rotation: +x, +y, -x, -y

export interface Vec2 {
  x: number;
  y: number;
}

// w along local x, d along local y; angle CCW from +x, degrees.
export interface OBB {
  c: Vec2;
  w: number;
  d: number;
  angle: number;
}

export interface Face {
  owner: string;
  index: FaceIndex;
  a: Vec2;
  b: Vec2;
  normal: Vec2;
  length: number;
}

export type Polygon = Vec2[];

export interface Footprint {
  id: string;
  tier: Tier;
  shape: Shape;
  w: number;
  d: number;
  area: number;
  span: number;
  attachFaces: FaceIndex[];
  flags: ('span_exceeds_16' | 'gallery')[];
  default: boolean;
}

export interface VoidTypingThresholds {
  Wpass: number;
  HWdark: number;
  Wgather: number;
  widthClasses: [number, number, number];
  shadeClasses: [number, number];
}

export interface Params {
  candidateCount: number;
  seedFootprint: string;
  entryBearing: number;
  gap: { min: number; max: number };
  courtSeedModules: number;
  bandHops: [number, number];
  tierRule: 'gradient' | 'program';
  heightByTier: Record<Tier, { min: number; max: number }>;
  rotation: {
    angleStep: number;
    offsets: number;
    gapSamples: number;
    weights: { enclosure: number; solar: number; windCourt: number; windVolume: number; chain: number; sprawl: number };
    solarTolerance: number;
    enclosureTarget: number;
    rays: number;
  };
  sightline: { rays: number; samplePoints: 1 | 5; horizonFactor: number; horizonMin: number };
  extraction: { closingFactor: number; exteriorFactor: number; minCourtRadius: number };
  northBearingOfY: number;
  sun: {
    lat: number;
    lon: number;
    utcOffsetHours: number;
    date: string;
    sampleMinutes: number;
    reportTimes: string[];
    middayTime: string;
    shadeThreshold: number;
    // Fenestration addendum, resolutions v2 §6 — user-entered for now, not looked up. A proxy for
    // heating degree days (the actual variable a future lookup should target), not a physical
    // quantity this module otherwise needs. Undefined falls back to fenestration.ts's latitude seam.
    elevationFt?: number;
  };
  wind: { bearingFrom: number };
  voidTyping: VoidTypingThresholds;
  development?: { parcelCount: number; laneWidth: number; packingFactor: number; entryBearing: number };
}

// §1.9 Site — present only in site mode. Not exercised until §7 step 5.
export interface Site {
  origin: { lat: number; lon: number };
  northBearingOfY: number;
  boundary?: Polygon;
  obstacles: Obstacle[];
  placement: { tx: number; ty: number };
}
export interface Obstacle {
  id: string;
  label: string;
  kind: 'solid' | 'soft' | 'keepout';
  geometry: { polygon: Polygon } | { circle: { c: Vec2; r: number } };
  clearance: number;
  heightHint?: number;
}

// Appendix A — default configuration (paper mode, single parcel).
export const DEFAULT_PARAMS: Params = {
  candidateCount: 10,
  seedFootprint: '24x16',
  entryBearing: 180,
  gap: { min: 4, max: 12 },
  courtSeedModules: 5,
  bandHops: [2, 5],
  tierRule: 'gradient',
  // §8 item 5: per-tier ranges exist so a volume's height can vary by tier and solved angle, but
  // the shipped default is flat 10 ft everywhere, matching the old single wallHeight exactly —
  // ranges are an opt-in the UI now exposes under Advanced, not a change to what a fresh field
  // looks like. min===max on every tier here is what "one simple height" (the UI's uniform
  // control) reads as its enabled state.
  heightByTier: {
    service: { min: 10, max: 10 },
    habitable: { min: 10, max: 10 },
    primary: { min: 10, max: 10 },
  },
  rotation: {
    angleStep: 5,
    offsets: 5,
    gapSamples: 3,
    weights: { enclosure: 1.0, solar: 0.5, windCourt: 0.4, windVolume: 0.2, chain: 0.2, sprawl: 0.2 },
    solarTolerance: 20,
    enclosureTarget: 0.8,
    rays: 72,
  },
  sightline: { rays: 360, samplePoints: 5, horizonFactor: 4, horizonMin: 40 },
  extraction: { closingFactor: 0.5, exteriorFactor: 1.5, minCourtRadius: 6 },
  northBearingOfY: 0,
  sun: {
    lat: 31.9,
    lon: -109.1,
    utcOffsetHours: -7,
    date: '2026-06-21',
    sampleMinutes: 20,
    reportTimes: ['10:00', '14:00', '18:00'],
    middayTime: '14:00',
    shadeThreshold: 0.5,
    // 4500ft — Portal, AZ / Chiricahua foothills, this site's real elevation. Close enough to the
    // fenestration ramp's calibrated 4800ft anchor to land just under 12% (interpolated, not
    // clamped) rather than falling back to the lower, uncalibrated latitude-seam number the tool's
    // own default site would otherwise get if elevationFt were omitted entirely.
    elevationFt: 4500,
  },
  wind: { bearingFrom: 240 },
  voidTyping: { Wpass: 8, HWdark: 2.0, Wgather: 24, widthClasses: [3, 8, 24], shadeClasses: [2, 5] },
};

export class ParamValidationError extends Error {}

export function validateParams(p: Params): void {
  if (p.candidateCount < 1 || p.candidateCount > 24) {
    throw new ParamValidationError(`candidateCount must be in [1,24], got ${p.candidateCount}`);
  }
  if (p.gap.min < 0 || p.gap.min > p.gap.max) {
    throw new ParamValidationError('gap.min must be >= 0 and <= gap.max');
  }
  if (p.courtSeedModules <= 0) {
    throw new ParamValidationError('courtSeedModules must be > 0');
  }
  if (p.bandHops[0] < 0 || p.bandHops[1] < p.bandHops[0]) {
    throw new ParamValidationError('bandHops must be non-decreasing, non-negative');
  }
  for (const tier of ['service', 'habitable', 'primary'] as const) {
    const { min, max } = p.heightByTier[tier];
    if (min <= 0 || max < min) {
      throw new ParamValidationError(`heightByTier.${tier} must have 0 < min <= max`);
    }
  }
  if (p.rotation.solarTolerance < 0 || p.rotation.solarTolerance > 90) {
    throw new ParamValidationError('rotation.solarTolerance must be in [0,90]');
  }
}
