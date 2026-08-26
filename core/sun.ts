// §3.7 Shade. Sun position via suncalc; shadow of a volume is the convex hull of its rotated
// footprint's four corners and their translates by the shadow-length vector. Adapted from rev 1.3
// (§7 preamble: sun.ts carries over) — the only change is that a volume's corners come from its
// OBB (rotation-aware, §2.2's `corners`) instead of an axis-aligned square footprint.
import * as SunCalc from 'suncalc';
import type { OBB, Vec2 } from './params.js';
import { corners as obbCorners } from './geom.js';

export interface SunPos {
  altitude: number; // radians
  bearing: number; // compass degrees, toward the sun, 0..360
}

export interface ShadeResult {
  samples: { minutesFromMidnight: number; fraction: number }[];
  daylightHours: number;
  shadedHours: number;
  hoursAbove: number;
  atReportTimes: Record<string, number>;
  windows: { from: string; to: string }[];
}

export interface SunParams {
  lat: number;
  lon: number;
  utcOffsetHours: number;
  date: string; // YYYY-MM-DD
  sampleMinutes: number;
  reportTimes: string[];
  middayTime: string;
  shadeThreshold: number;
}

export interface ShadowCaster {
  obb: OBB;
  height: number;
}

export function parseClock(hhmm: string): { hh: number; mm: number } {
  const [hh, mm] = hhmm.split(':').map(Number) as [number, number];
  return { hh, mm };
}

export function formatClock(minutesOfDay: number): string {
  const m = ((Math.round(minutesOfDay) % 1440) + 1440) % 1440;
  const hh = Math.floor(m / 60);
  const mm = m % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

// Build the UTC instant for a given local clock time on sun.date, using the site's declared
// utcOffsetHours (no DST) — not the true zone of lat/lon (§3.7).
export function buildDate(dateStr: string, hh: number, mm: number, utcOffsetHours: number): Date {
  const [y, mo, d] = dateStr.split('-').map(Number) as [number, number, number];
  const totalUtcMinutes = hh * 60 + mm - utcOffsetHours * 60;
  return new Date(Date.UTC(y, mo - 1, d, 0, totalUtcMinutes));
}

function localMinutesOfDay(instant: Date, utcOffsetHours: number): number {
  const utcMinutes = instant.getUTCHours() * 60 + instant.getUTCMinutes();
  return (((utcMinutes + utcOffsetHours * 60) % 1440) + 1440) % 1440;
}

// NOTE: the installed suncalc (2.x) departs from the classic 1.x API the spec's formulas were
// written against: getPosition returns altitude in DEGREES (not radians), and azimuth is already
// a compass bearing (0 = N, clockwise) with the "from south, +180" conversion baked in — not
// radians-from-south-positive-west. §3.7's "beta = (azimuth*180/pi + 180) mod 360" step is
// therefore unnecessary here; this normalizes suncalc's actual output to the SunPos shape the rest
// of this module uses (altitude in radians, bearing as compass degrees).
export function sunPosition(date: Date, lat: number, lon: number): SunPos {
  const pos = SunCalc.getPosition(date, lat, lon);
  const altitude = (pos.altitude * Math.PI) / 180;
  const bearing = ((pos.azimuth % 360) + 360) % 360;
  return { altitude, bearing };
}

function cross(o: Vec2, a: Vec2, b: Vec2): number {
  return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
}

// Monotone-chain convex hull. Returns points in CCW order.
export function convexHull(points: Vec2[]): Vec2[] {
  const pts = [...points].sort((p, q) => p.x - q.x || p.y - q.y);
  const uniq: Vec2[] = [];
  for (const p of pts) {
    const last = uniq[uniq.length - 1];
    if (!last || last.x !== p.x || last.y !== p.y) uniq.push(p);
  }
  if (uniq.length <= 2) return uniq;

  const lower: Vec2[] = [];
  for (const p of uniq) {
    while (lower.length >= 2 && cross(lower[lower.length - 2]!, lower[lower.length - 1]!, p) <= 0) {
      lower.pop();
    }
    lower.push(p);
  }
  const upper: Vec2[] = [];
  for (let i = uniq.length - 1; i >= 0; i--) {
    const p = uniq[i]!;
    while (upper.length >= 2 && cross(upper[upper.length - 2]!, upper[upper.length - 1]!, p) <= 0) {
      upper.pop();
    }
    upper.push(p);
  }
  lower.pop();
  upper.pop();
  return [...lower, ...upper];
}

export function pointInConvexPolygon(pt: Vec2, poly: Vec2[]): boolean {
  if (poly.length < 3) return false;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!;
    const b = poly[(i + 1) % poly.length]!;
    if (cross(a, b, pt) < -1e-9) return false;
  }
  return true;
}

function polyBbox(poly: Vec2[]): { min: Vec2; max: Vec2 } {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of poly) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  return { min: { x: minX, y: minY }, max: { x: maxX, y: maxY } };
}

