# Compound Lattice — v2 Build Specification (rev 2.0)

**Status:** implementation spec for a working prototype. Rev 2 replaces the ring generator with accretive placement of rotated volumes from a fixed palette. Raster, boundary/W/H/porosity, shade, wind, occupancy typing, slot states, the obstacle model, paper/site modes, the pure-core stack and `render.json` carry over from rev 1.3; the generator, the gradient, the enclosure reading and the gates do not.
**Owner of intent:** Koku (earthen builder). **Written:** 2026-08-25.
**Read order for an implementing agent:** §0.4 (Gate 0) → §1 → §2 → §3 → §7. Sections 4–6 and 8 are reference.

Notation: **feet throughout** (the palette is on a 4 ft module; rev 1.3 was in metres — every threshold below has been re-expressed). Angles in degrees; compass bearings clockwise from north (0 = N, 90 = E). A **volume** is one palette footprint placed at a centre and an angle. A **parcel** is a composition of volumes for one family; a **development** is a composition of parcels. **Level** ∈ {volume, parcel, development}. A **court** is an open region enclosed by sightline, not by topology (§3.6). A **breezeway** is a gap between volumes that admits air and blocks sightlines by cornering. **Tier** ∈ {service, habitable, primary} is a class of use carried by every footprint.

---

## 0. What this is, and where the spec pushes back

### 0.1 The tool in one paragraph

A browser tool that grows a family parcel by accretion: starting from one principal volume at the entry, it attaches volumes from a fixed palette to the faces of existing volumes across gaps, chaining and branching, never overlapping. Each volume's rotation is solved — never dialled — against its neighbours, the sun and the wind, and the same solve is what produces enclosure: rotated squares present corners into gaps, so courts form in the pockets between volumes, sightlines are blocked, and air still passes. The generator emits more volumes than anyone would build; the user takes a subset. Every court is evaluated live — sightline enclosure, porosity, width, shade over the day, wind — and typed by what a person could do in it. The same accretion grammar composes parcels into a development. The tool's value is a person watching a field of proposed volumes and choosing which to build, with the consequence of each choice reported beside it.

### 0.2 Attribution — use this language in any About text, README, or client deck

- The idea of nested composition is borrowed from Ron Eglash, *African Fractals: Modern Computing and Indigenous Design* (1999), the chapter on architecture. Eglash's two central examples are **Ba-ila**, an Ila settlement in southern Zambia (analysed from early-20th-century ethnographic documentation), and **Mokoulek**, a Mofou settlement in the Mandara Mountains of Far North Cameroon. Neither is West African.
- **What is borrowed is nested composition: the rule that composes volumes into a parcel is the rule that composes parcels into a development. What is not borrowed is size self-similarity.** Rooms do not shrink at deeper levels; a room is the same size at every level of a project, drawn from one fixed palette. The recursion is in the grammar, not in a ratio. Say this plainly wherever Eglash is cited, because the fractal reading is usually taken to mean the latter.
- Koku's own reference points are West African compound-courtyard traditions, and the specific configurations this tool reproduces — separated squares, each individually rotated, placed by adjacency, with courts in the pockets between — come from Koku's own built and observed work, not from Ba-ila, which is one instance of a ring and is not the general rule here. Name the West African references specifically in the About text once chosen; do not let "African" stand in for a region.
- Eglash's fractal reading of these settlements is influential and contested. Critiques include that recursive structure is identified after the fact by the analyst, that the examples are selected, and that the builders' own design reasoning is not established by the geometry. The tool takes a position on none of that. It borrows a **compositional move** as a **design vocabulary the designer is choosing**, not as a natural law and not as an ethnographic claim about how anyone else builds.
- In the source cases the gradient encodes seniority and kinship. That is **explicitly not borrowed**. The tool's axis is public → domestic → intimate (alternate readings: serviced → unserviced, loud → quiet).

Suggested one-line credit: *"Nested-composition vocabulary chosen by the designer, informed by a reading of settlement patterns (Ba-ila, Zambia; Mokoulek, Cameroon) described in Eglash 1999. Volumes do not scale between levels; only the composition rule repeats. The social gradients the source settlements encode are not represented here."*

### 0.3 Decisions and pushback

**R1. Placement is accretive; there are no rings, frames, nominal courts or slots-per-side.** A volume attaches to a free face of an existing volume across a gap. Chains meander and branch. Non-overlap and minimum separation are tested with a separating-axis test inside the placement loop, against every volume already in the field and every obstacle.

**R2. Size does not recurse; tier is a class of use.** One palette (§2.1): three tiers on a 4 ft module, each carrying a near-square (a corner-maker) and bars (wall segments). `service` volumes are stores, outhouses and sleeping alcoves — at ~20 in wall thickness a 10 × 10 has ~45 ft² inside — and the generator uses that: service volumes take the awkward angles and branch ends that need cornering but not occupying. The tier ladder is also the substitution ladder (§2.8).

**R3. Rotation is derived, never dialled, and it is the enclosure mechanism.** Each volume's angle is solved by an objective (§2.4) over three terms — sightline enclosure of the developing pockets, solar aspect of the volume itself, and wind — subject to non-overlap and gap bounds. There is no rotation slider and no random number: the generator is deterministic given its parameters, and irregularity comes from every volume having a different neighbourhood. **The ranking of the three terms is a proposal, not a finding** (§0.5, §8). The spec's position: bars carry the solar and wind terms because they have a long axis and act as court walls; near-squares carry the cornering term because their solar preference is flat. This is what the palette's square-and-bar-per-tier structure is for.

**R4. Enclosure is a sightline continuum, not a topology.** From sample points inside a court, rays are swept; the fraction that strike a mass before escaping and the largest angular gap are the primary enclosure reading (§3.6). H/W is secondary. Porosity is promoted to a primary reading because a breezeway is a produced consequence of rotation, not a leftover gap. Nothing needs to close, and the generator never tries to close anything: the objective rewards blocked rays, and a rough enclosure emerges because that is what blocks rays.

**R5. Void extraction is geometric.** Rasterise, close, flood-fill from outside, take enclosed components, then split courts from throats with a distance-transform watershed (§3.3). The lattice-seeded method needed nominal courts that no longer exist. Width is the diameter of the largest inscribed circle (rotation-invariant, free from the distance transform already computed), with the largest inscribed axis-aligned square kept as detail.

**R6. Oversupply is the interaction.** `candidateCount` volumes are generated as one mutually consistent field — no two overlap — so any subset is buildable. The four states (`full` / `scaled` / `deferred` / `omitted`) are the primary interaction: the tool proposes, the person takes. Changing a state re-evaluates; it never regenerates.

**R7. The gradient is chain distance from the entry.** Hops along the accretion tree from the seed volume; branches inherit their parent's count. Positional on the latent field, so omission changes nothing about any other volume's depth. Bands public / domestic / intimate by hop thresholds.

**R8. Tier follows the gradient by default, with per-volume override.** Public end → primary, middle → habitable, intimate end and branches → service (§2.6). This makes tier do generative work with no dial and is the closest surviving analogue to Eglash's contribution. The alternative — tier follows program, assigned by the user — is posed to Koku in §8 and is available now as the override.

**R9. Same grammar at two levels, with one honest exception.** Parcels are composed by the same accretion loop, gradient and states. **Rotation is not re-solved at the development level**: rotating a composed parcel would undo every volume's solved angle, so parcels are placed at angle 0 as envelopes first, and each parcel's volumes are then generated inside its envelope with the neighbouring parcels as obstacles (§2.9). **What the development does solve per parcel is a continuous entry bearing** — the actual approach direction from the lane, not one of four envelope faces — and that bearing sets the parcel's seed face, first court target and gradient axis, so the composition inside an axis-aligned envelope is not axis-aligned. That is where the levels constrain each other: the development decides which parcels are interior and from what direction each is entered; the parcel's own composition must then produce its light and air. The order is envelope-first, fill-second; it is one generator with rotation frozen for the outer call. **The development level has no orientation logic of its own** — envelopes tile axis-aligned — and whether continuous entry bearings are enough to keep the development from reading as a grid is an empirical question answered at Gate 6, not a resolved design (§8 item 9).

**R10. The differentiation machinery is retired.** Within-level identity was an artefact of the ring. With per-volume rotation no two courts are alike by construction; the surviving question is whether the *field* is varied, and that is a gate (T0.4), not a headline. Per-level type histograms are kept as information.

**R11. Standing items.** Height is not in the palette; one `wallHeight` (10 ft) applies to every volume (§8). Squares present corners; bars present walls; both are square-cornered footprints and the sightline reading depends on that. "Shaded hours" is not "occupiable," so shade is reported at named clock times and plotted.

### 0.4 Gate 0 — the acceptance test, implemented before anything else

Automated invariants plus one recorded human sign-off. All tests run against the pure core (§6.3) via Vitest. **Gate 0a passes before the rotation objective is written; Gate 0b passes before anything after it.**

| ID | Test | Method |
|---|---|---|
| T0.1 | **Identity.** `generate({candidateCount: 1})` yields one volume — the seed footprint at the origin, angle solved against sun and wind alone, state `full` — and zero voids. Four walls, complete on its own. | automated |
| T0.2 | **Field validity.** At every tested configuration, for every pair of volumes in the field: no overlap (SAT), and separation between attached pairs within `[gap.min, gap.max]`; every volume's footprint is a palette entry unchanged in size; every volume except the seed has exactly one parent whose face it is attached to. | automated |
| T0.3 | **Determinism.** Two calls with identical params, annotations and site produce identical fields (centre, angle, footprint, parent) to 1e-9. There is no random number in the generator. | automated |
| T0.4 | **No grid.** At defaults (10 candidates): the angles of the field, taken mod 90°, have a standard deviation ≥ 12°; no attached pair is within 5° of parallel (mod 90°); no two volumes share an angle within 1° unless both are bars on the solar plateau (§2.4) — and at most half the field may be. If this fails the objective is producing a grid and R3 is not being met. | automated |
| T0.5 | **Gradient survives omission.** Omitting any subset of volumes leaves every remaining volume's `chainDepth`, `band` and tier unchanged. | automated |
| T0.6 | **Subset validity.** Any subset of the field, rendered as built, passes T0.2's overlap and separation checks (trivially, because the field does; the test exists so a later change cannot break it). | automated |
| T0.7 | **Visual sign-off.** `cli/acceptance.ts` renders the default parcel at 1, 4 and 10 candidates, same scale, side by side, with each volume's angle and tier labelled, to `tests/fixtures/acceptance.svg`. Koku approves; the file becomes the snapshot fixture; any later generator change that alters it fails CI until re-approved. | human, recorded |

