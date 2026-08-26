# Compound Lattice — v1 Build Specification (rev 1.3)

**Status:** implementation spec for a working prototype. Committed scope is the core, the gates and the shade model (§7 steps 0–2); the interface and site mode are conditional on what Gate 2b reports.
**Owner of intent:** Koku (earthen builder). **Written:** 2026-08-24.
**Read order for an implementing agent:** §0.4 (Gate 0) → §1 → §2 → §3 → §7. Sections 4–6 and 8 are reference.

Notation: metres throughout. Angles in degrees, compass bearings clockwise from north (0 = N, 90 = E). **Scale** `s` counts up from the terminal unit and has a name at each step: `s = 0` **unit**, `s = 1` **cluster** (a ring of units around a court), `s = 2` **compound** (a ring of clusters around a larger court), `s = 3` **settlement**. **Depth** `D` is the scale of the outermost ring. A **frame** is a square at scale ≥ 1; a **unit** is a square at scale 0, built solid. "Rung" means one scale step. "Element" means a frame or unit sitting in a ring slot. `k` is elements per side of a ring; `g` is the gap between adjacent elements as a fraction of the element edge.

---

## 0. What this is, and where the spec pushes back

### 0.1 The tool in one paragraph

A browser tool that starts from one built square — a unit — and grows it by wrapping rings: k units per side around a court, then k of those clusters per side around a larger court, up to a compound by default and a settlement on request. Ring count and gap are the dials; the growth factor between scales is a result the user watches. Any generated slot can be marked full / scaled / deferred / omitted without changing the rule. Every court is evaluated live — width, enclosure (H/W), shade over the day, wind — and typed by what a person could do in it, so the tool reports whether courts *at the same scale* come out as different kinds of space or as one kind repeated. Its value is not the plan it draws. Its value is that a person drags the ring count and watches a court stop working, with the number that explains why sitting next to it.

### 0.2 Attribution — use this language in any About text, README, or client deck

- The scaling move is borrowed from Ron Eglash, *African Fractals: Modern Computing and Indigenous Design* (1999), the chapter on architecture. Eglash's two central examples are **Ba-ila**, an Ila settlement in southern Zambia (analysed from early-20th-century ethnographic documentation), and **Mokoulek**, a Mofou settlement in the Mandara Mountains of Far North Cameroon. Neither is West African.
- Koku's own reference points are West African compound-courtyard traditions. Name them specifically in the About text once chosen; do not let "African" stand in for a region.
- Eglash's fractal reading of these settlements is influential and contested. Critiques include that recursive structure is identified after the fact by the analyst, that the examples are selected, and that the builders' own design reasoning is not established by the geometry. The tool takes a position on none of that. It borrows a **geometric move** — nested enclosure with a preserved gradient — as a **design vocabulary the designer is choosing**, not as a natural law and not as an ethnographic claim about how anyone else builds.
- In the source cases the gradient encodes seniority and kinship. That is **explicitly not borrowed**. The tool's axis is public → domestic → intimate (alternate readings: serviced → unserviced, loud → quiet). Nothing in the tool should imply the source communities' social order is being modelled.

Suggested one-line credit: *"Scaling vocabulary chosen by the designer, informed by a reading of nested-enclosure settlement patterns (Ba-ila, Zambia; Mokoulek, Cameroon) described in Eglash 1999. The social gradients those settlements encode are not represented here."*

### 0.3 Decisions and pushback

**R1. Recursion runs bottom-up.** The base square is one terminal unit, held constant. Depth wraps rings outward. Depth 0 is one unit — four walls; depth 1 a cluster; depth 2 a compound. The envelope is derived from the unit, never the other way round. A compound grows by accretion; the lattice is a blueprint for growth, so the recursion runs the direction growth runs.

**R2. Ring count and gap are the parameters; the growth factor is derived.** A ring of k elements per side with element edge e and gap g·e has edge `E = e·(k + (k−1)·g)`, so the scale-to-scale growth factor `G = k + (k−1)·g` is not a free choice; a third dial for it would produce overlapping elements or elements floating in the ring. k and g are dialled, per scale (linked by default), and `G` is reported. Ring count is what a builder reasons about — "how many rooms around this court" — and the envelope jumping when it changes is the interaction the tool exists for.

**R3. Growth and gradient — one mechanism for the coarse component, not the fine one.** "Depth from the outer threshold" is one scalar, `thresholdDepth = ringsEntered + Σ localDepth` (§2.4). The coarse component — rings entered — *is* the scale step, and the growth factor is what makes those scales differ physically in W, H/W and shade. The fine component — front-to-back within a ring — is not produced by growth; it can be *coupled* to it (§2.6, mode `unitSize`) but only by a fraction of a rung, because an element one rung larger is the next scale and the ring breaks. So the coupling is capped at half a rung, optional, default 0. A slot carries the two components and their sum; nothing else.

**R4. Differentiation is judged within a scale.** Across scales, courts differ for free: adjacent courts differ in W by exactly G, and with one unit height, in H/W by the same factor. That difference is arithmetic, not evidence, and the tool never counts it. The question the tool exists to answer is whether courts *at one scale* come out different — and with no annotations, the only thing that can make them differ is shade and wind cast by neighbours (§3.6–3.7). Whether that is enough is a measurement, not an argument: Gate 2b reports it, with a stated expectation (§3.8), and nothing after the core is built until that number is in hand. `gradientCoupling` defaults to 0.

**R5. Voids are typed.** `passage`, `seat`, `gather`, `yard` (§3.9). The per-scale headline is the count of distinct types present at that scale. `yard` (small, sun-exposed at midday) exists because the residual case is real and forcing it into `seat` or `gather` would hide exactly what the readout exists to expose.

**R6. Height is one number.** Every built mass is the unit, so wall height is `height.unit`. Between-scale H/W varies by W alone.

**R7. Substitution steps one rung, never more, and holds depth.** An element in conflict is replaced by the element one scale smaller — settlement → compound → cluster → unit — placed at the position that preserves its threshold depth (§2.5.1). A unit is terminal: no rung below, so it omits or defers. If the one-rung substitute still conflicts, it is placed anyway and its *own* elements resolve one rung further down; conflicts cascade down the ladder one rung at a time. Collapsing a compound straight to a unit would skip rungs and read as a grain mistake — the same legibility argument that makes scaling rung-wise at all.

**R8. Depth 2 is the ceiling by default; depth 3 is settlement mode.** With k = 3 the growth factor is 3.4× per scale, so a 4.2 m unit gives a 14 m cluster, a 49 m compound and a 165 m settlement. That is forced by k, not chosen. The depth stepper stops at 2 unless *settlement mode* is on; scales are labelled unit / cluster / compound / settlement everywhere. Depth 3 is Ba-ila; it is in the tool, it is just not what is being designed.

**R9. The default is a test configuration, not a proposal.** Depth 2 at defaults is 64 units and about 1,075 m of 3 m wall — a village. It is the default because within-scale differentiation needs at least two courts at one scale to compare, and depth 1 has one court. Depth 1 — eight units, 134 m of wall — is the scale actually being designed for. Unit count and wall length are shown beside the envelope wherever the envelope is shown, so this is never mistaken.

**R10. Standing items.** The perimeter placement is a regular tiling, which Mokoulek is not (§8). Squares force corners, and corner units (two outer faces) are a square-specific kind of mass, carried as a flag. "Shaded hours" is not "occupiable," so shade is reported at named clock times and plotted. The fine gradient needs a bearing; that is a parameter with a default.

### 0.4 Gate 0 — the acceptance test, implemented before anything else

Automated invariants plus one recorded human sign-off. **No renderer, UI, or void code is written until Gate 0a passes.** All tests run against the pure core (§6.3) via Vitest.

