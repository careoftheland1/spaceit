// §2.1 Palette (constant). Three tiers on a 4 ft module; areas in 1:2:4 ratio. Not a parameter —
// overrides are per-volume annotations (footprintOverride).
import type { Footprint } from './params.js';

function fp(
  id: string,
  tier: Footprint['tier'],
  w: number,
  d: number,
  flags: Footprint['flags'],
  isDefault: boolean,
): Footprint {
  return {
    id,
    tier,
    shape: w / d < 1.3 ? 'square' : 'bar',
    w,
    d,
    area: w * d,
    span: Math.min(w, d),
    attachFaces: [0, 1, 2, 3],
    flags,
    default: isDefault,
  };
}

export const PALETTE: Footprint[] = [
  fp('10x10', 'service', 10, 10, [], true),
  fp('12x8', 'service', 12, 8, [], true),
  fp('16x6', 'service', 16, 6, ['gallery'], false),
  fp('14x14', 'habitable', 14, 14, [], true),
  fp('16x12', 'habitable', 16, 12, [], true),
  fp('20x10', 'habitable', 20, 10, [], false),
  fp('24x8', 'habitable', 24, 8, [], false),
  fp('24x16', 'primary', 24, 16, [], true),
  fp('20x20', 'primary', 20, 20, ['span_exceeds_16'], true),
  fp('28x14', 'primary', 28, 14, [], false),
  fp('32x12', 'primary', 32, 12, [], false),
];

// Smallest meaningful pocket = half the smallest *square's* edge, not a free-standing constant.
// Squares are the room-shaped, corner-making volumes (R11: "squares present corners; bars present
// walls"); a bar's short edge is a wall thickness, not a room scale, so it's excluded here even
// though it's numerically smaller (16x6). The smallest square is 10x10 (service), giving 5 ft: a
// pocket narrower than that can't fit even the tightest room-shaped palette member, so it isn't
// room-scale by the palette's own logic.
export const MIN_COURT_RADIUS = Math.min(...PALETTE.filter((f) => f.shape === 'square').map((f) => f.span)) / 2;

export function footprintById(id: string): Footprint {
  const f = PALETTE.find((p) => p.id === id);
  if (!f) throw new Error(`palette.ts: unknown footprint id "${id}"`);
  return f;
}

// The seed is the one volume the palette-as-constant guarantee (R2) doesn't need to bind: it's
// depth 0 by construction (always tier 'primary'), it has no parent to reattach against, and it
// never enters the tier-substitution ladder or `footprintsOf()` candidate search that every other
// placement draws from — those are what actually depend on the palette being a fixed, known set.
// So a designer's real starting volume — whatever size it actually is, not the nearest palette
// entry — can be taken directly here without the rest of the generator ever seeing a footprint it
// didn't expect. Accepts an existing palette id ("24x16") or a literal "WxD" in feet ("18x22"),
// computing shape/area/span/span_exceeds_16 exactly as `fp()` does for the constant entries above,
// so a custom seed is indistinguishable downstream from a palette one — same fields, same rules.
export function resolveSeedFootprint(spec: string): Footprint {
  const known = PALETTE.find((p) => p.id === spec);
  if (known) return known;
  const match = /^(\d+(?:\.\d+)?)\s*x\s*(\d+(?:\.\d+)?)$/i.exec(spec.trim());
  if (!match) throw new Error(`resolveSeedFootprint: "${spec}" is neither a palette id nor a "WxD" size (e.g. "18x22")`);
  const w = Number(match[1]);
  const d = Number(match[2]);
  if (w <= 0 || d <= 0) throw new Error(`resolveSeedFootprint: "${spec}" must have positive dimensions`);
  const flags: Footprint['flags'] = Math.min(w, d) > 16 ? ['span_exceeds_16'] : [];
  return fp(spec, 'primary', w, d, flags, false);
}

export function footprintsOf(tier: Footprint['tier'], shape: Footprint['shape']): Footprint[] {
  return PALETTE.filter((p) => p.tier === tier && p.shape === shape);
}

export function defaultFootprintOf(tier: Footprint['tier'], shape: Footprint['shape']): Footprint {
  const f = PALETTE.find((p) => p.tier === tier && p.shape === shape && p.default);
  if (!f) throw new Error(`palette.ts: no default ${shape} for tier "${tier}"`);
  return f;
}