Gate 0a = T0.1–T0.3 + T0.5 + T0.6 with the rotation objective stubbed to angle 0 (the field will be a grid; that is expected at 0a). Gate 0b = T0.4 + T0.7 with the objective live.

### 0.5 Where the brief is underspecified, and what this spec chose

Stated here so the choices are visible, not buried in the algorithm:

1. **The rotation objective needs something to enclose before the first pocket exists.** Two volumes never block a sightline between them (a separating line always passes through the gap between two convex bodies); cornered enclosure is a property of three or more. The spec seeds one court target on the far side of the seed volume from the entry (§2.5), so the chain has a reason to curl from the second placement; later pockets come from the distance transform of the actual field. Whether the seed court is "designing the court in" is argued in §8 item 1.
2. **Enclosure maximised around one point re-invents the ring.** The objective's enclosure term saturates at `enclosureTarget` per pocket so that once a court is cornered-enclosed, the next volume gains more by starting another pocket. Without saturation the greedy optimum is a rough ring.
3. **The solar term is a global attractor** — every bar wants its long axis E–W — which fights "every volume gets a different angle." The term is a plateau (zero cost within ±`solarTolerance`), so bars vary inside the band under the neighbour term. T0.4's parallel-bar allowance is the budget for this.
4. **Wind has a volume-level and a court-level meaning.** Volume-level: how the mass meets the wind (corner or face). Court-level: which rays from the court toward the wind are blocked. The spec computes both and ranks court-level higher, because the brief's stated goal is courts where wind is slowed and air still passes. Weights are guesses (§4).
5. **Attachment offsets and which face to attach to are chosen by the objective, not by dice.** The candidate set per placement is the product of (parent face × own face × lateral offset × gap × angle), scored; best wins. This is what makes T0.3 hold.
6. **The palette is designed for flush meeting on a shared edge; the placement rule forbids touching.** One of these is redundant in v2. The spec generates gaps only; shared-wall contact is available as an explicit annotation (`gap: 0`) and is not generated (§8).
7. **The development level's parcel envelope is derived, not given.** A square of side `√(packingFactor · Σ default-parcel footprint area)` on the 4 ft module (§2.9). The brief gives no parcel palette; this is a placeholder to be replaced by measured parcels.
8. **The one dial that authors geometry is `courtSeedModules`.** It is expressed in 4 ft modules so it moves with the palette, and Gate 0b includes a sweep that tests whether court count and first-court width track it linearly — if they do, the dial is drawing the layout and R3 is being met by hand (§8 item 1).
9. **Which objective term drove a placement is recorded, not inferred.** For every accepted volume the generator re-runs the argmax with each weight zeroed and records the terms whose removal changes the winner (`Slot.score.decisive`). Gate 0b prints this per volume, so the ranking of court-level over volume-level wind — the least certain ranking in the spec — can be seen acting rather than assumed (§8 item 2).

---

## 1. Data model

TypeScript types because the recommended stack is TypeScript (§6); the model is language-neutral. Fields are required unless marked `?`.

### 1.1 Primitives

```ts
type Tier = 'service' | 'habitable' | 'primary';
type Shape = 'square' | 'bar';
type Level = 'volume' | 'parcel' | 'development';
type SlotState = 'full' | 'scaled' | 'deferred' | 'omitted';
type Band = 'public' | 'domestic' | 'intimate';
type FaceIndex = 0 | 1 | 2 | 3;              // faces in local order: +x, +y, -x, -y before rotation

interface Vec2 { x: number; y: number; }      // site-local feet. +x east, +y north (lattice is not rotated; bearings convert directly)
interface OBB { c: Vec2; w: number; d: number; angle: number; }   // w along local x, d along local y; angle CCW from +x, degrees
interface Face { owner: string; index: FaceIndex; a: Vec2; b: Vec2; normal: Vec2; length: number; }
type Polygon = Vec2[];
```

Compass conversion: bearing `β` → direction vector `(sin β, cos β)`. A footprint's "long axis bearing" is the bearing of its longer local axis after rotation, reduced mod 180.

### 1.2 Palette

```ts
interface Footprint {
  id: string;            // "10x10", "16x24", ...
  tier: Tier; shape: Shape;
  w: number; d: number;  // ft, exterior. w ≥ d by convention; square when w === d or w/d < 1.3
  area: number; span: number;   // span = min(w, d)
  attachFaces: FaceIndex[];     // which faces may be an attaching face: square → all; bar → all, but long and short are scored separately
  flags: ('span_exceeds_16' | 'gallery')[];
  default: boolean;      // the default square or bar of its tier when the tier rule picks a shape
}
```
The palette is a constant (§2.1, Appendix A). It is not a parameter; overrides are per-volume annotations.

### 1.3 Parameters

```ts
interface Params {
  candidateCount: number;                  // volumes generated in the field. Default 10
  seedFootprint: string;                   // default "16x24"
  entryBearing: number;                    // compass bearing the entry is approached FROM. Default 180 (from the south)
  gap: { min: number; max: number };       // separation between attached volumes, ft. Default {4, 12}
  courtSeedModules: number;                // first court target distance from the seed volume's inner face, in 4 ft modules. Default 5 (= 20 ft). Moves with the palette
  bandHops: [number, number];              // chainDepth cut points. Default [2, 5]: 0–1 public, 2–4 domestic, ≥5 intimate
  tierRule: 'gradient' | 'program';        // default 'gradient'. 'program' → every volume takes tier from its annotation, else habitable
  wallHeight: number;                      // ft, one height for all. Default 10
  rotation: {
    angleStep: number;                     // degrees, default 5
    offsets: number;                       // lateral samples per face, default 5
    gapSamples: number;                    // default 3
    weights: { enclosure: number; solar: number; windCourt: number; windVolume: number; chain: number; sprawl: number };
                                           // default {1.0, 0.5, 0.4, 0.2, 0.2, 0.2}
    solarTolerance: number;                // degrees either side of E–W with zero solar cost. Default 20
    enclosureTarget: number;               // pocket hitFraction at which the enclosure term saturates. Default 0.8
    rays: number;                          // per view point, default 72 in the objective; evaluation uses sightline.rays
  };
  sightline: { rays: number; samplePoints: 1 | 5; horizonFactor: number; horizonMin: number };  // default {360, 5, 4, 40}
  extraction: { closingFactor: number; exteriorFactor: number; minCourtRadius: number };        // default {0.5, 1.5, 6}; radii in units of gap.max
  northBearingOfY: number;                 // 0 unless a site says otherwise
  sun: { lat: number; lon: number; utcOffsetHours: number; date: string;
         sampleMinutes: number; reportTimes: string[]; middayTime: string; shadeThreshold: number };
  wind: { bearingFrom: number };
  voidTyping: VoidTypingThresholds;        // §3.10
  development?: { parcelCount: number; laneWidth: number; packingFactor: number; entryBearing: number };   // §2.9. Default {6, 16, 3, 180}
}
```

### 1.4 Volume slot

Every generated volume is a slot. The field is the complete latent set; states select from it.

```ts
interface Slot {
  id: string;                    // "V0" seed, "V1".., placement order. Stable within one generation
  level: 'volume';
  parcelId: string;              // "P0" in a single-parcel run
  index: number;                 // placement order
  parentId: string | null;       // null for the seed
  attach: { parentFace: FaceIndex; ownFace: FaceIndex; lateral: number; gap: number; relAngle: number } | null;
                                 // lateral: offset of ownFace midpoint along parentFace, ft; gap: achieved separation; relAngle: ownFace rotation relative to parentFace, degrees
  footprint: string;             // palette id (nominal)
  tier: Tier; shape: Shape; tierSource: 'rule' | 'override';
  obb: OBB;                      // nominal placement
  built: OBB | null;             // = obb for full; substitute for scaled; null for deferred/omitted
  builtFootprint: string | null;
  state: SlotState; stateSource: 'default' | 'user' | 'auto' | 'inherited';
  annotation: Annotation | null;
  chainDepth: number;            // hops from seed along the accretion tree
  pathLength: number;            // ft, Σ centre-to-centre along the tree (informational)
  branch: boolean;               // parent was not the previously placed volume
  band: Band;
  score: { total: number; enclosure: number; solar: number; windCourt: number; windVolume: number; chain: number; sprawl: number;
           decisive: ('enclosure'|'solar'|'windCourt'|'windVolume'|'chain'|'sprawl')[] };   // decisive: terms whose removal would change which candidate won (§2.4)
  flags: SlotFlag[];
}
type SlotFlag = 'span_exceeds_16' | 'conflict_overridden' | 'cannot_scale_service' | 'solar_plateau' | 'seed';
```

### 1.5 Annotation

```ts
interface Annotation {
  bind: { slotId: string } | { parcelId: string; nearest: Vec2 };   // second form re-binds to the nearest slot centre after regeneration, within gap.max
  state: SlotState;
  reason: { kind: 'preference' | 'obstacle' | 'auto'; obstacleId?: string; note?: string };
  pinned: boolean;
  tierOverride?: Tier; footprintOverride?: string;   // §2.6 override
  gapOverride?: number;                              // 0 permits shared-wall contact (§8)
}
```

### 1.6 Parcel and development