| ID | Test | Method |
|---|---|---|
| T0.1 | **Identity.** `generate({depth: 0})` yields one slot, scale 0, `full`, one volume whose footprint is a `unitEdge` square, zero voids. | automated |
| T0.2 | **Grain invariance.** At every depth 0–3 with `gradientCoupling.strength = 0`, every built mass has edge exactly `unitEdge` (1e-9). What stays fixed as depth grows is the unit. | automated |
| T0.3 | **Envelope.** At depth D, the union of nominal unit footprints has a bounding box of edge exactly `unitEdge · Π_{s=1..D} G_s`, `G_s = k_s + (k_s−1)·g_s`; all outer faces of the outer ring are flush with it. | automated |
| T0.4 | **Degenerate identity.** Depth 1, k = 3, g = 0: the eight units tile the ring band with no overlap and no gap, G = 3, and the court is a square of edge exactly `unitEdge` — the hole in the wall is the unit. "The same idea." | automated |
| T0.5 | **Growth.** Depth 1 at defaults: exactly 8 volumes; one void; W ≥ 2.4 m; ≥ 4 openings of positive width. | automated (needs §3) |
| T0.6 | **Gap does work.** Depth 1, k = 3, g = 0: root void porosity 0, flag `gap_inactive`. Defaults: porosity > 0. | automated (needs §3) |
| T0.7 | **Visual sign-off.** `cli/acceptance.ts` renders depth 0, 1, 2 at defaults **at one scale, the unit the same size in all three**, side by side, to `tests/fixtures/acceptance.svg`. Koku approves; the file becomes the snapshot fixture; any later generator change that alters it fails CI until re-approved. | human, recorded |

Gate 0a = T0.1–T0.4 + T0.7. Gate 0b = T0.5–T0.6 before any UI (§7).

---

## 1. Data model

TypeScript types because the recommended stack is TypeScript (§6); the model is language-neutral. Fields are required unless marked `?`.

### 1.1 Primitives

```ts
type Depth = 0 | 1 | 2 | 3;
type Side = 'S' | 'E' | 'N' | 'W';
type SlotState = 'full' | 'scaled' | 'deferred' | 'omitted';
type Band = 'public' | 'domestic' | 'intimate';
type VoidBand = Band | 'shared';          // root void only
type ScaleName = 'unit' | 'cluster' | 'compound' | 'settlement';   // index = scale

interface Vec2 { x: number; y: number; }  // lattice-local metres. +x right, +y up on paper.
interface Square { cx: number; cy: number; edge: number; }
type Polygon = Vec2[];                    // simple, closed implicitly, CCW
```

Lattice-local coordinates are always axis-aligned. Compass orientation is one number, `northBearingOfY`; sun and wind bearings are converted into lattice space by subtracting it. The lattice is never rotated.

### 1.2 Parameters

```ts
interface Params {
  unitEdge: number;                 // u, metres. Held fixed as depth changes.
  ringCount: [number, number, number];     // k[s-1]: elements per side of the scale-s ring. Integer ≥ 2.
  gapFraction: [number, number, number];   // g[s-1]: gap between adjacent elements in the scale-s ring, as a fraction of the element edge
  linkScales: boolean;              // UI: editing k or g at one scale sets all three. Default true.
  depth: Depth;                     // D. 0..2 unless settlementMode
  settlementMode: boolean;          // allows depth 3. Default false.
  gradientBearing: number;          // compass bearing of the fine (front→back) gradient component
  gradientCoupling: { strength: number; mode: 'gap' | 'unitSize' };   // §2.6. Default {0, 'gap'}
  bandThresholds: [number, number]; // on normalised thresholdDepth, default [1/3, 2/3]
  height: { unit: number; hMin: number; hMax: number };   // §2.7. Default {3.0, 2.4, 4.5}; hMin/hMax only act under unitSize coupling
  northBearingOfY: number;
  sun: { lat: number; lon: number; utcOffsetHours: number; date: string;
         sampleMinutes: number; reportTimes: string[]; middayTime: string; shadeThreshold: number };
  wind: { bearingFrom: number };
  voidTyping: VoidTypingThresholds; // §3.9
}
```

Derived, never stored: `growth[s] = k[s−1] + (k[s−1]−1)·g[s−1]`; ring edge `E[s] = u·Π_{i≤s} growth[i]`; element edge in the scale-s ring `= E[s−1]`; court nominal `C[s] = E[s] − 2·E[s−1]`.

### 1.3 Slot

A slot is a latent position. Every square the generator produces is a slot — root, every element of every ring, including elements inside omitted frames. Annotations attach to slots.

```ts
interface Slot {
  id: string;            // path id: "R"; "R/S1"; "R/S1/W0". Stable within one generation.
  scale: number;         // nominal: root = D, its ring elements = D-1, ..., units = 0
  effectiveScale: number;// after rung-wise substitution. Equals scale for 'full'.
  parentId: string | null;
  ring: {
    side: Side; index: number;   // 0 .. k-1 along the side
    u: number;                   // fractional centre position along the side, (0,1). For re-binding.
    corner: boolean;
    outerFaces: Side[];          // 1 mid-side, 2 corner
  } | null;
  nominal: Square;
  built: Square | null;  // = nominal for 'full'; the substitute's square for 'scaled'; null otherwise
  state: SlotState;
  stateSource: 'default' | 'user' | 'auto' | 'inherited';
  annotation: Annotation | null;
  role: 'frame' | 'unit';
  children: string[];
  ringsEntered: number;  // coarse gradient component. Root-ring elements: 0
  localDepth: number;    // fine component, 0..1 front→back within the parent frame. Root: 0.5
  thresholdDepth: number;// ringsEntered + Σ localDepth of self and ancestors below root (§2.4)
  thresholdDepthNorm: number; // / (2D − 1)
  band: Band;
  flags: SlotFlag[];
}
type SlotFlag = 'conflict_overridden' | 'substitute_conflicts' | 'no_anchor_cleared' | 'cannot_scale_unit' | 'court_collapsed';
```

### 1.4 Annotation

```ts
interface Annotation {
  bind: { slotId: string } | { scale: number; ringPath: { side: Side; u: number }[] };
  state: SlotState;
  reason: { kind: 'preference' | 'obstacle' | 'auto'; obstacleId?: string; note?: string };
  pinned: boolean;       // user: true; auto: false
  anchor?: Vec2;         // for 'scaled': offset of the substitute's centre from the nominal centre. Absent → §2.5.1
}
```

"There's a mesquite here" is `{state:'omitted', reason:{kind:'obstacle', obstacleId}}`. "I want open space here" is `{state:'omitted', reason:{kind:'preference'}}`. Same operation.

### 1.5 Volume

Built units only. Derived from slots.

```ts
interface Volume { slotId: string; footprint: Square; height: number; band: Band; corner: boolean; parentScale: number }
```

### 1.6 Void

Derived (§3), never placed. One per built frame.

```ts
interface Void {
  id: string;            // "V:" + frame slot id
  frameSlotId: string;
  scale: number;         // of the frame; name = ScaleName[scale] + ' court'
  band: VoidBand;
  nominalInterior: Square;
  region: RasterMask; polygon: Polygon; bbox: { min: Vec2; max: Vec2 };
  area: number;
  W: number;             // largest inscribed axis-aligned square
  Wnominal: number;      // C[s]
  H: { mean: number; min: number; max: number };
  HW: number;
  boundary: { wallLength: number; openingLength: number; porosity: number };
  openings: Opening[];
  wind: { exposure: number; shelteredFraction: number };
  shade: ShadeResult;
  type: OccupancyType;   // headline
  classes: { width: WidthClass; enclosure: EnclosureClass; shade: ShadeClass };  // detail
  flags: VoidFlag[];
}
type OccupancyType = 'passage' | 'seat' | 'gather' | 'yard' | 'none';
interface Opening { midpoint: Vec2; length: number; outwardNormal: Side; kind: 'gap' | 'omitted' | 'deferred'; sheltered: boolean }
interface ShadeResult {
  samples: { minutesFromMidnight: number; fraction: number }[];
  daylightHours: number; shadedHours: number; hoursAbove: number;
  atReportTimes: Record<string, number>;
  windows: { from: string; to: string }[];
}
type VoidFlag = 'collapsed' | 'gap_inactive' | 'leaks';
```

