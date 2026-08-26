// §8 item 5 resolved: height is derived per volume from tier (a range) and sun (where in that
// range), computed once after a volume's position and angle are fixed — never during placement.
// This is deliberately not a third solved dimension alongside rotation (§2.4): rotation is "the
// enclosure mechanism" (R3) by design, and extending the placement search with a height axis would
// mean height could start moving positions and angles too, the exact "another free dial" failure
// mode §8 item 1 warns about for the seed. Height here only ever reads a volume's own already-solved
// angle; it never feeds back into placement.
import type { Params, Tier } from './params.js';

// The same low-sun arc §2.4's ray weighting and §3.6's lowSunBlocked already use (240-300 deg,
// WSW-WNW at this latitude) — not a new constant. A wall whose outward face points into that arc is
// the one under most pressure from harsh, low, hard-to-shade afternoon sun; building it taller (top
// of its tier's range) blocks more of it, the same physical fact §3.7's shadow formula already
// models. A wall with no face in that arc has no such pressure and takes the tier's midpoint.
const LOW_SUN_MIN = 240;
const LOW_SUN_MAX = 300;

function normalizeDeg(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

function facesLowSunArc(angleDeg: number): boolean {
  // A rectangular footprint's four outward face normals, angleDeg apart by construction.
  for (let i = 0; i < 4; i++) {
    const bearing = normalizeDeg(angleDeg + i * 90);
    if (bearing >= LOW_SUN_MIN && bearing <= LOW_SUN_MAX) return true;
  }
  return false;
}

export function heightFor(tier: Tier, angleDeg: number, heightByTier: Params['heightByTier']): number {
  const { min, max } = heightByTier[tier];
  return facesLowSunArc(angleDeg) ? max : (min + max) / 2;
}