```ts
interface Parcel {
  id: string; level: 'parcel';
  envelope: OBB;                 // angle always 0 (R9)
  entryFace: FaceIndex; entryBearing: number;   // entryBearing is continuous — the approach direction from the lane — not the face normal (§2.9)
  parentId: string | null; chainDepth: number; band: Band; interior: boolean;   // interior: all four envelope faces neighbour another parcel within 2·laneWidth
  volumes: string[];
  state: SlotState; annotation: Annotation | null;
}
interface Development { id: string; level: 'development'; parcels: string[]; entry: Vec2 }
```

### 1.7 Volume (built)

```ts
interface Volume { slotId: string; parcelId: string; obb: OBB; polygon: Polygon; height: number; tier: Tier; shape: Shape; band: Band }
```

### 1.8 Void

Derived (§3), never placed.

```ts
interface Void {
  id: string; level: 'parcel' | 'development';   // parcel court if the region lies within one parcel envelope; else commons
  parcelId?: string;
  region: RasterMask; polygon: Polygon; bbox: { min: Vec2; max: Vec2 };
  area: number;
  W: number;             // diameter of largest inscribed circle, ft (primary)
  Wsquare: number;       // side of largest inscribed axis-aligned square (detail)
  centre: Vec2;          // location of the distance-transform maximum
  H: { mean: number; min: number; max: number };
  HW: number;            // secondary
  boundary: { wallLength: number; openingLength: number; porosity: number };   // porosity is primary
  openings: Opening[];
  enclosure: { hitFraction: number; largestGapDeg: number; meanHitDistance: number; samplePoints: Vec2[];
               windwardBlocked: number; lowSunBlocked: number };              // §3.6 — primary
  wind: { exposure: number; shelteredFraction: number };
  shade: ShadeResult;
  kind: 'court' | 'throat';     // from the watershed (§3.3)
  type: OccupancyType;
  classes: { width: WidthClass; enclosure: EnclosureClass; shade: ShadeClass };
  flags: VoidFlag[];
}
type OccupancyType = 'passage' | 'seat' | 'gather' | 'yard' | 'none';
interface Opening { midpoint: Vec2; length: number; outwardNormal: Vec2; kind: 'breezeway' | 'omitted' | 'deferred' | 'open'; sheltered: boolean }
interface ShadeResult { samples: { minutesFromMidnight: number; fraction: number }[]; daylightHours: number; shadedHours: number; hoursAbove: number; atReportTimes: Record<string, number>; windows: { from: string; to: string }[] }
type VoidFlag = 'leaks' | 'sub_court';
```

### 1.9 Site

Unchanged in structure. Present only in site mode; a paper-mode document plus a `Site` is a site-mode document.

```ts
interface Site {
  origin: { lat: number; lon: number }; northBearingOfY: number;
  boundary?: Polygon;
  obstacles: Obstacle[];
  placement: { tx: number; ty: number };   // where the seed volume (or the development entry) sits on the site. No rotation: angles are solved against the site's compass
}
interface Obstacle { id: string; label: string; kind: 'solid' | 'soft' | 'keepout'; geometry: { polygon: Polygon } | { circle: { c: Vec2; r: number } }; clearance: number; heightHint?: number }
```
At the development level, each parcel's neighbours are passed to that parcel's volume-level generate as `keepout` obstacles (§2.9).

### 1.10 Document

```ts
interface Document {
  version: 2;
  params: Params; annotations: Annotation[]; site?: Site;    // saved
  slots: Record<string, Slot>; parcels: Record<string, Parcel>; development?: Development;
  volumes: Volume[]; voids: Void[]; summary: Summary;          // derived
}
interface Summary {
  volumeCount: { field: number; built: number; byTier: Record<Tier, number> };
  wallLength: number;                 // Σ built perimeters — a count, not a material lens
  footprintArea: number; envelope: { obb: OBB; area: number };
  spanFlags: number;                  // volumes carrying span_exceeds_16
  voids: { courts: number; throats: number; byLevel: Record<'parcel' | 'development', number> };
  types: Record<OccupancyType, number>;                       // information, no verdict
  enclosure: { mean: number; min: number; max: number };      // hitFraction across courts
  angleSpreadDeg: number;                                     // std dev of angles mod 90 — the T0.4 number, shown
}
```

Saved files contain `version, params, annotations, site?`.

---

## 2. Generation algorithm

### 2.1 Palette (constant)

Three tiers on a 4 ft module; areas in 1:2:4 ratio; all dimensions multiples of 4 so any two volumes *can* meet flush on a shared edge (the generator does not generate flush contact — §0.5 item 6). Dimensions are exterior footprints. Short dimensions stay ≤ 16 ft so roofs span without engineered members; 20 × 20 is the sole exception and carries `span_exceeds_16`.

| Tier | id | w × d | area | span | shape | default | note |
|---|---|---|---|---|---|---|---|
| service | `10x10` | 10 × 10 | 100 | 10 | square | ✓ | corner-maker |
| service | `12x8` | 12 × 8 | 96 | 8 | bar | ✓ | shares 12 with habitable |
| service | `16x6` | 16 × 6 | 96 | 6 | bar | | gallery bar, shares 16; `gallery` |
| habitable | `14x14` | 14 × 14 | 196 | 14 | square | ✓ | corner-maker |
| habitable | `16x12` | 16 × 12 | 192 | 12 | bar | ✓ | shares both edges |
| habitable | `20x10` | 20 × 10 | 200 | 10 | bar | | |
| habitable | `24x8` | 24 × 8 | 192 | 8 | bar | | long wall element |
| primary | `16x24` → `24x16` | 24 × 16 | 384 | 16 | bar | ✓ | principal member; shares 16 and 24 |
| primary | `20x20` | 20 × 20 | 400 | 20 | square | ✓ | `span_exceeds_16` — the only primary square |
| primary | `28x14` | 28 × 14 | 392 | 14 | bar | | |
| primary | `32x12` | 32 × 12 | 384 | 12 | bar | | long wall element |

Shape classification: `square` when `w/d < 1.3`, else `bar`. Each tier carries one default square and one default bar; the others are alternates that the objective may try (§2.6) or the user may pin.

### 2.2 Geometry primitives (`core/geom.ts`)

- `corners(obb)`: the four corners CCW; `faces(obb)`: four `Face`s with outward normals, indexed so that face 0 is the local +x face before rotation.
- `overlaps(a, b)`: separating-axis test on the four face normals of the two OBBs. Touching counts as overlapping (strict inequality).
- `separation(a, b)`: minimum distance between two non-overlapping convex quadrilaterals — min over all (vertex of one, edge of other) pairs, both ways. Exact for convex polygons.
- `contains(obb, p)`: transform `p` into local coordinates, compare to half-extents. Used by the rasteriser.
- `distToObstacle(obb, obstacle)`: polygon–polygon separation, or circle: distance from circle centre to OBB minus radius.
- `insideBoundary(obb, polygon)`: all four corners inside.

### 2.3 Accretion loop

```
generateParcel(params, annotations, site?, ctx?) -> { slots, parcel }
  // ctx is supplied by the development level: { envelope, entryBearing, neighbours as keepout obstacles, parcelId }
  field = []
  seed = placeSeed(params, ctx)                        // §2.3.1
  field.push(seed); resolveState(seed)
  prev = seed
  for n = 1 .. candidateCount − 1:
    views = viewPoints(field, params, ctx)             // §2.5
    candidates = []
    for parent in field:                               // every field volume, built or not — the field is one consistent set
      for pf in freeFaces(parent):                     // a face with no child attached and with ≥ gap.min clear in front of it
        depth = parent.chainDepth + 1
        tier  = tierFor(depth, parent, params, pinned overrides)      // §2.6
        for fp in footprintsToTry(tier, n):            // §2.6 — default shape for this placement index, all footprints of that shape in the tier
          for of in attachFaces(fp):
            for lateral in offsets(pf, fp, of):        // params.rotation.offsets samples from −(pf.length + of.length)/2·0.6 to +…, so the child may overhang the parent face
              for g in gapSamples(params.gap):
                for rel in angles(fp):                 // (−45, 45] step angleStep; face symmetry makes this complete for both shapes given `of` is enumerated
                  obb = place(parent, pf, fp, of, lateral, g, rel)   // §2.3.2
                  if !valid(obb, field, site, ctx): continue          // §2.3.3
                  s = score(obb, fp, parent, views, prev, field, params)   // §2.4
                  candidates.push({obb, fp, parent, pf, of, lateral, g, rel, s})
    best = argmax candidates by s.total, ties → lower index in enumeration order (deterministic)
    if none: stop (field cannot grow — report `fieldExhausted`)
    slot = makeSlot(best, n); slot.chainDepth = best.parent.chainDepth + 1; slot.branch = best.parent !== prev
    field.push(slot); resolveState(slot); prev = slot
  return field
```

Candidate count per placement at defaults: ~10 parents × ≤4 faces × ≤2 footprints × ≤2 own faces × 5 offsets × 3 gaps × 18 angles ≈ 40k, most rejected by the validity test before scoring. Scoring casts `rotation.rays` (72) rays from each of ≤ 5 view points against ≤ 11 OBBs: ~4k ray–OBB tests per candidate. Budget: < 2 s for a 10-volume parcel in a worker. If exceeded, coarsen `angleStep` to 10° and `offsets` to 3 before anything else.

#### 2.3.1 The seed

`seedFootprint` (default `24x16`) at the origin (or `site.placement`). Its angle is solved by §2.4 with the enclosure, chain and sprawl terms zero — solar and wind only — so at defaults a bar seed lands with its long axis E–W (solar plateau centre, tie → exactly E–W). The seed's **entry face** is the face whose outward normal is nearest `entryBearing`; the **court target** `P0` = seed centre + `(seed depth/2 + 4·courtSeedModules)` ft along the direction opposite `entryBearing` — a continuous direction, so with an oblique entry the first court sits diagonally off the seed (§2.5). `chainDepth = 0`, flag `seed`.

#### 2.3.2 Placement of one candidate