### 1.7 Site

Present only in site mode. A paper-mode lattice plus a `Site` is a site-mode lattice; nothing else changes.

```ts
interface Site {
  origin: { lat: number; lon: number };
  northBearingOfY: number;                // overrides Params when present
  boundary?: Polygon;                     // slots outside → auto 'deferred', reason 'obstacle:boundary'
  obstacles: Obstacle[];
  placement: { tx: number; ty: number; rotationDeg: number };
}
interface Obstacle {
  id: string; label: string;
  kind: 'solid' | 'soft' | 'keepout';    // solid: conflicts, not void, casts shadow if heightHint. soft: conflicts, open ground, no shadow (v1). keepout: conflicts only.
  geometry: { polygon: Polygon } | { circle: { c: Vec2; r: number } };
  clearance: number;
  heightHint?: number;
}
```

### 1.8 Lattice (the whole document)

```ts
interface Lattice {
  version: 1;
  params: Params; annotations: Annotation[]; site?: Site;    // saved
  slots: Record<string, Slot>; volumes: Volume[]; voids: Void[]; rings: RingStat[]; summary: Summary;   // derived
}
interface RingStat { scale: number; name: ScaleName; ringEdge: number; elementEdge: number; k: number; gap: number; growth: number; courtNominal: number;
                     count: { full: number; scaled: number; deferred: number; omitted: number } }
interface ScaleSummary {
  scale: number; name: ScaleName;
  voidCount: number;
  types: Record<OccupancyType, number>; distinctTypes: number;
  spread: { W: number; HW: number; shadedHours: number };   // max/min across this scale's voids; 1 when identical
  verdict: 'differentiated' | 'decorative' | 'undefined';  // undefined when voidCount < 2
}
interface Summary {
  envelopeEdge: number; envelopeArea: number; envelopeName: ScaleName;
  unitCount: number; wallLength: number;   // Σ unit perimeters — a count, not a material lens; shown beside the envelope (R9)
  voidCount: number;
  byScale: ScaleSummary[];                 // the headline lives here
  decorativeWithinScale: boolean;          // any scale with verdict 'decorative'
  distinctTypes: number;                   // across all voids — informational only; includes the free between-scale difference
}
```

Saved files contain `version, params, annotations, site?`. Paper output has no `site`; site mode is the same file with `site` added.

---

## 2. Generation algorithm

### 2.1 Validation

Reject: any `ringCount < 2` or `> 12`; any `gapFraction < 0` or `> 1`; `depth ∉ {0..3}`; `depth = 3` without `settlementMode`; `unitEdge ≤ 0`; `gradientCoupling.strength ∉ [0,1]`; `hMin > hMax`.
Flag `court_collapsed` on a frame whose `C[s] ≤ 0` — only possible at k = 2, g = 0 (four corner units touching). Warn when `envelopeName = 'settlement'`.

### 2.2 Root

`E_D = unitEdge · Π_{s=1..D} growth[s]`. Slot `R`: `nominal = {0, 0, E_D}`, `scale = D`, `ring = null`, `ringsEntered = 0`, `localDepth = 0.5`, `thresholdDepth = 0.5`. If `D = 0`, R is a unit and generation ends.

### 2.3 Populating a frame (one ring)

Input: frame F, built square `{cx, cy, E}`, effective scale `s ≥ 1`. Output: its elements at scale `s−1`.

1. `k = ringCount[s−1]`, `g = gapFraction[s−1]`, `G = k + (k−1)·g`.
2. Element edge `e = E / G`. Gap `w = g·e`. The ring closes by construction: `k·e + (k−1)·w = E`.
3. Court nominal `C = E − 2e`.
4. Layout. Sides S and N own corners; E and W hold interior slots. Total `4(k−1)`.
   - Side S, i = 0..k−1: centre `(cx − E/2 + e/2 + i(e+w), cy − E/2 + e/2)`, outer face S; corners SW (i=0), SE (i=k−1).
   - Side N, i = 0..k−1: `(cx − E/2 + e/2 + i(e+w), cy + E/2 − e/2)`, outer face N; corners NW, NE.
   - Side W, i = 1..k−2: `(cx − E/2 + e/2, cy − E/2 + e/2 + i(e+w))`, outer face W.
   - Side E, i = 1..k−2: `(cx + E/2 − e/2, cy − E/2 + e/2 + i(e+w))`, outer face E.
   - `u = (e/2 + i(e+w))/E`. Id `${F.id}/${side}${i}`.
5. Each child: `scale = s−1`, `effectiveScale = F.effectiveScale − 1`, `state = 'full'`, `built = nominal`.
6. Coupling re-layout if `strength > 0` (§2.6).
7. Gradient (§2.4).
8. State resolution (§2.5) **before** recursing — a substitute recurses as its smaller self.
9. Children with `effectiveScale ≥ 1` are frames: recurse using `built` (or `nominal` for deferred/omitted frames; their children inherit the state, `stateSource = 'inherited'`). Children with `effectiveScale = 0` are units.

k and g are exact inputs and G is the exact output. Dragging k re-tiles the ring and moves the envelope; dragging g widens openings and moves the envelope. Both are shown.

### 2.4 Threshold depth — one scalar, two components

`ĝ` = unit vector of `gradientBearing` in lattice space. The **threshold side** of a frame is the side whose outward normal has the largest dot product with `−ĝ`; a reading, not an opening (§8).

For an element with centre `c` in the ring of frame F (centre `cF`, edge E, element edge e):

```
localDepth     = clamp( dot(c − cF, ĝ) / (E − e) + 0.5, 0, 1 )
ringsEntered   = (F is root) ? 0 : F.ringsEntered + 1
thresholdDepth = ringsEntered + Σ localDepth over self and all ancestor elements below the root
thresholdDepthNorm = thresholdDepth / (2D − 1)
band           = norm < t1 ? 'public' : norm < t2 ? 'domestic' : 'intimate'
```

Worked, D = 2: unit at the back of a front cluster: 0 + 1 + 1 = 2. Unit at the front of a back cluster: 1 + 1 + 0 = 2. Back of a back cluster: 3 = max. Compound court: 0.5. A cluster court: cluster.thresholdDepth + 1 + 0.5.

Positional in both components: omitting any slot changes nothing about any other slot's depth; a ring with holes still reads. One field; the growth factor gives the coarse component its physical consequence (R3). The fine axis is inherited unchanged by every sub-frame; the radial alternative is §8.

### 2.5 State resolution and one-rung substitution