// §3.7 "Shadow of a volume." null when the sun is below the horizon (no shadow to cast). Uses the
// rotated footprint's actual corners (§2.2 `corners`), not an axis-aligned square.
export function shadowPolygon(caster: ShadowCaster, sun: SunPos, northBearingOfY: number): Vec2[] | null {
  if (sun.altitude <= 0) return null;
  const corners = obbCorners(caster.obb);
  const L = caster.height / Math.tan(sun.altitude);
  const b = ((sun.bearing - northBearingOfY) * Math.PI) / 180;
  const dx = -Math.sin(b);
  const dy = -Math.cos(b);
  const shifted = corners.map((p) => ({ x: p.x + L * dx, y: p.y + L * dy }));
  return convexHull([...corners, ...shifted]);
}

// §3.7 "Shaded fraction," for one instant. regionCells are world-space cell centres of a void's
// region. Skips casters whose shadow bbox misses the void bbox.
export function shadedFractionAt(regionCells: Vec2[], regionBbox: { min: Vec2; max: Vec2 }, casters: ShadowCaster[], sun: SunPos, northBearingOfY: number): number {
  if (sun.altitude <= 0 || regionCells.length === 0) return 0;

  const shadows: Vec2[][] = [];
  for (const caster of casters) {
    const poly = shadowPolygon(caster, sun, northBearingOfY);
    if (!poly) continue;
    const bb = polyBbox(poly);
    if (bb.max.x < regionBbox.min.x || bb.min.x > regionBbox.max.x || bb.max.y < regionBbox.min.y || bb.min.y > regionBbox.max.y) continue;
    shadows.push(poly);
  }
  if (shadows.length === 0) return 0;

  let shaded = 0;
  for (const c of regionCells) {
    if (shadows.some((poly) => pointInConvexPolygon(c, poly))) shaded++;
  }
  return shaded / regionCells.length;
}

// §3.7 full-day integration + report-time readout + windows.
export function computeShade(regionCells: Vec2[], regionBbox: { min: Vec2; max: Vec2 }, casters: ShadowCaster[], sunParams: SunParams, northBearingOfY: number): ShadeResult {
  const { lat, lon, utcOffsetHours, date, sampleMinutes, reportTimes, middayTime, shadeThreshold } = sunParams;
  const [y, mo, d] = date.split('-').map(Number) as [number, number, number];
  const noonUtc = new Date(Date.UTC(y, mo - 1, d, 12, 0));
  const times = SunCalc.getTimes(noonUtc, lat, lon);
  if (!times.sunrise || !times.sunset) {
    throw new Error(`sun.ts: no sunrise/sunset for lat=${lat}, lon=${lon}, date=${date} (polar day/night?)`);
  }
  const sunrise = times.sunrise;
  const sunset = times.sunset;

  const fractionAt = (instant: Date): number => {
    const sun = sunPosition(instant, lat, lon);
    return shadedFractionAt(regionCells, regionBbox, casters, sun, northBearingOfY);
  };

  const samples: { minutesFromMidnight: number; fraction: number }[] = [];
  const dtHours = sampleMinutes / 60;
  const stepMs = sampleMinutes * 60_000;
  let shadedHours = 0;
  let hoursAbove = 0;

  for (let t = sunrise.getTime(); t <= sunset.getTime(); t += stepMs) {
    const instant = new Date(t);
    const fraction = fractionAt(instant);
    samples.push({ minutesFromMidnight: localMinutesOfDay(instant, utcOffsetHours), fraction });
    shadedHours += fraction * dtHours;
    if (fraction >= shadeThreshold) hoursAbove += dtHours;
  }

  const atReportTimes: Record<string, number> = {};
  const namedTimes = [...new Set([...reportTimes, middayTime])];
  for (const clock of namedTimes) {
    const { hh, mm } = parseClock(clock);
    const instant = buildDate(date, hh, mm, utcOffsetHours);
    atReportTimes[clock] = fractionAt(instant);
  }

  const windows: { from: string; to: string }[] = [];
  let runStart: number | null = null;
  for (let i = 0; i < samples.length; i++) {
    const above = samples[i]!.fraction >= shadeThreshold;
    if (above && runStart === null) runStart = i;
    const endOfRun = !above || i === samples.length - 1;
    if (runStart !== null && endOfRun) {
      const lastIdx = above ? i : i - 1;
      windows.push({ from: formatClock(samples[runStart]!.minutesFromMidnight), to: formatClock(samples[lastIdx]!.minutesFromMidnight + sampleMinutes) });
      runStart = null;
    }
  }

  const daylightHours = (sunset.getTime() - sunrise.getTime()) / 3_600_000;

  return { samples, daylightHours, shadedHours, hoursAbove, atReportTimes, windows };
}