Given parent face `pf` (midpoint `m`, outward normal `n`, tangent `t`), footprint `fp`, own face `of`, lateral offset `ℓ`, gap `g`, relative angle `rel`:
1. Target point `q = m + n·g + t·ℓ`.
2. Orient the child so that `of`'s outward normal is `−n` rotated by `rel`; place the child so that `of`'s midpoint is at `q`. The child's centre is then `q` plus its half-depth-along-`of`-normal in the direction away from the parent.
3. Achieved separation `sep = separation(child, parent)` — with `rel ≠ 0` a corner comes closer than `g`. Reject unless `gap.min ≤ sep ≤ gap.max`. Record `attach.gap = sep`.

#### 2.3.3 Validity

Reject a candidate if any holds: overlaps any field volume (built or not — the field is one consistent set); `separation` to any *non-parent* field volume `< gap.min`; distance to any obstacle `< obstacle.clearance` (site mode); any corner outside `site.boundary` or outside `ctx.envelope` (development level); the child's own attaching face would be blocked (a third volume within `gap.min` of the gap region — tested as: the segment from `pf` midpoint to `of` midpoint intersects no other OBB).

### 2.4 Rotation objective

For a candidate `(obb, fp)` with view points `views` (§2.5):

```
enclosure  = Σ_v  area_v · ( min(hit_v(with obb), enclosureTarget) − min(hit_v(without obb), enclosureTarget) )  /  Σ_v area_v
             hit_v = fraction of `rotation.rays` rays from v, each weighted (see below), that strike a field OBB before travelling `horizon_v`
solar      = shape == 'bar' ? −plateau(|longAxisBearing − 90| mod 180, solarTolerance) : 0
             plateau(x, tol) = 0 if x ≤ tol else (x − tol)/(90 − tol)          // 0 on the plateau, 1 at N–S
windCourt  = Σ_v area_v · ( blockedWindward_v(with) − blockedWindward_v(without) ) / Σ_v area_v
             blockedWindward_v = fraction of rays within ±45° of wind.bearingFrom that strike a mass
windVolume = shape == 'square' ? −(1 − |sin 2Δ|)   with Δ = angle between the nearest face normal and the wind — 0 cost when a corner faces the wind (Δ = 45°), 1 when a face does (Δ = 0)
           : −plateau(|longAxisBearing − wind.bearingFrom| mod 180, 30)   // bars: long axis within ±30° of the wind direction costs nothing (no damming)
chain      = parent === prev ? 1 : parent === prevprev ? 0.5 : 0
sprawl     = −|obb.c − centroid(field)| / envelopeHalf                     // envelopeHalf = ctx.envelope half-diagonal, or √(packingFactor·Σ default area)/2 in a single-parcel run
total      = w.enclosure·enclosure + w.solar·solar + w.windCourt·windCourt + w.windVolume·windVolume + w.chain·chain + w.sprawl·sprawl
```

Ray weighting inside `hit_v`: rays are weighted 1, except rays within ±45° of the low-sun arc (bearings 240–300, the WSW–WNW band where the afternoon sun sits at this latitude) which are weighted `1.5`. This folds "shade the court from the western sun" into the enclosure term without a separate objective. The weight and the arc are guesses (§8).

Notes on the terms, honestly:
- `enclosure` is the only term that can produce a court, and it is what makes rotation the enclosure mechanism (R3). It is zero for the second placement unless `P0` exists, which is why `P0` exists.
- `solar` is flat for squares by construction (a square has no long axis). That is deliberate: squares are free to be turned by the enclosure term; bars are the volumes that take a solar stance.
- `windVolume` for squares prefers a corner into the wind (splits the flow, halves the face loading); for bars it prefers not to dam the wind. `windCourt` prefers the court to be shielded on its windward side. These conflict for a bar on the windward edge of a court, and `windCourt` outranks `windVolume` by weight because the brief's stated goal is the court's condition, not the volume's. This ranking is the least certain thing in the spec.
- `chain` and `sprawl` are shaping terms: chain makes chains rather than clumps; sprawl keeps the parcel compact and inside its envelope. Both small.
- All terms are in [−1, 1] before weighting, so the weights are directly comparable.

Every accepted volume stores its term values (`Slot.score`) so the hover readout can say *why* it is at its angle. After the argmax, the generator re-runs it over the cached candidate scores six more times, each with one weight zeroed; the terms whose removal changes the winning candidate are recorded as `score.decisive`. This is cheap (the candidate scores are already computed) and it is the only way to tell, for a given placement, whether `windCourt` or `windVolume` or neither actually decided it.

### 2.5 View points (pockets)

The enclosure term needs points to look out from. Per placement (not per candidate):

1. Rasterise the current field (built and unbuilt alike) at the evaluation cell size (§3.2) over the parcel envelope.
2. Distance transform of the open cells (Chebyshev or Euclidean; Euclidean preferred, Felzenszwalb is fine).
3. Candidate pockets = local maxima of the DT with value ≥ `extraction.minCourtRadius`, restricted to cells within `2·gap.max` of at least two field volumes (a pocket must be *between* things), sorted by DT value; take the top 5.
4. `P0` (§2.3.1) is included as a view point until a DT maximum lies within `4·courtSeedModules` ft of it, after which the DT maximum replaces it.
5. Each view point `v` carries `area_v` = area of its DT basin (or `π·DT²` as a cheap proxy) and `horizon_v = max(sightline.horizonMin, sightline.horizonFactor · 2·DT_v)`.

This is a single DT per placement and it is the same DT the evaluator uses (§3.3), so the objective and the readout agree about where the courts are.

### 2.6 Tier and footprint selection

`tierRule = 'gradient'` (default):

```
tierFor(depth, parent):
  base = depth < bandHops[0] ? 'primary' : depth < bandHops[1] ? 'habitable' : 'service'
  if parent !== prev (a branch): base = stepDown(base)         // branches drop one tier: primary→habitable, habitable→service, service→service
  return pinned tierOverride for this slot if any, else base
```
`tierRule = 'program'`: every volume takes `tierOverride` from its annotation, else `habitable`. Rotation, states and everything else are unchanged; only the tier function differs.

Shape sequencing: placement index `n` even → `bar`, odd → `square`, seed = bar; a branch's first volume is a `square` regardless (it is a corner-maker at a junction). Bars are therefore placed early and alternately, while there is room to resolve their angle (a 32 × 12 swung 30° sweeps far more than a 14 × 14). Within the chosen tier and shape, **every footprint of that shape is tried** and the objective picks — so the objective chooses bar length, not a rule. `footprintOverride` in a pinned annotation bypasses both.

This alternation is a guess at a grammar; the intended replacement is pocket-need (choose `bar` when the nearest view point's largest angular gap exceeds 60°, `square` otherwise) once the sightline reading is validated at Gate 1 (§8).

### 2.7 Gradient

```
chainDepth(seed) = 0;  chainDepth(v) = chainDepth(parent) + 1
pathLength(v) = pathLength(parent) + |v.c − parent.c|
band = chainDepth < bandHops[0] ? 'public' : chainDepth < bandHops[1] ? 'domestic' : 'intimate'
```
Positional on the accretion tree; omission of any volume changes no other volume's depth (T0.5). A void's band is the band of the built volume whose face lies closest to its centre (ties → shallower).

### 2.8 State resolution and substitution

Precedence per slot:
1. Pinned annotation → apply verbatim (`full` on a conflict → keep, flag `conflict_overridden`).
2. Site-mode auto-resolution: a volume whose `obb` conflicts with an obstacle or the boundary is **substituted one tier down** at the same attachment — same parent face, same `lateral`, same `relAngle`, the tier's default footprint of the same shape, re-placed by §2.3.2 (a smaller footprint at the same face midpoint) — and re-tested. `primary → habitable → service`. A `service` volume in conflict cannot step down: `omitted`, flag `cannot_scale_service`. Substitution keeps the angle: what appears next to the obstacle is a smaller member of the same family at the same stance, which reads as the system responding.
3. Otherwise `full`.

Because the field is one consistent set, `deferred` and `omitted` never invalidate anything; they change the raster, and therefore the courts, sightlines and shade. Changing a state **re-evaluates** (§3) and never regenerates. Paper mode uses the same resolver with no obstacles.

Regeneration on parameter change: pinned annotations bound by `slotId` re-apply if the id exists; else by `nearest` — the slot whose centre is within `gap.max` of the stored point; else orphaned (kept, listed, applied to nothing).

### 2.9 Development level — the same grammar, envelope-first

```
generateDevelopment(params, annotations, site?):
  E = envelopeSide(params) = round4( √( development.packingFactor · Σ area of the default parcel's footprints ) )   // ≈ 76 ft at defaults
  envelopePalette = [ {E×E}, {E×1.5E}, {1.5E×E} ]
  parcels = accretion loop (§2.3) over envelopePalette with:
     angles = [0] (rotation frozen — R9), gap = {laneWidth, 1.5·laneWidth}, view points from the DT of the parcel-envelope raster (commons pockets), P0 at development.entryBearing,
     weights: enclosure 1.0, chain 0.2, sprawl 0.3, solar/wind 0
  for each parcel p:
     p.entryBearing = bearing from the attachment point on the lane (the midpoint between p's attaching face and its parent's face, or the development entry for the seed parcel) to p.envelope centre, reversed — the direction the parcel is approached from. Continuous, not snapped to a face
     p.entryFace = the envelope face whose outward normal is nearest p.entryBearing (used only for drawing the tick)
     p.interior = every face of p.envelope has another envelope within 2·laneWidth
     p.slots = generateParcel(params, annotations, site, ctx = { envelope: p.envelope, entryBearing: p.entryBearing, neighbours: other envelopes as keepout obstacles with clearance laneWidth/2, parcelId: p.id })
  voids = extractVoids(all built volumes)            // one raster; parcel courts and commons distinguished by whether the region lies within one envelope
```

What the levels share: the accretion loop, gradient by hops, states, annotations, the obstacle model, extraction and evaluation. What they do not share: rotation (frozen at the outer level) and the palette (envelopes, derived). The envelope does not rotate; the composition inside it does, because each parcel's solver starts from a different entry bearing, a different first-court direction and a different gradient axis. Whether that is enough to keep a development from reading as a grid is tested at Gate 6 and is a known limitation until it passes (§8 item 9). The coupling is real and one-directional: the development chooses each parcel's entry bearing and whether it is interior, and the parcel's composition must answer to that — an interior parcel gets its light and air only from its own courts, and the readout will say whether it does. Volume-level generation does not feed back into envelope placement in v1 (§8).

### 2.10 Pseudocode summary

```
generate(params, annotations, site?) -> Document
  validate(params)
  if params.development: parcels = generateDevelopment(...)
  else: parcels = [ generateParcel(params, annotations, site) ]
  volumes = built slots → Volume (height = wallHeight)
  voids   = extractVoids(volumes, site, params)          // §3.3
  evaluate(voids, volumes, site, params)                 // §3.4–3.10
  return assemble(...)
```

---

## 3. Void extraction and evaluation

Everything here is computed from the **built** volumes. The generator's view points (§2.5) are computed by the same raster and distance transform, so the generator and the evaluator agree about where courts are.

### 3.1 Approach

Pure geometric: rasterise, classify enclosed-vs-exterior, split the enclosed area into pockets with a distance-transform watershed. There are no frames and no nominal courts to seed from.

**There is exactly one definition of enclosure in the tool, and it is the sightline sweep (§3.6): a ray sweep's hit fraction against mass.** The generator's placement objective (§2.4, `hit_v`) scores it during the search loop via an analytic ray-OBB test, for speed; extraction (§3.3) scores it via the same raster-marching sweep §3.6 uses for the reported per-void reading, since extraction isn't on that hot path. Different implementations, same definition — not two definitions that happen to agree by convention. Any future change to what "enclosed" means updates the sightline test, not a second, independent rule living in extraction.

This replaced a proximity-based test (rev 2.0 as first shipped): a cell was "enclosed" if it lay within `exteriorFactor · gap.max` of some built volume, exterior otherwise. It was removed, not retuned, because the failure it produced was not a threshold problem. Proximity is isotropic — it can't distinguish "surrounded on several sides" from "near one wall, open everywhere else" — so it classified the entire outer apron of a loosely-spaced, convex cluster as enclosed: every point out there is within the radius of *some* wall, in *some* direction, even though a person standing there can see straight out. The result was a single court-sized region swallowing the yard around the whole field, its reported centre landing wherever the apron happened to be widest (empirically, a point near the raster's margin, nowhere between any two volumes). This is field-dependent by construction — a silhouette that happens to pinch somewhere breaks the apron into smaller, more plausible-looking pieces; one that doesn't produces the giant merged region. Both a six-court field and a one-court field can come from the identical bug, so no single `exteriorFactor` value is correct across fields, and exposing it as a tunable would only have meant hand-tuning it per field to get sane courts — the seed dial's failure mode (§8 item 1), reintroduced in extraction. Sightline doesn't have this failure mode: an apron cell has rays escaping in most directions (nothing stops them before the horizon), which is exactly what "exterior" should mean, regardless of how close the nearest wall happens to be.

