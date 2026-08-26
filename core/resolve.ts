// §2.8 State resolution and substitution. Precedence: (1) pinned annotation, applied verbatim — a
// conflicting pinned 'full' keeps full and is flagged `conflict_overridden`; (2) site-mode
// auto-resolution: a volume conflicting with an obstacle or the boundary is substituted one tier
// down at the same attachment and re-tested, cascading primary -> habitable -> service; a service
// volume in conflict has nowhere to go and is omitted, flagged `cannot_scale_service`; (3)
// otherwise 'full'. Because the field is one consistent set, changing a state (or attaching a site
// to an already-generated field) re-evaluates and never regenerates — T0.3 holds on the field
// itself; only which of it counts as "built" changes.
//
// Mutates the slot in place (`state`, `stateSource`, `built`, `builtFootprint`, `builtHeight`,
// `flags`) rather than returning a record: callers already hold the field as `Record<string, Slot>`
// and re-resolve per slot as annotations or the site change, without re-running generation.
import type { Annotation, Slot } from './accrete.js';
import { place, stepDown } from './accrete.js';
import { distToObstacle, insideBoundary } from './geom.js';
import { defaultFootprintOf, footprintById } from './palette.js';
import { heightFor } from './height.js';
import { DEFAULT_PARAMS, type OBB, type Params, type Site } from './params.js';

function annotationFor(slotId: string, annotations: Annotation[]): Annotation | undefined {
  return annotations.find((a) => 'slotId' in a.bind && a.bind.slotId === slotId && a.pinned);
}

function conflictsWithSite(obb: OBB, site: Site): boolean {
  if (site.boundary && !insideBoundary(obb, site.boundary)) return true;
  return site.obstacles.some((o) => distToObstacle(obb, o) < o.clearance);
}

// 'scaled' (§2.8): substitute in place at the same attachment — same parent face, lateral, gap and
// relAngle, only the footprint shrinks. `footprintOverride` picks the substitute directly;
// otherwise falls back to the tier-ladder's one-step-down default of the same shape. A seed (no
// parent/attach) or a caller without the field's other slots can't be re-placed, so it falls back
// to 'full'.
function applyScaled(slot: Slot, allSlots: Record<string, Slot> | undefined, pin: Annotation, heightByTier: Params['heightByTier']): void {
  if (!slot.parentId || !slot.attach || !allSlots) {
    slot.state = 'full';
    slot.stateSource = 'user';
    slot.built = slot.obb;
    slot.builtFootprint = slot.footprint;
    slot.builtHeight = slot.height;
    return;
  }
  if (!pin.footprintOverride && slot.tier === 'service') {
    slot.state = 'omitted';
    slot.stateSource = 'user';
    slot.built = null;
    slot.builtFootprint = null;
    slot.builtHeight = null;
    if (!slot.flags.includes('cannot_scale_service')) slot.flags.push('cannot_scale_service');
    return;
  }
  const fp = pin.footprintOverride ? footprintById(pin.footprintOverride) : defaultFootprintOf(stepDown(slot.tier), slot.shape);
  const parent = allSlots[slot.parentId]!;
  const { obb } = place(parent.obb, slot.attach.parentFace, fp.w, fp.d, slot.attach.ownFace, slot.attach.lateral, slot.attach.gap, slot.attach.relAngle);
  slot.state = 'scaled';
  slot.stateSource = 'user';
  slot.built = obb;
  slot.builtFootprint = fp.id;
  // The substitute's tier (fp.tier) may differ from slot.tier (stepped down, or a direct
  // footprintOverride of any tier) — height is re-derived for whichever tier is actually built,
  // not inherited from the as-generated slot.height.
  slot.builtHeight = heightFor(fp.tier, obb.angle, heightByTier);
}

function applyPinned(slot: Slot, allSlots: Record<string, Slot> | undefined, pin: Annotation, site: Site | undefined, heightByTier: Params['heightByTier']): void {
  if (pin.state === 'full') {
    if (site && conflictsWithSite(slot.obb, site) && !slot.flags.includes('conflict_overridden')) {
      slot.flags.push('conflict_overridden');
    }
    slot.state = 'full';
    slot.stateSource = 'user';
    slot.built = slot.obb;
    slot.builtFootprint = slot.footprint;
    slot.builtHeight = slot.height;
    return;
  }
  if (pin.state === 'deferred' || pin.state === 'omitted') {
    slot.state = pin.state;
    slot.stateSource = 'user';
    slot.built = null;
    slot.builtFootprint = null;
    slot.builtHeight = null;
    return;
  }
  applyScaled(slot, allSlots, pin, heightByTier);
}

// §2.8 precedence #2: cascade one tier down at a time, re-testing the substitute's conflict at
// each step, until it clears or there's nowhere left to go (service -> omitted).
function autoResolveConflict(slot: Slot, allSlots: Record<string, Slot> | undefined, site: Site, heightByTier: Params['heightByTier']): void {
  if (!slot.parentId || !slot.attach || !allSlots) {
    slot.state = 'full';
    slot.stateSource = 'default';
    slot.built = slot.obb;
    slot.builtFootprint = slot.footprint;
    slot.builtHeight = slot.height;
    return;
  }
  const parent = allSlots[slot.parentId]!;
  let tier = slot.tier;
  for (;;) {
    if (tier === 'service') {
      slot.state = 'omitted';
      slot.stateSource = 'auto';
      slot.built = null;
      slot.builtFootprint = null;
      slot.builtHeight = null;
      if (!slot.flags.includes('cannot_scale_service')) slot.flags.push('cannot_scale_service');
      return;
    }
    tier = stepDown(tier);
    const fp = defaultFootprintOf(tier, slot.shape);
    const { obb } = place(parent.obb, slot.attach.parentFace, fp.w, fp.d, slot.attach.ownFace, slot.attach.lateral, slot.attach.gap, slot.attach.relAngle);
    if (!conflictsWithSite(obb, site)) {
      slot.state = 'scaled';
      slot.stateSource = 'auto';
      slot.built = obb;
      slot.builtFootprint = fp.id;
      slot.builtHeight = heightFor(fp.tier, obb.angle, heightByTier);
      return;
    }
  }
}

export function resolveState(slot: Slot, annotations: Annotation[], allSlots?: Record<string, Slot>, site?: Site, heightByTier: Params['heightByTier'] = DEFAULT_PARAMS.heightByTier): void {
  const pin = annotationFor(slot.id, annotations);
  if (pin) {
    applyPinned(slot, allSlots, pin, site, heightByTier);
    return;
  }
  if (site && conflictsWithSite(slot.obb, site)) {
    autoResolveConflict(slot, allSlots, site, heightByTier);
    return;
  }
  slot.state = 'full';
  slot.stateSource = 'default';
  slot.built = slot.obb;
  slot.builtFootprint = slot.footprint;
  slot.builtHeight = slot.height;
}

// The as-built geometry: only 'full'/'scaled' slots contribute to the raster (R6 — the field stays
// the complete latent set; states select what's built from it).
export function builtObbsOf(slots: Record<string, Slot>, order: string[]): OBB[] {
  return order.map((id) => slots[id]!.built).filter((obb): obb is OBB => obb !== null);
}

// Parallel to builtObbsOf, same order and filter, for callers (evaluateVoids) that need each built
// volume's own height alongside its geometry.
export function builtHeightsOf(slots: Record<string, Slot>, order: string[]): number[] {
  return order.map((id) => slots[id]!).filter((s) => s.built !== null).map((s) => s.builtHeight!);
}