Precedence:
1. **Pinned** annotation bound to this slot (by id or re-binding, §2.8). Apply verbatim. `full` on a conflicting slot → keep, flag `conflict_overridden`. `scaled` with an explicit `anchor` → use it.
2. Inherited state from a deferred/omitted parent.
3. Site-mode auto-resolution (only when `site` present):
   a. **Conflict:** the slot's `built` square expanded by each obstacle's `clearance` intersects that obstacle, or lies partly outside `site.boundary` (boundary → `deferred`: the slot is valid, the site doesn't include it yet).
   b. No conflict → `full`.
   c. Conflict on a **frame** at effective scale `s ≥ 1` → **substitute one rung**: the element one scale smaller, edge `e' = nominal.edge / growth[s]`, placed by §2.5.1. `state = 'scaled'`, `effectiveScale = s−1`, `built` = that square, auto annotation `{pinned:false, reason:{kind:'auto', obstacleId}, anchor}`. Then:
      - substitute clear → done; it generates as what it now is (a compound that dropped a rung is a cluster and gets a ring of units; a cluster that dropped a rung is a unit).
      - substitute still in conflict → keep it (flag `substitute_conflicts`) and **cascade**: recurse into it; its own elements are resolved individually against the same obstacles, one rung further down. Never substitute two rungs in one step.
      - after the cascade, if the substitute has no built unit anywhere beneath it → the slot becomes `omitted`, `stateSource='auto'`, flag `no_anchor_cleared`.
   d. Conflict on a **unit** → `omitted`, flag `cannot_scale_unit`. The user can pin `deferred`.
4. Otherwise `full`.

#### 2.5.1 The anchor: hold threshold depth, then hold the ring line

The substitute must sit inside the nominal footprint, so its centre lies in the square `A` of edge `nominal.edge − e'` centred on the nominal centre `c0`. Within `A`:

1. **Hold depth.** The centre must satisfy `dot(c − c0, ĝ) = 0` — the same projection along the gradient axis as the nominal centre, so `localDepth` (and therefore band and threshold depth) is unchanged by the substitution. This line always passes through `c0`, so the candidate set `L = A ∩ line` is never empty.
2. **Hold the ring line.** Rank points of `L` by the length of the substitute's boundary that coincides with the nominal footprint's outer face(s), descending; ties by distance from `c0`, ascending. With `ĝ` axis-aligned: a side-E/W slot lands flush with its outer face; a side-S/N slot lands centred (no point on `L` touches its outer face); a corner slot lands flush with the outer face parallel to `ĝ`.
3. **Clear if possible.** Sample `L` at 9 points, test in rank order; the first clear placement is the anchor. If none clears, take the top-ranked point and cascade (§2.5 c).

Why depth over ring line: the gradient is encoded positionally, so a substitute that slid toward the front to dodge a tree would silently change what it is. Keeping the ring line is second because it is what makes the substitution read as the system responding rather than a mistake. Store `anchor = c − c0`.

A consequence for void extraction (§3.3): under this rule the substitute never touches the nominal footprint's *inner* face, so the strip it leaves between itself and the parent court is always contiguous with that court and merges into it. A user-pinned anchor at the inner face breaks that and is §8.

`deferred` and `omitted` both give `built = null`; omitted is treated as open ground by void extraction (§3.3).

Paper mode uses the same resolver with no obstacles — only pinned annotations and inheritance apply. Identical code path; paper output is valid site input.

### 2.6 Gradient coupling (optional, default strength 0)

`mode` selects which geometry the fine gradient drives. Both re-lay out §2.3 step 4 after depths are known from the uniform layout, one pass; depths are then recomputed.

**`gap`** — gaps narrow toward the back. Per side, each of the `k−1` gaps gets `d` = mean `localDepth` of its two neighbours, weight `ω = max(0.05, 1 − strength·d)`, gap `w_j = w·ω_j·(k−1)/Σω`. Re-place by cumulative sum; corners stay; the side still sums to E.

**`unitSize`** — elements grow toward the back, capped at half a rung: `e_i = e · G^(0.5·strength·d_i)`. Per side `w = (E − Σe_i)/(k−1)`; if `w < 0` the side cannot close — reject with a validation message rather than silently dropping an element. At strength 1 the back element is `√G` × the front (1.84× at G = 3.4). This is the "growth as gradient mechanism" version (R3); the half-rung cap is why the unification is partial. T0.2 is skipped in this mode.

### 2.7 Unit heights

`height = clamp(height.unit · built.edge / unitEdge, hMin, hMax)`. With coupling off this is `height.unit` for every unit — one number (R6). Substitutes that end as units take the same rule.

### 2.8 Regeneration and annotation re-binding

Every parameter change regenerates from scratch (worst case 4·44³ ≈ 340k slots at depth 3, k = 12; in practice < 3,000). Pinned annotations survive by `slotId` match, else by walking `ringPath` scale by scale choosing on each named side the slot with `u` nearest the stored `u` if `|Δu| < 0.5/k`; any failure → **orphaned** (kept, listed, applied to nothing); on success the stored `slotId` and `ringPath` are refreshed. A guess (§8): right for small nudges, wrong when k changes.

### 2.9 Pseudocode

```
generate(params, annotations, site?) -> Lattice
  validate(params)
  growth = derive(params)                    // per scale
  R = rootSlot(params, growth)               // edge = u · Π growth
  slots = {R.id: R}; resolveState(R)
  if depth > 0: populate(R)
  volumes = [toVolume(s) for s in slots if s.role=='unit' and s.built]
  voids   = extractVoids(slots, volumes, site, params)      // §3
  evaluate(voids, volumes, site, params)                    // §3.5–3.9
  return assemble(...)

populate(F):
  s = F.effectiveScale
  (e, w) = (F.edge / growth[s], gapFraction[s-1] · F.edge / growth[s])
  children = layoutRing(F, ringCount[s-1], e, w)
  if coupling.strength > 0: children = relayout(children, F, coupling)
  for c in children:
    assignDepth(c, F)                         // §2.4
    resolveState(c, annotations, site)        // §2.5 — may substitute one rung and cascade
    slots[c.id] = c
    if c.effectiveScale >= 1: c.role = 'frame'; populate(c)
    else c.role = 'unit'
```

---

## 3. Void extraction and evaluation

The anchor of the tool. Everything here is computed from the **built** units, not from the rule. The rule only says where to look.

### 3.1 Approach and why

- **Pure geometric** — rasterise all masses, morphologically close the gaps, flood-fill from outside, take enclosed components. Honest but fragile: one omitted element opens the ring by a whole element width, and any closing radius that seals it also eats the courts one scale down; and it cannot tell a court from a throat without a distance-transform/watershed pass. Right for v2 when existing buildings must form voids.
- **Lattice-seeded, placement-bounded** (chosen) — every built frame proposes a candidate void (its nominal court plus the footprints of its own non-built elements); the actual void is the part of that candidate that is open ground and connected to the frame's centre after subtracting everything actually built. Omissions extend the void; substitutions leave slivers that merge into it; every boundary segment is classified wall or opening by what is really there.

Never leaks, handles omission gracefully. Limitation in the name: voids exist only where frames exist. The gap between two clusters is a throat, not a void; a court formed with a solid obstacle is not found (§8).

### 3.2 Raster

One global raster over the root square plus a `0.1·E_D` margin. Cell `= clamp(E_D/400, 0.05, 0.25)` m. `Uint8Array` masks: `SOLID` (built unit footprints, solid obstacles), `SOFT` (soft obstacles; informational), `OUT` (outside `site.boundary`). Cell-centre sampling: unbiased areas, no polygon clipping. Everything below is integer mask arithmetic.

### 3.3 Extraction, per frame

For each slot F with `role = 'frame'` and `built ≠ null`:
1. `CAND` = cells in F's nominal court (`edge = E − 2e`) ∪ cells in the **nominal** footprint of every child with `built = null` ∪ for every `scaled` child, its nominal footprint minus its built footprint. Children's own courts are not in CAND except via the last clause.
2. `OPEN = CAND ∧ ¬SOLID ∧ ¬OUT`.
3. Seed = cell at F's centre; if ∉ OPEN, nearest OPEN cell in CAND; if OPEN empty → flag `collapsed`, type `none`.
4. `region` = 4-connected component of OPEN containing the seed. Disconnected slivers discarded (area logged if > 1 m²).
5. `polygon` = rectilinear outline of `region` (drawing/export). 6. `bbox`, `area`.

Nesting falls out: a cluster court lies inside the cluster's nominal footprint, which is in the parent ring band, not in the parent court; a parent's CAND includes a child's footprint only when the child is not built.

**What a substitution produces, stated so it is not mistaken for a bug at Gate 5.** A `scaled` slot yields two things. The strip it leaves inside its nominal footprint joins the *parent's* void: under the §2.5.1 anchor the substitute never touches the nominal inner face, so that strip is contiguous with the parent court and step 4 absorbs it — the parent court gets an irregular bay, its area grows, its W barely moves. Separately, if the substitute is itself a frame (a compound slot that became a cluster), it has its own court, extracted by the same rule at its own scale and reported as its own void. The two are not one space: the substitute's own ring of units separates them, exactly as a cluster court is separated from the compound court. The void table shows one row for the parent court (larger, with a bay) and one for the substitute's court (a normal court at the lower scale). Only a user-pinned anchor at the inner face defeats the merge, leaving the strip on the outside of the substitute where it is disconnected and discarded (§8).

### 3.4 Width W

`W` = side of the largest axis-aligned square of cells fully inside `region`, × cell. DP: `dp[i][j] = region[i][j] ? 1 + min(dp[i−1][j], dp[i][j−1], dp[i−1][j−1]) : 0`; `W = max(dp)·cell`. Record the square's location for drawing.

Largest inscribed square rather than bbox width or area^½ because throats, omitted-element extensions and substitution bays inflate those, and H/W asks "how wide is the room part of this void." Ceding a ring element to a tree makes a bigger, more irregular court, not a wider one.

### 3.5 Boundary classification, H, porosity

Walk the boundary of `region`. Neighbour ∈ SOLID → **wall** (attribute to owning volume or obstacle; accumulate `wallLength`, `(height, len)`). Neighbour ∉ SOLID, ∉ region → **opening** (`openingLength`; merge straight runs with one outward side into an `Opening`; `kind` from what lies beyond).

```
H.mean = Σ(height·len)/Σ len over volume-backed wall edges;  H.min, H.max likewise
HW = H.mean / W
porosity = openingLength / (wallLength + openingLength)
```
`wallLength == 0` → `leaks`, `HW = 0`, type `none`. Root void with porosity 0 at depth ≥ 1 → `gap_inactive` (T0.6).

Cross-scale note: the compound court is bounded by the inner-side units of each cluster — the same units that bound the cluster courts. Same H everywhere; H/W differs by W alone, by exactly G between adjacent scales.

### 3.6 Shade

**Sun position.** `suncalc`: `SunCalc.getPosition(date, lat, lon)` → `altitude` (rad), `azimuth` (rad, **from south, positive toward west**); compass bearing toward the sun `β = (azimuth·180/π + 180) mod 360`. Build `date` from `sun.date`, clock time, `utcOffsetHours` (no DST). Dependency-free fallback: `δ = 23.44°·sin(360/365·(N−81))`; `B = 360/365·(N−81)`; `EoT = 9.87 sin 2B − 7.53 cos B − 1.5 sin B` min; solar time = clock + 4·(lon − 15·utcOffset) + EoT min; `H = 15°·(solarHours − 12)`; `sin α = sin φ sin δ + cos φ cos δ cos H`; `cos β = (sin δ − sin φ sin α)/(cos φ cos α)`, `β → 360 − β` when `H > 0`. ~1°.

**Shadow of a unit.** Footprint rect, height `h`, `α > 0`: `L = h / tan α`, `d̂ = −(sin b, cos b)` with `b = β − northBearingOfY`. Shadow = convex hull of `rect ∪ (rect + L·d̂)` — a hexagon. Solid obstacles with `heightHint` cast the same way; soft do not (v1).

**Shaded fraction.** Sun samples sunrise → sunset at `sampleMinutes` (default 20): shaded cells = region cells whose centre is inside any shadow polygon (point-in-convex-polygon, ≤ 8 edges; skip masses whose shadow bbox misses the void bbox). `fraction = shaded/|region|`.

```
daylightHours; shadedHours = Σ fraction·Δt; hoursAbove = Σ [fraction ≥ shadeThreshold]·Δt
atReportTimes = fraction at each reportTimes and at middayTime; windows = maximal runs ≥ threshold
```
**All masses cast onto every void.** Do not short-cut to "own ring only": neighbour shade is the only thing that can differentiate courts at one scale without annotations (R4), and whether it does is what Gate 2b measures.

**Cost.** Tens of ms in a Web Worker at depth 2. Current-slider-time shadow synchronously on every change; full-day integration in the worker, debounced 150 ms, shade columns greyed until it returns.

### 3.7 Wind

Bearing only. Per opening: `facing = max(0, dot(outwardNormal, ŵ_from))`; shelter = march from the midpoint along `ŵ_from` in `cell` steps up to `5·H.mean`, sheltered if a SOLID cell of a volume with height ≥ `0.5·H.mean` is hit.
```
exposure = Σ length·facing·(sheltered ? 0.3 : 1) / (wallLength + openingLength)
shelteredFraction = Σ_windward length·[sheltered] / Σ_windward length   (0 if none windward)
```
Crude, labelled so in the UI. 0.3 / 5H / 0.5H are guesses (§8).

### 3.8 What the numbers are expected to say

**Closed form (Gate 1).** Depth 2, defaults, no annotations: every cluster court `W = 5.88`, `HW = 0.510`; compound court `W = 19.99`, `HW = 0.150`; ratio `= G = 3.40` to cell rounding. Gate 1 fails if these don't match; it is not a judgement on the design.

**The between-scale difference is not evidence.** The compound court is `gather` and the cluster courts are not, by W alone; that follows from G and would be true of any recursion. `Summary.distinctTypes` across all voids therefore reads 2 at depth 2 by arithmetic. It is kept as information and never used as a verdict. The verdict is `byScale[s].verdict`, computed among the voids of one scale only; a scale with fewer than two voids is `undefined`, which is a statement that the question cannot be asked there, not a pass.

**Shading model (Gate 2a — pass/fail).** At the default site, Jun 21, 14:00: solar altitude ≈ 66°, 3 m walls throw ~1.3 m shadows, the 5.88 m cluster courts are ~40% shaded → `yard`. Dec 21, 14:00: altitude ≈ 30°, ~5.2 m shadows, cluster courts ≳ 90% shaded → `seat`. The compound court is `gather` on both dates. If the flip does not happen the shading model is wrong.

**Within-scale differentiation (Gate 2b — reported, not gated).** The number the thesis rests on is `byScale[1]` at depth 2: `spread.shadedHours` and `distinctTypes` across the eight cluster courts. The spec's expectation, stated so that it can be falsified:

- *Geometry.* A cluster court is 5.88 m wide and sits inside its own 4.2 m ring band. The nearest neighbouring caster — the adjacent cluster's units — is 2.86 m (compound gap) + 4.2 m (own band) = 7.06 m from the court's near edge. All units are the same height, so a neighbour's shadow reaches the court only when the shadow length exceeds 7.06 m, and at that length the court's own ring, at 0 m, has already covered the whole 5.88 m court. With uniform height and no omissions, a neighbour's shadow can never reach a cluster court that its own ring has not already filled; the only cross-shading path is a sun ray aligned through one of the court's own 0.84 m gaps.
- *Typing.* The `seat` rule reads 14:00, when shadows are ~1.3 m and no neighbour is within reach on any date. So even if low-sun cross-shading were large it would not change a type.
- *Expectation:* `byScale[1].spread.shadedHours ≈ 1.0` (within a few percent, from the gap alignments) and `byScale[1].distinctTypes = 1` at both solstices → `verdict = 'decorative'`, `decorativeWithinScale = true` at the default paper-mode configuration.

If that holds, it means that in paper mode with no annotations the recursion produces one kind of cluster court repeated, and within-scale differentiation comes only from what the person does to the lattice — omissions (which let neighbour shade in and change W), deferrals, and the fine-gradient coupling — or from the site. Those are §7 steps 4, 5 and 7. The decision after 2b is therefore not "is the model wrong" but "is a lattice whose differentiation is authored rather than generated the tool that is wanted" — and, separately, whether the typing rule should read low-sun hours (`hoursAbove`, `windows`) rather than 14:00 alone so that any low-sun spread can register as a type. Neither is decided here. The 2b report should print the spread, the type histogram, the verdict, and the per-court `shadedHours` list, as the first and largest thing in the CLI output.

### 3.9 Typing and classification

**Occupancy type** — first match wins; thresholds in `params.voidTyping`:

| Order | Type | Rule (defaults) | Reading |
|---|---|---|---|
| 1 | `none` | collapsed or leaks | not a void |
| 2 | `passage` | W < 2.4 m **or** H/W > 2.0 | too narrow or too dark to stay |
| 3 | `gather` | W ≥ 7 m | large, open ground; occupiable at the margins of the day — read `windows` |
| 4 | `seat` | shade fraction at `middayTime` ≥ `shadeThreshold` | small, shaded at midday; a place to sit |
| 5 | `yard` | else | small, sun-exposed at midday; a work court |

Note the order: `gather` is decided by width before shade is consulted, so voids at different scales are typed apart by W alone. That is why type counts are only compared within a scale.

**Metric classes** — detail: width `sliver/passage/court/plaza` at 0.9 / 2.4 / 7 m; enclosure `open/semi/enclosed/well` at H/W 0.3 / 0.6 / 1.2 (the `enclosed` band is roughly where hot-arid courtyard literature points — verify, e.g. Reynolds *Courtyards* 2002, before quoting a number); shade `exposed/partial/sheltered` at hoursAbove 2 / 5.

**Summary.**
```
for each scale s with at least one void:
  byScale[s].types        = histogram of Void.type (≠ 'none') over voids at scale s
  byScale[s].distinctTypes = keys with count > 0
  byScale[s].spread.*     = max/min of W, HW, shadedHours over those voids (1 when identical)
  byScale[s].verdict      = voidCount < 2 ? 'undefined' : distinctTypes === 1 ? 'decorative' : 'differentiated'
decorativeWithinScale     = byScale.some(v => v.verdict === 'decorative')
distinctTypes             = keys with count > 0 across all voids     // informational only
```

---

## 4. Parameter definitions

| Parameter | Unit | Range | Default | What it does spatially |
|---|---|---|---|---|
| `unitEdge` (u) | m | 2–9 | **4.2** | Edge of the terminal unit. Held fixed. Everything grows from it. |
| `ringCount[s−1]` (k) | integer | 2–12 | **3** | Elements per side of the scale-s ring. Sets the growth factor `G = k + (k−1)g` and the court width `E_s − 2E_{s−1}`. The dial a builder reasons with. |
| `gapFraction[s−1]` (g) | fraction of element edge | 0–1 | **0.2** | Gap between adjacent elements. Sets openings (porosity, wind, low sun) and contributes `(k−1)g` to G. |
| `linkScales` | bool | – | **true** | Edit k/g once for all scales. Unlink for per-scale values. |
| `depth` (D) | – | 0–2 (3 in settlement mode) | **2** | Rings wrapped around the unit. Never moves the unit; grows the envelope. The default is a test configuration (R9). |
| `settlementMode` | bool | – | **false** | Enables depth 3. |
| *derived* `growth[s]` | × | – | 3.4 at defaults | Scale-to-scale envelope factor. Reported, not dialled. |
| `gradientBearing` | compass ° | 0–360 | **0** (front south, back north) | Fine gradient axis. No geometric effect unless coupling > 0. |
| `gradientCoupling` | {strength, mode} | 0–1; gap/unitSize | **{0, gap}** | Fine gradient drives gaps, or element size (half-rung cap). |
| `bandThresholds` | on thresholdDepthNorm | 0–1 | [1/3, 2/3] | Public / domestic / intimate cuts. |
| `height.unit` | m | 2–6 | **3.0** | Wall height. The one height in the model. |
| `height.hMin/hMax` | m | – | 2.4 / 4.5 | Envelope under unitSize coupling only. |
| `northBearingOfY` | compass ° | 0–360 | **0** | Compass direction of lattice +y; site placement rotation sets it. |
| `sun.lat/lon/utcOffsetHours` | – | – | **31.9, −109.1, −7** (set per site) | |
| `sun.date` | date | – | **06-21** | Presets Jun 21 / Sep 21 / Dec 21. |
| `sun.sampleMinutes` | min | 5–60 | **20** | |
| `sun.reportTimes`, `middayTime` | HH:MM | – | **10:00, 14:00, 18:00; 14:00** | |
| `sun.shadeThreshold` | fraction | 0–1 | **0.5** | |
| `wind.bearingFrom` | compass ° | 0–360 | **240** (placeholder) | |
| `voidTyping` | thresholds | – | §3.9 | |

Interactions worth knowing:
- k and g both move the envelope; only g moves porosity. At k = 3, g from 0 → 0.2 takes G from 3.0 to 3.4 and the court from 4.2 to 5.88 m — the gap widens the court as well as the openings, because the ring gets longer.
- `depth` never changes an existing court; it adds a larger court around everything.
- The `seat`/`yard` boundary moves with `sun.date`. Intended.

---

## 5. Interface specification

Conditional scope (§7). One page, no navigation; rule and consequence always visible together. Three columns on desktop; stacked plan → voids → parameters on narrow screens.

### 5.1 Left: parameters (the rule)

- `unitEdge` slider; **`ringCount` stepper** and **`gapFraction` slider** with a *link scales* toggle (unlinked → one row per scale ≤ depth); `depth` stepper 0–2 with a *settlement mode* switch that unlocks 3; `gradientBearing` dial; coupling strength + mode; `height.unit`; `northBearingOfY` dial (hidden in site mode); `wind.bearingFrom` dial.
- Under k/g: **`growth 3.4× · cluster 14.28 m · court 5.88 m`**, per scale when unlinked. This is the result the user watches move.
- Under depth: **`compound · envelope 48.6 m · 64 units · 1,075 m wall`** — unit count and wall length always beside the envelope (R9); amber `settlement` at depth 3.
- Sun block: lat/lon, date presets, UTC offset. Mode toggle **Paper / Site**.
- Every change regenerates and re-renders synchronously (< 50 ms for generation + voids + one shadow sample). Full-day shade in a worker.

### 5.2 Centre: plan (the consequence, spatially)

SVG, north-up in site mode, lattice-up in paper mode; compass rose; scale bar. **Zoom-to-unit by default**: the unit is drawn the same on-screen size at every depth, so stepping depth grows the drawing outward; zoom-to-envelope as a toggle.

Drawing conventions (fixed):
- **Units** (`full`, `scaled`): solid fill, heavy outline, tint by `parentScale` so clusters read as groups. At depth 0: a square with four heavy edges — four walls.
- **Scaled**: the substitute drawn as what it is (unit or cluster), plus the nominal footprint as a thin dashed outline; the anchor offset visible by construction.
- **Deferred**: nominal footprint dashed, no fill. **Omitted**: dotted ghost at low opacity. Never invisible.
- **Voids**: region polygon, faint fill by `type` (four tints), largest inscribed square as a hairline inset, openings as boundary ticks, threshold side chevron.
- **Gradient** toggle: paint by `thresholdDepthNorm` or by `band`. Default band.
- **Shadows**: at the time-slider value, shadow polygons of all units as a translucent overlay.
- **Obstacles** (site): solid hatched, soft green stipple, keepout red dashed; boundary heavy grey.
- **Hover**: unit → id, ring scale name, edge, height, band, ringsEntered / localDepth / thresholdDepth, state, reason. Void → its row highlights, and vice versa.

Under the plan: **time-of-day slider** 05:00–21:00, 10-min steps, sunrise/sunset ticks, altitude/azimuth readout.

Interactions: click a unit or cluster to cycle full → deferred → omitted → full; right-click / long-press for state, `scaled` with an explicit anchor (drag the substitute inside the nominal footprint; the UI snaps to the depth-holding line unless Shift is held), note, pin/unpin. Orphaned annotations in a tray. **Compare** toggle: a second plan at a parameter snapshot, same scale, side by side.

### 5.3 Right: numbers (the consequence, numerically)

**Ring table**, one row per scale 1..D:

| scale | name | ring edge | element | k | gap | growth | court nominal | full | scaled | deferred | omitted |

Footer: `units N · wall length L m · envelope E m (name)`.

**Void table**, one row per void, grouped by scale name:

| void | court | band | **type** | W | area | H | H/W | porosity | shade 10 / 14 / 18 | shaded h | windows | wind |

Row select → **void detail**: shade curve with report times and threshold marked, openings list, bounding units, flags, metric classes.

### 5.4 The headline: distinct types, per scale

One line per scale that has voids, above the void table, always visible:

> **cluster courts · 8 voids · 1 type: yard ×8 · shade spread 1.02× — decorative**
> **compound court · 1 void · gather — n/a (one void)**

A scale reads amber with **"recursion is decorative at this scale"** when its verdict is `decorative`; grey with **"n/a"** when `undefined`; green with **"differentiated"** otherwise. There is no lattice-wide verdict line: the count of types across scales includes the difference that G guarantees and would read as a finding when it is arithmetic. The all-voids `distinctTypes` and the per-scale W / H/W spreads live in a tooltip on the scale line.

### 5.5 Persistence and export

State `{params, annotations, site?}` → JSON, mirrored into the URL hash (compressed); a link is a starting point. Export **JSON**, **SVG** (plan at slider time), **CSV** (ring table, void table, and the `byScale` summary as a third block), **render.json** (units as `{x, y, w, d, h, parentScale, band, slotId}` boxes, void polygons with type, sun/site) for the Three.js render tool. Import JSON (paper or site); a paper file loaded in site mode keeps the site and placement.

### 5.6 Site panel

Origin lat/lon; north bearing; boundary (paste or draw); obstacles (circle/polygon, kind, clearance, label, height for solid; drag to move); lattice placement (drag root, rotation dial). Resolution automatic; a log lists it ("R/N1 (cluster) → unit, depth held, anchor (+0, −0): mesquite-3"; "R/E1/S0 (unit) omitted, cannot scale: mesquite-3").

### 5.7 Not on screen in v1

No 3D, no wall openings, no circulation, no room labels, no terrain, no material picker. Wall length is presented as a count.

---

## 6. Suggested stack

**TypeScript + Vite; dependency-free core; SVG plan; Web Worker for shade; no framework required (Preact/Solid if wanted); Vitest for the gates.**

1. **Browser.** "Drag and watch," and hand a client a starting point. A URL opening to a live plan does both; nothing that needs an install does the second. Rhino/Grasshopper is stronger for downstream geometry and is a natural v2 export target, but the wrong host for a shareable teaching instrument.
2. **Pure core.** `core/` takes `Params + Annotations + Site?` → `Lattice`; no DOM; only `suncalc`. This is what lets the existing Three.js Render Lab consume the same generator (directly or via `render.json`), what runs the gates in CI without a browser, and what makes a port mechanical. It is also what makes the committed scope (§7) deliverable with no UI at all: the core plus two CLI scripts is the whole experiment.
3. **SVG, not Three.js or Canvas, for the plan.** ≤ a few thousand shapes; DOM hit-testing free; vector export for clients. Three.js buys nothing in 2D; Canvas only above ~50k elements. The Render Lab stays the 3D view.
4. **Raster masks, not polygon clipping.** Typed-array arithmetic: simpler to get right, tolerant of degenerate geometry, fast enough. `polygon-clipping` is the swap if exact areas are ever needed.
5. **Worker** for full-day shade only; everything else synchronous so the slider feels attached to the plan.
6. **No framework by default.** One immutable state object; UI re-renders from `Lattice`.

Dependencies: `suncalc`, `vitest`; optional `preact`/`solid-js`, `lz-string`. Budget: generation + voids + one shadow sample < 50 ms at depth 2, < 200 ms at depth 3; full-day shade < 1 s in the worker at depth 2; if depth 3 blows it, coarsen the raster first.

```
/core   params.ts  lattice.ts (§2.2–2.4, 2.6, 2.7, 2.9)  resolve.ts (§2.5, 2.8)  raster.ts
        voids.ts (§3.3–3.5, 3.9)  sun.ts (§3.6)  wind.ts (§3.7)  summary.ts  export.ts
/cli    acceptance.ts (T0.7)   gate2.ts (prints the 2a result and the 2b report, §3.8)
/tests  gate0  gate1  gate2a  voids  sun  resolve  rebind  fixtures/acceptance.svg
/ui     app.ts  plan.ts  tables.ts  controls.ts  site.ts  worker.ts        — conditional scope
```

---

## 7. Build order

**Committed scope: steps 0–2.** The core, the gates and the shade model, with no UI. That is the whole experiment. **Conditional scope: steps 3–8**, decided by Koku after reading the Gate 2b report; they are worth building only if the within-scale numbers, or a deliberate decision about authored differentiation (§3.8), say the recursion is doing spatial work. Steps 0–3 are ordered; 4–8 may be reordered.

| Step | Build | Gate |
|---|---|---|
| **0** | `params.ts`, `lattice.ts` (no resolve, no voids), `cli/acceptance.ts`. | **Gate 0a:** T0.1–T0.4 pass; T0.7 rendered, approved, committed. |
| **1** | `raster.ts`, `voids.ts` (extraction, W, boundary, H, porosity, metric classes; typing without shade), `summary.ts` with `byScale`. | **Gate 0b:** T0.5, T0.6. **Gate 1:** §3.8 closed form at depth 2 defaults: W 5.88 / 19.99, HW 0.510 / 0.150, ratio 3.40. |
| **2** | `sun.ts`; typing complete; `cli/gate2.ts`. Unit test against known solar positions (default site Jun 21 noon ≈ 81.5°, Dec 21 ≈ 34.7°). | **Gate 2a — shading model, pass/fail:** the §3.8 solstice flip. Jun 21: cluster courts `yard`, compound `gather`; Dec 21: cluster courts `seat`. Snapshot-tested. **Gate 2b — differentiation, reported not gated:** `byScale[1]` at depth 2 defaults on both solstices — `spread.shadedHours`, `types`, `distinctTypes`, `verdict`, and the eight per-court `shadedHours` values — printed first and largest by `cli/gate2.ts`, alongside the §3.8 expectation so the agreement or disagreement is visible in one screen. No pass/fail. **Stop here and hand the report to Koku.** |
| **3** | `ui/`: parameters with growth and envelope/unit/wall readouts, SVG plan with zoom-to-unit, ring table, void table, per-scale headline, time slider with live shadows, worker, URL state. | **Gate 3:** step k 2 → 5 at depth 2: plan re-tiles, growth readout, both court rows and both headline lines update per step; step depth 0 → 2: the unit stays the same size on screen and rings appear around it. By hand. |
| **4** | Paper-mode slot states, annotations, inheritance, re-binding, orphan tray. | **Gate 4:** omit one ring unit at depth 1 → root void area grows, W barely changes, one `omitted` opening. At depth 2, omit the west-side unit of one cluster → that cluster court's `shadedHours` diverges from the other seven (neighbour shade enters through the omission) and `byScale[1].spread.shadedHours > 1`. g ±0.05 → annotation survives; k 3 → 5 → orphaned and listed. |
| **5** | Site mode: `Site`, panel, obstacles, boundary, placement, `resolve.ts` with one-rung substitution, §2.5.1 anchor, cascade, log. | **Gate 5:** depth 2, 3 m-radius soft obstacle over a side-E cluster slot → cluster becomes a unit flush with the outer E face, same `localDepth` as the nominal; the compound court row gains a bay (area up, W unchanged within 2%); no extra void row. Move the obstacle onto the unit's spot → cascade: unit omitted, slot `omitted` with `no_anchor_cleared`. Depth 3 (settlement mode), obstacle over a compound slot → becomes a cluster (not a unit) with its own court row at cluster scale; its units resolve individually. Depth 1, obstacle over a unit → `cannot_scale_unit`. Pin `full` → `conflict_overridden`. Paper JSON loaded into site mode → identical lattice, now annotated. |
| **6** | `wind.ts`. | **Gate 6:** depth 2, wind from 240°: leeward cluster courts `shelteredFraction > 0`, windward 0. |
| **7** | Gradient coupling, both modes. | **Gate 7:** gap mode, strength 1, depth 1: front gaps > back gaps, back porosity ≈ 0, T0.2/T0.3 hold. unitSize, strength 1: back element = √G × front, ring closes (T0.3 holds, T0.2 skipped); at depth 2, `byScale[1].verdict` is no longer `decorative` on at least one solstice (taller back units shade differently). |
| **8** | Exports, Compare. | Render Lab opens `render.json`; units as boxes at the right heights and positions. |

If step 3 is built, a working prototype exists at its end; 4–8 make it the tool the brief describes.

---

## 8. Open questions and known weak points

1. **Whether authored differentiation is acceptable.** §3.8 expects paper mode at defaults to be decorative within scale, with differentiation arriving only through omissions, coupling, or the site. That is a question about what the tool is for, answered after Gate 2b, not a modelling defect. The candidate remedies are all already in the conditional scope.
2. **Typing reads midday only.** The `seat` rule reads 14:00; cross-shading acts at low sun. If low-sun differences are meant to count as differences in *kind*, the rule needs `hoursAbove` or `windows` as an input. Decide with (1).
3. **Radial vs global fine gradient.** v1 inherits `gradientBearing` unchanged into every sub-ring; in the sources each sub-enclosure faces its parent's shared space. `gradientAxisMode: 'global' | 'towardParent'` is a one-line change in §2.4 and §2.5.1 (the depth-holding line rotates with it). Decide after Gate 3, by looking.
4. **The threshold has no opening.** Depth is measured from a side; nothing guarantees a gap there (k = 3 puts an element mid-front). Whether the generator should force a front opening is a design question about what the front *is*. Left as a reading.
5. **No sub-units (R7).** A unit in conflict omits or defers. Sub-units would extend the ladder below the terminal; not designed in.
6. **Voids exist only where frames exist.** Throats between clusters and enclosures formed with obstacles are not voids. v2: geometric extraction with a watershed, or a hybrid.
7. **Pinned inner-face anchors strand the substitution strip.** §3.3 relies on the §2.5.1 anchor never touching the nominal inner face. A user who pins a substitute against the inner face leaves the open strip on the far side, disconnected from the parent court and discarded. Either the UI should refuse that anchor or extraction should union discarded slivers into the nearest void; neither is done in v1.
8. **Height is one number (R6).** Honest for the model; a real compound has a granary and a hall. Per-unit `heightOverride` via annotation is the smallest extension; height following `thresholdDepth` is the coupling version and belongs beside §2.6.
9. **Per-scale k and g.** Linked by default so "one rule" holds; unlinking gives a different growth factor per scale, which is expressive but no longer a single recursion. Whether to allow it in client-facing exports is a product call.
10. **Annotation re-binding by `(side, u)`** works for small nudges and orphans when k changes. A metres-based rule would be more forgiving.
11. **Shade is flat-ground, wall-only, no vegetation, no reflection.** Soft-obstacle canopy shade is the most useful next addition.
12. **Wind is a bearing and a ray march.** Treat the column as ordinal.
13. **Typing thresholds are guesses; `yard` is an invention.** Verify the `enclosed` H/W band against actual courtyard-microclimate sources before it appears in client-facing text.
14. **Regular ring tiling.** Irregular placement — jitter, rule-based omission, unequal per-side counts — is what Mokoulek looks like. A placement-rule question; `Slot.ring.u` anticipates it.
15. **Substitute cascade depth.** On a large obstacle the cascade can leave a cluster with two units built and six omitted. Correct by the rules and possibly ugly; a `minBuiltFraction` below which the whole substitute is omitted is an easy knob if it proves so.
16. **Circles and mixed vocabularies** are neither designed in nor out: only the DP in §3.4 (→ inscribed circle) and the ring layout in §2.3 (→ arc layout, where `G` becomes a circumference relation) depend on the square.
17. **Attribution text must be finalised by Koku** (§0.2).

---

## Appendix A — default configuration (paper mode)

```json
{
  "version": 1,
  "params": {
    "unitEdge": 4.2,
    "ringCount": [3, 3, 3], "gapFraction": [0.2, 0.2, 0.2], "linkScales": true,
    "depth": 2, "settlementMode": false,
    "gradientBearing": 0, "gradientCoupling": { "strength": 0, "mode": "gap" },
    "bandThresholds": [0.3333, 0.6667],
    "height": { "unit": 3.0, "hMin": 2.4, "hMax": 4.5 },
    "northBearingOfY": 0,
    "sun": { "lat": 31.9, "lon": -109.1, "utcOffsetHours": -7, "date": "2026-06-21",
             "sampleMinutes": 20, "reportTimes": ["10:00", "14:00", "18:00"], "middayTime": "14:00", "shadeThreshold": 0.5 },
    "wind": { "bearingFrom": 240 },
    "voidTyping": { "Wpass": 2.4, "HWdark": 2.0, "Wgather": 7,
                    "widthClasses": [0.9, 2.4, 7], "enclosureClasses": [0.3, 0.6, 1.2], "shadeClasses": [2, 5] }
  },
  "annotations": []
}
```

**The default depth is a test configuration, not a proposal.** Depth 2 exists as the default because within-scale differentiation needs at least two courts at one scale; depth 1 is the scale being designed for.

Expected derived values (smoke test), G = 3 + 2·0.2 = 3.4 at every scale, unit perimeter 16.8 m:
- **Depth 0 — unit:** one 4.2 m square, height 3.0 m. Envelope 4.2 m; 1 unit; 16.8 m wall. No voids.
- **Depth 1 — cluster:** ring edge 14.28 m; element 4.2 m; gap 0.84 m; court W 5.88 m, area 34.6 m²; H/W 0.510 → `semi`, `court`; Jun 21 14:00 ≈ 40% shaded → `yard`; Dec 21 → `seat`. Envelope 14.28 m; **8 units; 134 m wall.** `byScale[1].verdict = 'undefined'` (one void).
- **Depth 2 — compound:** ring edge 48.55 m; element 14.28 m; gap 2.86 m; compound court W 19.99 m, H/W 0.150 → `open`, `plaza`, `gather`; 8 cluster courts as above; HW ratio 3.40 = G. Envelope 48.55 m; **64 units; 1,075 m wall — a village.** Expected `byScale[1] = { voidCount 8, types {yard: 8}, distinctTypes 1, spread.shadedHours ≈ 1.0, verdict 'decorative' }`, `byScale[2].verdict = 'undefined'`, `decorativeWithinScale = true`; all-voids `distinctTypes = 2` (informational).
- **Depth 3 — settlement (mode only):** ring edge 165.1 m; 512 units; 8,602 m wall; settlement court 68.0 m.
- **Degenerate (T0.4):** k = 3, g = 0 → G = 3, cluster 12.6 m, court 4.2 m = u.

## Appendix B — render.json shape

```json
{
  "units": "m",
  "site": { "lat": 31.9, "lon": -109.1, "northBearingOfY": 0 },
  "sun": { "date": "2026-06-21", "utcOffsetHours": -7 },
  "masses": [ { "slotId": "R/S0/S0", "x": -24.27, "y": -24.27, "w": 4.2, "d": 4.2, "h": 3.0, "parentScale": 1, "band": "public", "state": "full" } ],
  "voids":  [ { "id": "V:R", "scale": 2, "type": "gather", "polygon": [[-10.0,-10.0],[10.0,-10.0],[10.0,10.0],[-10.0,10.0]], "W": 19.99, "HW": 0.150 } ]
}
```
`x, y` are the min corner of the footprint. The Render Lab's time-of-day lighting should read `site` and `sun` so both tools agree on where the sun is.
