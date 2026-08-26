// §3.9 Summary — per-scale differentiation verdict (§3.8, R4). Kept separate from
// core/lattice.ts's Summary (envelope/unit/wall counts) so the generator stays untouched; this
// operates on the Void[] that voids.ts produces.
import { SCALE_NAMES, type ScaleName } from './params.js';
import type { OccupancyType, VoidRecord } from './voids.js';

export interface ScaleSummary {
  scale: number;
  name: ScaleName;
  voidCount: number;
  types: Partial<Record<OccupancyType, number>>;
  distinctTypes: number;
  spread: { W: number; HW: number; shadedHours: number };
  verdict: 'differentiated' | 'decorative' | 'undefined';
}

export interface VoidsSummary {
  voidCount: number;
  byScale: ScaleSummary[];
  decorativeWithinScale: boolean;
  distinctTypes: number; // informational only — across all voids, includes the free between-scale difference (§3.8)
}

function spreadRatio(values: number[]): number {
  const present = values.filter((v) => v > 0);
  if (present.length === 0) return 1;
  const max = Math.max(...present);
  const min = Math.min(...present);
  return min > 0 ? max / min : 1;
}

export function summarizeVoids(voids: VoidRecord[]): VoidsSummary {
  const byScaleMap = new Map<number, VoidRecord[]>();
  for (const v of voids) {
    if (v.type === 'none') continue;
    const arr = byScaleMap.get(v.scale) ?? [];
    arr.push(v);
    byScaleMap.set(v.scale, arr);
  }

  const byScale: ScaleSummary[] = [...byScaleMap.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([scale, vs]) => {
      const types: Partial<Record<OccupancyType, number>> = {};
      for (const v of vs) types[v.type] = (types[v.type] ?? 0) + 1;
      const distinctTypes = Object.keys(types).length;
      const verdict: ScaleSummary['verdict'] = vs.length < 2 ? 'undefined' : distinctTypes === 1 ? 'decorative' : 'differentiated';
      return {
        scale,
        name: SCALE_NAMES[scale]!,
        voidCount: vs.length,
        types,
        distinctTypes,
        spread: {
          W: spreadRatio(vs.map((v) => v.W)),
          HW: spreadRatio(vs.map((v) => v.HW)),
          shadedHours: spreadRatio(vs.map((v) => v.shade.shadedHours)),
        },
        verdict,
      };
    });

  const allTypes = new Set(voids.filter((v) => v.type !== 'none').map((v) => v.type));

  return {
    voidCount: voids.filter((v) => v.type !== 'none').length,
    byScale,
    decorativeWithinScale: byScale.some((s) => s.verdict === 'decorative'),
    distinctTypes: allTypes.size,
  };
}
