// §1.10 Summary. Single-parcel scope for now (no development level, §7 step 6) — `byLevel.development`
// is always 0 until that lands.
import type { Slot } from './accrete.js';
import type { OBB, Tier } from './params.js';
import type { OccupancyType, Void } from './voids.js';

export interface Summary {
  volumeCount: { field: number; built: number; byTier: Record<Tier, number> };
  wallLength: number;
  footprintArea: number;
  envelope: { obb: OBB; area: number };
  spanFlags: number;
  voids: { courts: number; throats: number; byLevel: Record<'parcel' | 'development', number> };
  types: Record<OccupancyType, number>;
  enclosure: { mean: number; min: number; max: number };
  angleSpreadDeg: number;
}

export function angleSpreadDeg(angles: number[]): number {
  if (angles.length === 0) return 0;
  const mod90 = angles.map((a) => ((a % 90) + 90) % 90);
  const mean = mod90.reduce((a, b) => a + b, 0) / mod90.length;
  const variance = mod90.reduce((a, b) => a + (b - mean) ** 2, 0) / mod90.length;
  return Math.sqrt(variance);
}

export function summarize(slots: Record<string, Slot>, order: string[], voids: Void[]): Summary {
  const list = order.map((id) => slots[id]!);
  const built = list; // every slot is `full` until resolve.ts (§7 step 4) lands

  const byTier: Record<Tier, number> = { primary: 0, habitable: 0, service: 0 };
  let wallLength = 0;
  let footprintArea = 0;
  let spanFlags = 0;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const s of built) {
    byTier[s.tier]++;
    wallLength += 2 * (s.obb.w + s.obb.d);
    footprintArea += s.obb.w * s.obb.d;
    if (s.flags.includes('span_exceeds_16')) spanFlags++;
    const hw = s.obb.w / 2;
    const hd = s.obb.d / 2;
    const rad = (s.obb.angle * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    for (const [lx, ly] of [
      [hw, hd],
      [hw, -hd],
      [-hw, hd],
      [-hw, -hd],
    ] as [number, number][]) {
      const x = s.obb.c.x + lx * cos - ly * sin;
      const y = s.obb.c.y + lx * sin + ly * cos;
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
  }

  const envelopeObb: OBB = { c: { x: (minX + maxX) / 2, y: (minY + maxY) / 2 }, w: maxX - minX, d: maxY - minY, angle: 0 };

  const courts = voids.filter((v) => v.kind === 'court');
  const throats = voids.filter((v) => v.kind === 'throat');
  const types: Record<OccupancyType, number> = { passage: 0, seat: 0, gather: 0, yard: 0, none: 0 };
  for (const v of voids) types[v.type]++;

  const courtHits = courts.map((v) => v.enclosure.hitFraction);
  const enclosure = courtHits.length > 0 ? { mean: courtHits.reduce((a, b) => a + b, 0) / courtHits.length, min: Math.min(...courtHits), max: Math.max(...courtHits) } : { mean: 0, min: 0, max: 0 };

  return {
    volumeCount: { field: list.length, built: built.length, byTier },
    wallLength,
    footprintArea,
    envelope: { obb: envelopeObb, area: envelopeObb.w * envelopeObb.d },
    spanFlags,
    voids: { courts: courts.length, throats: throats.length, byLevel: { parcel: courts.length + throats.length, development: 0 } },
    types,
    enclosure,
    angleSpreadDeg: angleSpreadDeg(built.map((s) => s.obb.angle)),
  };
}