### 3.2 Raster

One global raster over the field's bounding box plus a margin of `2·gap.max`. Cell `= clamp(envelopeSide/400, 0.25, 1.0)` ft. `Uint8Array` masks: `SOLID` (cells whose centre satisfies `contains(obb, p)` for any built volume, or lies inside a `solid` obstacle), `SOFT`, `OUT`. Rotated footprints rasterise exactly like axis-aligned ones — the point-in-OBB test is the only change from rev 1.3's raster module.

### 3.3 Extraction

```
ρ_core = extraction.closingFactor · gap.max        // 6 ft at defaults: seals generated breezeways for the boundary walk (§3.5) only
ENC    = ¬SOLID ∧ (sightlineAt(cell).hitFraction ≥ OPEN_HIT_THRESHOLD)   // §3.1, §3.6: sightline decides enclosed vs exterior, not proximity
                    // horizon = sightline.horizonMin (a court's own width isn't known yet — see §3.6 note); rayCount lower than
                    // the 360 used for the reported per-void reading (§3.6), since this runs once per raster cell, not once per void
DT     = distance transform of ENC to SOLID (Euclidean, ft)
minR   = MIN_COURT_RADIUS                          // derived from the palette, not a free parameter — see below
seeds  = local maxima of DT with DT ≥ minR, non-maximum-suppressed over radius minR   // §3.3 note
basins = watershed of −DT over ENC from seeds
cells of ENC not in any basin: grouped into connected components (8-connected — see note)
kind   = per region (basin or leftover component alike): 'court' if hitFraction(centre) ≥ OPEN_HIT_THRESHOLD and DT(centre) ≥ minR, else 'throat'   // §3.6 note
```
Each basin or leftover component is a `Void`. `region` = its cells; `polygon` = traced outline; `centre` = its DT maximum. A void whose region lies within one parcel envelope is `level: 'parcel'`; otherwise `level: 'development'`. Flag `leaks` when a court's wall length is zero; flag `sub_court` on a basin whose DT maximum is below `1.5·MIN_COURT_RADIUS` (a pocket, occupiable by one person).

**`MIN_COURT_RADIUS` is derived, not a free parameter:** half the smallest **square's** span in the palette — `min(10×10, 14×14, 20×20)/2 = 5 ft` at the current palette. Bars are excluded from this minimum even though the 16×6 gallery bar's 6 ft span is numerically smaller: a bar's short edge is a wall thickness, not a room scale (R11 — squares present corners and are the room-shaped, corner-making volumes; bars present walls). A pocket narrower than the smallest room-shaped palette member can't fit one, so it isn't room-scale by the palette's own logic, whichever tier eventually occupies it. `Params.extraction.minCourtRadius` (default 6) is unrelated to this value — that field is consulted only by the generator's own placement-time pocket-seeding heuristic (§2.5), a different purpose this change didn't touch; the two now disagree in value (6 vs the derived 5) and that's expected, not a bug to reconcile. `Params.extraction.exteriorFactor` is likewise no longer read by extraction anywhere — it is dead configuration left over from the removed proximity test (§3.1), not yet deleted from the `Params` type (§4 parameter table note).

**Non-maximum suppression, not a 3x3 local-max test:** a strict immediate-neighbour local max is too sensitive to single-cell DT noise. The enclosed mask is very often *one* connected region wrapping the whole field, not several separate pockets, and a long connective corridor has a DT bump every few cells along its length — each technically a 3x3 local max, each seeding its own basin, which is the over-segmentation this method exists to avoid. Suppressing over a radius of `MIN_COURT_RADIUS` (a candidate only survives if nothing within one room-scale of it scores higher) collapses these into genuinely separated peaks. It does not fully solve over-segmentation: a pocket *wider* than `2 · MIN_COURT_RADIUS` can still legitimately hold two peaks with only a shallow dip between them, and the watershed reports two near-identical basins for what a person would call one broad court. See §8 item 18 for the diagnosis and the fix not yet attempted.

**8-connected grouping for leftover (non-basin) cells:** a watershed ridge — the boundary left unclaimed between two competing basins — is a naturally diagonal, one-cell-wide line. Grouping leftover cells into components with 4-connectivity (up/down/left/right only) shatters a single continuous ridge into a separate fragment at every diagonal turn; observed at one point during development as 153 of 174 "throats" being literal single raster cells. 8-connectivity (diagonal neighbours included) keeps a continuous ridge as one region.

### 3.4 Width W

`W = 2 · DT(centre)` — the diameter of the largest inscribed circle. Rotation-invariant and free. `Wsquare` (largest inscribed axis-aligned square by the rev 1.3 DP) is kept as detail; for a court bounded by rotated masses it under-reads and should not be used for typing.

### 3.5 Boundary classification, H, porosity

