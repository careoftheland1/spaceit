// §1.1 Primitives, §1.2 Parameters, §2.1 Validation.
// Metres throughout. Angles in degrees, compass bearings clockwise from north (0 = N, 90 = E).

export type Depth = 0 | 1 | 2 | 3;
export type Side = 'S' | 'E' | 'N' | 'W';
export type SlotState = 'full' | 'scaled' | 'deferred' | 'omitted';
export type Band = 'public' | 'domestic' | 'intimate';
export type VoidBand = Band | 'shared';
export const SCALE_NAMES = ['unit', 'cluster', 'compound', 'settlement'] as const;
export type ScaleName = (typeof SCALE_NAMES)[number];

export interface Vec2 {
  x: number;
  y: number;
}

export interface Square {
  cx: number;
  cy: number;
  edge: number;
}

export type Polygon = Vec2[];

export interface VoidTypingThresholds {
  Wpass: number;
  HWdark: number;
  Wgather: number;
  widthClasses: [number, number, number];
  enclosureClasses: [number, number, number];
  shadeClasses: [number, number];
}

export interface Params {
  unitEdge: number;
  ringCount: [number, number, number];
  gapFraction: [number, number, number];
  linkScales: boolean;
  depth: Depth;
  settlementMode: boolean;
  gradientBearing: number;
  gradientCoupling: { strength: number; mode: 'gap' | 'unitSize' };
  bandThresholds: [number, number];
  height: { unit: number; hMin: number; hMax: number };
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
  };
  wind: { bearingFrom: number };
  voidTyping: VoidTypingThresholds;
}

// Appendix A — default configuration (paper mode).
export const DEFAULT_PARAMS: Params = {
  unitEdge: 4.2,
  ringCount: [3, 3, 3],
  gapFraction: [0.2, 0.2, 0.2],
  linkScales: true,
  depth: 2,
  settlementMode: false,
  gradientBearing: 0,
  gradientCoupling: { strength: 0, mode: 'gap' },
  bandThresholds: [1 / 3, 2 / 3],
  height: { unit: 3.0, hMin: 2.4, hMax: 4.5 },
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
  },
  wind: { bearingFrom: 240 },
  voidTyping: {
    Wpass: 2.4,
    HWdark: 2.0,
    Wgather: 7,
    widthClasses: [0.9, 2.4, 7],
    enclosureClasses: [0.3, 0.6, 1.2],
    shadeClasses: [2, 5],
  },
};

export class ParamValidationError extends Error {}

// §2.1 Validation.
export function validateParams(p: Params): void {
  for (const k of p.ringCount) {
    if (k < 2 || k > 12) throw new ParamValidationError(`ringCount must be in [2,12], got ${k}`);
  }
  for (const g of p.gapFraction) {
    if (g < 0 || g > 1) throw new ParamValidationError(`gapFraction must be in [0,1], got ${g}`);
  }
  if (![0, 1, 2, 3].includes(p.depth)) {
    throw new ParamValidationError(`depth must be 0..3, got ${p.depth}`);
  }
  if (p.depth === 3 && !p.settlementMode) {
    throw new ParamValidationError('depth 3 requires settlementMode');
  }
  if (p.unitEdge <= 0) {
    throw new ParamValidationError(`unitEdge must be > 0, got ${p.unitEdge}`);
  }
  if (p.gradientCoupling.strength < 0 || p.gradientCoupling.strength > 1) {
    throw new ParamValidationError(
      `gradientCoupling.strength must be in [0,1], got ${p.gradientCoupling.strength}`,
    );
  }
  if (p.height.hMin > p.height.hMax) {
    throw new ParamValidationError('height.hMin must be <= height.hMax');
  }
}

// growth[s] = k[s-1] + (k[s-1]-1)*g[s-1], for s = 1..3, indexed here 0..2 (growth[0] = growth at scale 1).
export function deriveGrowth(p: Params): [number, number, number] {
  const g0 = p.ringCount[0] + (p.ringCount[0] - 1) * p.gapFraction[0];
  const g1 = p.ringCount[1] + (p.ringCount[1] - 1) * p.gapFraction[1];
  const g2 = p.ringCount[2] + (p.ringCount[2] - 1) * p.gapFraction[2];
  return [g0, g1, g2];
}

// growthAtScale(s) for s = 1..3 -> growth[s-1]
export function growthAtScale(growth: [number, number, number], s: number): number {
  return growth[s - 1]!;
}