Unchanged from rev 1.3 §3.5 except for units and opening kinds. Walk the boundary of `region`: neighbour ∈ SOLID → **wall** (attribute to owning volume or obstacle; accumulate `wallLength` and `(height, len)`); neighbour ∉ SOLID, ∉ region → **opening** (merge runs into `Opening`s; `kind = 'breezeway'` when the run lies within `ρ_core` of two built volumes, `'omitted'` / `'deferred'` when it lies within a non-built slot's footprint, else `'open'`).

```
H.mean = Σ(height·len)/Σ len;  HW = H.mean / W;  porosity = openingLength / (wallLength + openingLength)
```
Porosity is a **primary** reading: with cornering, a court with porosity 0.2 and `hitFraction` 0.8 is the target condition — air passes, sight does not.

### 3.6 Enclosure by sightline

From each of `sightline.samplePoints` points — the DT maximum, and (when 5) four points at half the DT radius toward the cardinal directions — cast `sightline.rays` (360) rays. Each ray marches on the raster in `cell` steps until it enters SOLID (hit), leaves the raster, or exceeds `horizon = max(horizonMin, horizonFactor · W)` (escape). Per sample point: `hit` = fraction of rays that hit; `largestGap` = longest contiguous run of escaping rays, in degrees; `meanHitDistance` over hits. Void values are the mean over sample points (largestGap: the max). Also:

```
windwardBlocked = hit fraction over rays within ±45° of wind.bearingFrom
lowSunBlocked   = hit fraction over rays within bearings 240–300
```
Enclosure classes: `open` hit < 0.5 (`OPEN_HIT_THRESHOLD`); `cornered` 0.5 ≤ hit < 0.85 or largestGap > 30°; `enclosed` hit ≥ 0.85 and largestGap ≤ 30°. `cornered` is the condition the tool exists to produce.

`OPEN_HIT_THRESHOLD` is not local to this reading — it is the one enclosure boundary in the tool (§3.1), reused as-is by extraction's enclosed/exterior mask and by the court-vs-throat kind decision (§3.3, §3.10 note). A cell, or a region's centre, that this section would call "open" is never separately called "enclosed" by another consumer using a different number.

Court vs. throat is an enclosure question, not a width one — but hit fraction alone is not sufficient: a one-cell nook wedged into a re-entrant corner between two close rotated volumes hits nearly every ray within inches (`hit` near 1) without being room-scale in any sense a person could use. `kind = 'court'` requires **both** `hit ≥ OPEN_HIT_THRESHOLD` **and** the region's DT maximum `≥ MIN_COURT_RADIUS` (§3.3); otherwise `'throat'`. A throat has no such floor — narrowness is what makes it a throat, open-at-both-ends or not. Width (`W`) is something a court *reports*, not the test for whether it is one.

Cost: 5 × 360 rays × ~100 cells per court — trivial.

### 3.7 Shade

Carried from rev 1.3 §3.6 unchanged except geometry and units. Sun position via `suncalc` (`azimuth` is measured from south, positive toward west; compass bearing toward the sun `β = (azimuth·180/π + 180) mod 360`), with the NOAA-style fallback if the dependency is avoided. Shadow of a volume: `L = wallHeight / tan α`, `d̂ = −(sin β, cos β)`; shadow polygon = convex hull of the rotated footprint's four corners and their translates by `L·d̂` (≤ 8 vertices, convex). Solid obstacles with `heightHint` cast the same way; soft do not (v1). Shaded fraction per sun sample = region cells inside any shadow polygon ÷ |region|, sampled sunrise → sunset at `sampleMinutes`; `shadedHours`, `hoursAbove`, `atReportTimes`, `windows` as before. All built volumes cast onto every void. Full-day integration runs in a worker; the current-slider-time sample runs synchronously.

### 3.8 Wind

Carried from rev 1.3 §3.7 unchanged except units: per opening, `facing = max(0, dot(outwardNormal, ŵ_from))`; sheltered if an upwind march of `5·H.mean` hits a built volume of height ≥ `0.5·H.mean`; `exposure` and `shelteredFraction` as before. Now redundant with `enclosure.windwardBlocked` for courts; kept because it is per-opening and names which breezeway the wind enters by.

### 3.9 Expected results (Gates 1 and 2)

**Cornering (Gate 1, pass/fail).** At defaults, the built field (all `full`) yields ≥ 1 court with `hit ≥ 0.6`, `largestGap ≤ 60°` and `porosity > 0.05`. **Negative control:** the same field re-evaluated with every angle forced to 0 (a debug flag on `evaluate`, not a parameter) has lower mean `hit` across its courts. If the control does not lose, rotation is not producing enclosure and R3–R4 are not being met. Gate 1 does not assert a court *count* — only that at least one passes, and that flattening loses — and that is deliberate: an early reading under the proximity-based extractor (§3.1) reported "6 courts" at defaults and that was treated, informally, as confirmation the generator and extractor agreed. Re-run under sightline extraction on the identical field, the honest count is **3**: one of the original six was a single region of over 57,000 raster cells (about 40% of the raster) — the exterior-apron bug (§3.1), present but far less visually obvious at defaults than in the field that surfaced it — and two more were near-duplicate fragments (66 and 78 cells) of one real pocket. One of the three, at the same centre in both extractions, is confirmed real independent of the method. Gate 1 passed under both extractors and was never wrong to pass; the "6" was never a safe number to cite as evidence the extractor was working, and shouldn't be read as one going forward — a court count is a property of one field under one extractor's known limitations (§8 item 18), not a stable fact about the tool.

**Shading (Gate 2, pass/fail).** At the default site, 10 ft walls throw ~4.5 ft shadows at 14:00 on Jun 21 (altitude ≈ 66°) and ~17 ft on Dec 21 (≈ 30°). Courts with `14 < W ≤ 24` are therefore not `seat` on Jun 21 and are `seat` on Dec 21; courts with `W ≤ 14` are `seat` on both; courts with `W > 24` are `gather` on both. Stated as bands rather than a single flip because court shape is no longer closed-form; the band is still falsifiable, and a court that flips the wrong way fails the gate.

There is no differentiation gate. Per-court variety is expected by construction and is shown by `Summary.angleSpreadDeg` and the type histogram; T0.4 is the test that it exists.

### 3.10 Typing and classification

Re-derived in feet from the rev 1.3 rules; the rules are unchanged.

| Order | Type | Rule (defaults) | Reading |
|---|---|---|---|
| 1 | `none` | leaks | not a court |
| 2 | `passage` | kind `throat`, or W < 8 ft, or H/W > 2.0 | too narrow or too dark to stay; a breezeway |
| 3 | `gather` | W ≥ 24 ft | large, open ground; occupiable at the margins of the day — read `windows` |
| 4 | `seat` | shade at `middayTime` ≥ `shadeThreshold` | small, shaded at midday |
| 5 | `yard` | else | small, sun-exposed at midday; a work court |

Metric classes (detail): width `sliver/passage/court/plaza` at 3 / 8 / 24 ft; enclosure per §3.6; shade `exposed/partial/sheltered` at hoursAbove 2 / 5 h. `Summary.types` is a histogram with no verdict attached.

---

## 4. Parameter definitions

| Parameter | Unit | Range | Default | What it does spatially |
|---|---|---|---|---|
| `candidateCount` | – | 1–24 | **10** | Volumes in the field. More than will be built (R6). |
| `seedFootprint` | palette id | – | **24x16** | The principal member at the entry. |
| `entryBearing` | compass ° | 0–360 | **180** (approached from the south) | Sets the seed's entry face, the first court target on the opposite side, and the gradient origin. Note: with entry from the south the seed bar is the court's south wall and shades it in winter. |
| `gap.min / max` | ft | 4–24 | **4 / 12** | Breezeway width bounds between attached volumes. Min is a person; max is where two masses stop reading as one composition. |
| `courtSeedModules` | 4 ft modules | 2–10 | **5** (= 20 ft) | Where the first court target sits beyond the seed. The one parameter that authors geometry; Gate 0b's sweep tests how much. |
| `bandHops` | hops | – | **[2, 5]** | public / domestic / intimate cut points on chain depth; drives the tier rule. |
| `tierRule` | – | gradient / program | **gradient** | Whether tier is generated from depth or assigned by the user (§8). |
| `wallHeight` | ft | 8–14 | **10** | The one height in the model. |
| `rotation.weights` | – | 0–2 each | enclosure 1.0 · solar 0.5 · windCourt 0.4 · windVolume 0.2 · chain 0.2 · sprawl 0.2 | Ranking of the objective terms (§2.4). Exposed under "advanced"; not a rotation dial. |
| `rotation.solarTolerance` | ° | 0–45 | **20** | Width of the E–W plateau for bars. Wider = more bar variety, weaker solar stance. |
| `rotation.enclosureTarget` | – | 0.5–1 | **0.8** | Where the enclosure term saturates; lower → more, smaller courts. |
| `rotation.angleStep / offsets / gapSamples / rays` | – | – | **5° / 5 / 3 / 72** | Search resolution. |
| `sightline.rays / samplePoints / horizonFactor / horizonMin` | – | – | **360 / 5 / 4 / 40 ft** | Evaluation sweep. |
| `extraction.closingFactor` | × gap.max | – | **0.5** | Court-core closing for the boundary walk (§3.5). |
| `extraction.exteriorFactor` | × gap.max | – | **1.5** | **Retired, still declared.** Was the proximity-test radius (§3.1); extraction no longer reads it. Left in the `Params` type only because nothing currently forces its removal — a cleanup item, not a live control. |
| `extraction.minCourtRadius` | ft | – | **6** | **Not extraction's smallest-court floor.** That floor is now `MIN_COURT_RADIUS`, derived from the palette (§3.3) — not a `Params` field, not user-facing. This field is consulted only by the generator's own placement-time pocket-seeding heuristic (§2.5); the two values (6 vs. the derived 5) are independent and expected to differ. |
| `sun.*`, `wind.bearingFrom` | – | – | as rev 1.3: **31.9, −109.1, −7; 06-21; 20 min; 10:00/14:00/18:00; 14:00; 0.5; 240** | |
| `development.parcelCount / laneWidth / packingFactor / entryBearing` | – | – | **6 / 16 ft / 3 / 180** | Development level only. |

What is *not* a parameter: any volume's angle; any volume's size; the palette.

Interactions worth knowing:
- `gap.max` sets `ρ_core`; raising it seals wider breezeways in extraction and also lets the generator space volumes further apart, so courts get larger and less cornered at once.
- `solarTolerance` and `rotation.weights.enclosure` are the two knobs that trade a grid for enclosure. T0.4 is the test that the defaults are on the right side.
- `courtSeedModules` is the only place the first court's size is set by hand. Everything after it is meant to be emergent; Gate 0b's sweep is what checks the word "meant".

---

## 5. Interface specification

One page, no navigation; the field on the left of the eye, its consequences on the right. Three columns on desktop; stacked plan → voids → parameters on narrow screens.

### 5.1 Left: parameters (the rule)

- `candidateCount` stepper; `seedFootprint` picker (palette thumbnails); `entryBearing` dial; `gap` range slider; `tierRule` toggle; `wallHeight`; sun block (lat/lon, date presets, UTC offset); `wind.bearingFrom` dial; site mode toggle; development toggle with `parcelCount`.
- **Advanced** (collapsed): rotation weights, solar tolerance, enclosure target, search resolution, extraction radii.
- **There is no rotation slider, no per-volume angle input, and no size slider.** A volume's angle is shown, with its score terms, on hover.
- Under the parameters: `field 10 · built 7 · 2 primary / 3 habitable / 2 service · 612 ft wall · envelope 78 × 71 ft · angle spread 19°` — always visible.
- Parameter changes regenerate (in a worker, < 2 s budget) and re-evaluate. State changes re-evaluate only (< 100 ms).

### 5.2 Centre: plan (the consequence, spatially)

SVG, north-up; compass rose; scale bar in feet.
- **Built volumes** (`full`, `scaled`): solid fill by tier (three tones), heavy outline, rotated. A small tick on the entry face of the seed.
- **Field volumes not built** (`deferred`, `omitted`): `deferred` dashed outline, `omitted` dotted ghost. Never invisible: the field is the proposal.
- **Scaled**: the substitute drawn solid, the nominal footprint dashed around it.
- **Accretion tree**: hairlines from each volume's centre to its parent's attaching face, toggleable; branches marked.
- **Courts**: region polygon tinted by `type`; the inscribed circle as a hairline; openings as boundary ticks coloured by kind; the selected court's **sightline sweep** drawn as 360 rays from its centre, hits short and escapes long — this is the enclosure reading made visible.
- **Gradient**: paint by `band` (default) or by `chainDepth`.
- **Shadows** at the time-slider value as a translucent overlay.
- **Obstacles** and boundary as rev 1.3; parcel envelopes as light dashed squares in development mode with their entry faces ticked.
- **Hover** a volume: id, footprint, tier and source, angle and the six score terms, chain depth, band, state and reason, span flag. Hover a court: its row highlights, and vice versa.

Under the plan: time-of-day slider (05:00–21:00) with sunrise/sunset ticks and sun altitude/azimuth.

Interactions: click a volume to cycle `full → deferred → omitted → full`; right-click / long-press for state, tier or footprint override, gap override, note, pin/unpin. Dragging a volume is **not** an interaction. **Compare** toggle: a second plan at a parameter snapshot, same scale.

### 5.3 Right: numbers (the consequence, numerically)

**Field table**, one row per volume, in placement order: `id · tier · footprint · angle · parent · depth · band · state · span⚑`.

**Court table**, one row per void, courts first then throats, grouped by parcel in development mode:

| court | kind | band | **type** | W | area | **enclosure** hit / gap° | **porosity** | H/W | shade 10 / 14 / 18 | shaded h | windows | wind |

Row select → **court detail**: the sightline polar plot (hit distance by bearing, with the wind and low-sun arcs shaded), the shade curve, openings list with kind and whether the wind enters there, bounding volumes.

### 5.4 The headline

> **4 courts · 3 throats · types: gather ×1, seat ×2, yard ×1 · enclosure 0.71 mean (0.55–0.84) · angle spread 19°**

Informational. No verdict, no amber. The tool's claim is made by the field being varied and the courts being cornered, and both numbers are on this line.

### 5.5 Persistence and export

State `{params, annotations, site?}` → JSON, mirrored into the URL hash. Export **JSON**, **SVG** (plan at slider time, rays optional), **CSV** (field table, court table), **render.json** (Appendix B). Import JSON (paper or site).

### 5.6 Site panel

As rev 1.3: origin lat/lon; north bearing; boundary; obstacles (kind, clearance, label, height); placement of the seed (or development entry) by drag. Resolution log: "V4 (habitable 16x12) → service 12x8, same face, same angle: mesquite-3"; "V7 (service 10x10) omitted, cannot scale: mesquite-3".

### 5.7 Not on screen in v1

No 3D, no wall openings, no circulation, no room labels, no terrain, no material picker, no interior areas (footprints are exterior; a per-tier interior estimate at 20 in walls is shown once, in the palette picker, so `service` reads as what it is).

---

## 6. Suggested stack

Carried from rev 1.3 with one addition. **TypeScript + Vite; dependency-free core; SVG plan; Web Workers for generation and full-day shade; no framework required; Vitest for the gates.**

1. **Browser** — "watch and choose," and hand a client a starting point by URL. Rhino/Grasshopper is the natural export target, not the host.
2. **Pure core** — `core/` takes `Params + Annotations + Site?` → `Document`; no DOM; only `suncalc`. The generator (§2) is pure and deterministic, so the gates run in CI and a port is mechanical. The existing Three.js Render Lab consumes `render.json`.
3. **SVG for the plan** — a few dozen rotated rectangles, a few courts, up to 1,800 rays for the selected court. DOM hit-testing free; vector export for clients.
4. **Raster masks** — typed-array arithmetic for extraction, DT, watershed and sightlines. The DT is the one new primitive (Felzenszwalb–Huttenlocher 1D-separable, ~30 lines). No polygon-clipping library is needed; the shadow test is point-in-convex-polygon.
5. **Two workers** — generation (§2.3 is the one computation that can take seconds) and full-day shade. State changes are synchronous.
6. **No framework by default.**

Dependencies: `suncalc`, `vitest`; optional `preact`/`solid-js`, `lz-string`. Budget: generate a 10-volume parcel < 2 s; re-evaluate on a state change < 100 ms; full-day shade < 1 s.

```
/core   params.ts  palette.ts  geom.ts (§2.2)  accrete.ts (§2.3, 2.6, 2.7)  objective.ts (§2.4, 2.5)
        resolve.ts (§2.8)  development.ts (§2.9)  raster.ts  dt.ts  extract.ts (§3.3)  sightline.ts (§3.6)
        voids.ts (§3.4, 3.5, 3.10)  sun.ts  wind.ts  summary.ts  export.ts
/cli    acceptance.ts (T0.7)  terms.ts (decisive-term report)  seedsweep.ts (courtSeedModules sweep)  gate1.ts (cornering + negative control)  gate2.ts (solstice bands)
/tests  gate0  gate1  gate2  geom  accrete  extract  sightline  sun  resolve  fixtures/acceptance.svg
/ui     app.ts  plan.ts  tables.ts  controls.ts  site.ts  workers/
```

---

## 7. Build order

Assumes `raster.ts`, the rev 1.3 void module (boundary walk, W-square DP, H, porosity, typing) and `sun.ts` exist. Of the void module, the lattice-seeded candidate step is replaced (§3.3); the rest is reused. Steps 0–3 in order; 4–8 may be reordered.

| Step | Build | Gate |
|---|---|---|
| **0** | `palette.ts`, `geom.ts`, `accrete.ts` with the objective stubbed to angle 0 and enclosure term off; `resolve.ts` minimal; `cli/acceptance.ts`. | **Gate 0a:** T0.1–T0.3, T0.5, T0.6. The field will be a grid; expected. |
| **1** | `dt.ts`; `objective.ts` (§2.4) with view points (§2.5); `raster.ts` gains point-in-OBB. | **Gate 0b:** T0.4 passes at defaults; T0.7 rendered, approved, committed. **Reported, not gated:** (a) `cli/terms.ts` prints, per volume, all six term values and `score.decisive`, and a histogram of which terms were decisive across the field — read specifically whether `windCourt` or `windVolume` ever decides anything; (b) `cli/seedsweep.ts` regenerates at `courtSeedModules` = 3, 4, 5, 6, 7, 8 and prints court count, first-court W and mean `hit` against the dial, with the slope and R² of first-court W on `4·courtSeedModules`. A slope near 1 with R² > 0.9 means the dial is drawing the court (§8 item 1). |
| **2** | `extract.ts` (closing, exterior flood, watershed); `sightline.ts`; `voids.ts` swapped to the geometric method with W by inscribed circle; `summary.ts`; `cli/gate1.ts`. | **Gate 1:** §3.9 cornering test with the angle-0 negative control. If the control does not lose, stop and report — R3–R4 are not holding. |
| **3** | `sun.ts` and `wind.ts` on rotated geometry; typing complete; `cli/gate2.ts`. | **Gate 2:** §3.9 solstice bands. |
| **4** | States, tier-ladder substitution, annotations with overrides, re-binding. | **Gate 4:** omit any two built volumes → their courts re-extract, `hit` drops for the court they bounded, no regeneration occurs (T0.3 holds on the field). `tierRule = 'program'` with three overrides → those three take the overridden tiers, all else habitable, angles unchanged. |
| **5** | Site mode: obstacles, boundary, placement, auto-substitution. | **Gate 5:** a 6 ft-radius soft obstacle over a habitable bar → substituted by the service bar at the same face, same angle; over a service square → `omitted`, `cannot_scale_service`; pin `full` → `conflict_overridden`. Paper JSON loaded into site mode → identical field, now annotated. |
| **6** | `development.ts` (§2.9). | **Gate 6:** at defaults, 6 parcels, envelopes at angle 0, no overlaps, lanes within `[laneWidth, 1.5·laneWidth]`; every parcel's `entryBearing` set and continuous (the six bearings are not all multiples of 90°); ≥ 1 parcel `interior`; each parcel's volumes inside its envelope and clear of neighbours; commons voids distinguished from parcel courts. **Grid-read check, reported:** angle spread (T0.4's statistic) over all volumes in the development vs the mean spread of the six parcels taken singly, and the angles of the six seed bars — if all six seeds are within 5° of E–W the development reads as a grid at the seed level regardless of what the rest does (§8 item 9). |
| **7** | `ui/`. | **Gate 7:** change `candidateCount` 6 → 12: the first six volumes are unchanged (accretion is a prefix-stable sequence — a property worth asserting), six appear; toggle two to `omitted`: court rows update, no volume moves; select a court: rays draw. By hand. |
| **8** | Exports, Compare. | Render Lab opens `render.json`; rotated boxes at the right places. |

The UI (step 7) may begin after step 3 in parallel; nothing in 4–6 changes the core types.

---

## 8. Open questions and known weak points

1. **The first court target `P0` (§2.3.1, §2.5) and whether it is drawing the layout.** Without it the chain has no reason to curl until a pocket exists, and a pocket needs three volumes at an angle. With it, one dial exists in a spec that refuses them, accepted because the alternative is randomisation. The defence is that the entry is a real design decision and the court is where you arrive. The test is not whether the seed is needed but **whether the layout tracks it**: Gate 0b sweeps `courtSeedModules` and regresses first-court W and court count on it. If first-court W follows `4·courtSeedModules` with slope near 1, the dial is authoring the court and the enclosure term is only decorating it — the drawing tool has come back through one parameter. The acceptable outcome is that W saturates or breaks away from the dial once the objective takes over (courts sized by the palette and the gaps, not by the target), and court count does not step with it. If the sweep fails that, the remedy to try first is starting from two volumes and seeding the DT from the wedge between them.
2. **Ranking of the objective terms (§2.4) — and `windCourt` over `windVolume` in particular.** The weights are a proposal. The ranking of court-level wind above volume-level wind is probably right — a court's wind condition is what an occupant experiences, and an individual earthen volume's own loading is close to irrelevant at these masses — but it is the least certain ranking in the spec, and a combined score cannot show which of the two drove a placement. That is what `score.decisive` and `cli/terms.ts` are for: at Gate 0b, read whether either wind term ever decides a placement at defaults. If `windVolume` never does, drop it; if `windCourt` never does, the enclosure term's windward ray weighting is already doing its job and the separate term is redundant. The ±20° solar plateau for bars is left alone; T0.4's parallel-bar budget catches over-alignment.
3. **Tier follows gradient, or program? — posed to Koku.** The default (`gradient`) makes tier generative: primary at the entry, habitable through the middle, service at the intimate end and at branch ends, with per-volume override. The alternative (`program`) hands tier to the user entirely. The spec leans to the first because tier is a class of use and service volumes cluster where service goes; the second is one toggle away.
4. **Flush contact.** The palette's 4 ft module exists so volumes can share an edge; the placement rule forbids touching. `gapOverride: 0` in an annotation is the only route to a shared wall and it is not generated. If shared walls are wanted as a generated outcome, `gap.min` must admit 0 and the raster must treat a shared edge as wall on both sides; the sightline reading already handles it.
5. **One height.** The palette has no heights; `wallHeight` applies to all. A per-tier height (primary taller) is the natural extension and would make `H/W` and shade vary by tier; it belongs beside `wallHeight` as `heightByTier`.
6. **Shape sequencing by alternation (§2.6).** A guess at a grammar. The intended replacement is pocket-need: `bar` when the nearest view point's largest angular gap exceeds 60°, `square` otherwise. Adopt after Gate 1 if the sightline reading is trusted.
7. **Parcel envelope palette (§2.9).** Derived squares and 1.5:1 rectangles at `√(packingFactor · Σ area)`. A placeholder until measured parcels exist; the right palette is probably the envelopes of parcels Koku has actually built.
8. **No feedback from parcel to development.** Envelopes are placed before parcels are filled; a parcel that turns out to need more room cannot push its neighbours. A second pass — refill with the realised envelope — is the obvious v2.
9. **The development level has no orientation logic.** Parcel envelopes tile axis-aligned because a composed parcel cannot be rotated without destroying its solved angles (R9). The compensating move — a continuous entry bearing per parcel, so each parcel's seed face, first-court direction and gradient axis differ — means interiors are not axis-aligned even though envelopes are. Whether that avoids a grid read at the development scale is empirical; Gate 6 reports the development-wide angle spread and, specifically, the six seed-bar angles, because the solar plateau pulls every seed toward E–W and six E–W principal members read as a grid whatever the rest does. If it fails, the next cheapest move is to let the seed's angle take an entry-alignment term (long axis perpendicular to the approach) that competes with solar; after that, rotating envelopes and re-solving their interiors, which is a different generator. This is a known limitation of rev 2, not a resolved design.
10. **Sightline sample points.** Five points per court is a guess; an irregular court may need its sample points placed at the DT maxima of its sub-basins. The polar plot in §5.3 will show when one centre misleads.
11. **The low-sun arc weight (§2.4).** Bearings 240–300 at 1.5× is a proxy for "block the afternoon sun." The honest version integrates the sun's actual path for the design date into the ray weights; cheap, and the right v2.
12. **Greedy accretion.** Each volume is optimal given the ones before it; the field is not globally optimal, and a bar placed fourth cannot be revisited when the eighth would have preferred it elsewhere. Prefix stability (Gate 7) is the benefit; a look-ahead of one placement is the cheapest improvement if the fields look locally clumsy.
13. **Typing thresholds re-derived, not re-validated.** 8 / 24 ft and the H/W bands are the metric thresholds converted; the `seat` rule still reads 14:00 only. Revisit with real courts.
14. **Wall thickness is not modelled.** Footprints are exterior; interior area at ~20 in is informational. Sightlines and shade are computed against exterior faces, which is correct; nothing else needs it in v1.
15. **W by inscribed circle vs square.** Circle chosen (§3.4). If Koku's reading of "how wide" is the largest usable rectangle, an inscribed *rotated* rectangle is the right measure; it is not free and is not built.
16. **Annotation re-binding by nearest centre within `gap.max`** will mis-bind when a parameter change moves a whole chain. A metres-and-tier rule (nearest slot of the same tier) is the cheap improvement.
17. **Attribution text must be finalised by Koku** (§0.2), including the West African references and the wording that only composition, not size, is borrowed.
18. **Watershed over-segmentation on wide pockets (§3.3).** Non-maximum suppression over `MIN_COURT_RADIUS` stops two seeds within one room-scale of each other, but a pocket wider than `2 · MIN_COURT_RADIUS` still has room for two peaks with only a shallow dip between them — observed as two or three near-identical basins (widths within ~0.5 ft, same location) reported for one broad, gently-domed court. **A merge-depth threshold was tried and reverted**: two basins merged when the DT at their shared ridge wasn't at least `MIN_COURT_RADIUS` lower than the shallower peak. It transitively re-merged almost the entire enclosed region back into one — A merges with B via a shallow ridge, B merges with C via a different shallow ridge elsewhere, so A and C fuse despite never being compared — because at this field's scale most peaks are only 5–7 ft of DT, and a 5 ft merge depth is comparable to the peaks' own height above zero. The diagnosis: a depth threshold operates at the same scale as the signal it's trying to separate, so there is no depth value that is simultaneously deep enough to merge the redundant near-duplicate and shallow enough not to merge a genuine, adjacent, smaller court. **The fix not yet tried:** merge two basins by the *sightline* hit fraction of their shared boundary, not by DT depth — two peaks with no real enclosure between them (a low-hit-fraction ridge) are one space someone drew a line through, and a genuine throat separating two real courts has a low-hit-fraction boundary precisely because it's a throat (open, per §3.6's own definition), so it won't merge. This reuses the one enclosure definition (§3.1) instead of introducing a second geometric constant, and can't transitively collapse the field the way a depth threshold did, because "is the boundary itself open" is a local, bounded question independent of how deep the neighbouring terrain happens to run elsewhere.
19. **Courts are relational, not positional — omission can't be aimed at a better court.** Tested directly: omitting a mid-chain volume changed the throat count (one throat absorbed the vacated space) but created no new court, because a gap only reads as a court by virtue of what corners it — remove a wall and you as often destroy an existing pocket's enclosure as open a new one, and the two failure modes look identical from the field table (a number goes down). This means oversupply-and-choose (R6, R10) has a real limit: a person can toggle states and watch the numbers respond, but cannot reason from "if I omit this volume, a court will appear here" the way they can reason "if I omit this volume, this room is gone" — the first is emergent and relational across the whole local neighbourhood, the second is direct. The consequence for the interface, not yet designed: the tool may eventually need to show which built volumes are load-bearing *for enclosure* — which walls a given court's `hit` fraction actually depends on — so that omitting toward a better court is a decision a person can make on purpose instead of by trial. This is a design question for Koku, not a build: it implies a new per-court dependency reading (which volumes' removal would drop this court's `hit`), not a small addition to the existing click-to-cycle interaction.

---

## Appendix A — default configuration (paper mode, single parcel)

```json
{
  "version": 2,
  "params": {
    "candidateCount": 10, "seedFootprint": "24x16", "entryBearing": 180,
    "gap": { "min": 4, "max": 12 }, "courtSeedModules": 5,
    "bandHops": [2, 5], "tierRule": "gradient", "wallHeight": 10,
    "rotation": { "angleStep": 5, "offsets": 5, "gapSamples": 3, "rays": 72,
                  "weights": { "enclosure": 1.0, "solar": 0.5, "windCourt": 0.4, "windVolume": 0.2, "chain": 0.2, "sprawl": 0.2 },
                  "solarTolerance": 20, "enclosureTarget": 0.8 },
    "sightline": { "rays": 360, "samplePoints": 5, "horizonFactor": 4, "horizonMin": 40 },
    "extraction": { "closingFactor": 0.5, "exteriorFactor": 1.5, "minCourtRadius": 6 },
    "northBearingOfY": 0,
    "sun": { "lat": 31.9, "lon": -109.1, "utcOffsetHours": -7, "date": "2026-06-21",
             "sampleMinutes": 20, "reportTimes": ["10:00", "14:00", "18:00"], "middayTime": "14:00", "shadeThreshold": 0.5 },
    "wind": { "bearingFrom": 240 },
    "voidTyping": { "Wpass": 8, "HWdark": 2.0, "Wgather": 24, "widthClasses": [3, 8, 24], "shadeClasses": [2, 5] }
  },
  "annotations": []
}
```

Expected at defaults (smoke test — values that are closed-form; nothing about angles or court sizes is):
- Seed `24x16` at the origin, long axis E–W, entry face south, `P0` at (0, +28) (8 ft half-depth + 5 modules).
- Tiers by the gradient rule for a 10-volume chain with no branches: depths 0–1 primary (2), 2–4 habitable (3), 5–9 service (5). Any branch drops one tier. Shapes: bar at even placement indices, square at odd; a branch's first volume square.
- Footprint area of the full field ≈ 2·384 + 3·192 + 5·96 = 1,824 ft²; wall length at all-`full` ≈ 2·80 + 3·56 + 5·40 = 528 ft; envelope side for the development level `round4(√(3·1824)) = 76 ft`.
- `Summary.angleSpreadDeg ≥ 12` (T0.4); ≥ 1 court `cornered` or `enclosed` (Gate 1).

## Appendix B — render.json shape

```json
{
  "units": "ft",
  "site": { "lat": 31.9, "lon": -109.1, "northBearingOfY": 0 },
  "sun": { "date": "2026-06-21", "utcOffsetHours": -7 },
  "masses": [ { "slotId": "V0", "parcelId": "P0", "cx": 0, "cy": 0, "w": 24, "d": 16, "angle": 0, "h": 10, "tier": "primary", "band": "public", "state": "full" } ],
  "voids":  [ { "id": "C0", "level": "parcel", "kind": "court", "type": "yard", "polygon": [[...]], "W": 22.5, "enclosure": 0.71, "porosity": 0.18 } ]
}
```
`cx, cy` are the footprint centre and `angle` is CCW from +x in degrees; the Render Lab rotates the box about its centre. `site` and `sun` are read so both tools agree on where the sun is.
