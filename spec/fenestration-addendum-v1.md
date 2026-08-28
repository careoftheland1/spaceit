# Fenestration addendum — drylands, v1 (experimental)

**Applies to:** compound-lattice spec rev 2.0, Appendix B (`render.json`) and `ui/exports.ts`'s `toBuildit`.
**Status:** proposal — see `fenestration-resolutions-v2.md` for the resolved numbers/rules and the actual build instruction; this document otherwise stands as the mechanism it proposed. Nothing in rev 2.0 changes. This is additive scope for the Space It → Shape It bridge only — the generator, the objective, and the courtyard/void model are untouched.
**Owner of intent:** Koku. **Written:** 2026-08-27.

---

## 1. Why

Today `toBuildit()` (`ui/exports.ts:149`) writes `openings: []` on every volume, unconditionally — the field is typed `never[]`. A Space It export is pure massing: footprint, height, rotation. No door, no window, ever. That's not a bug; nothing in rev 2.0 tries to be a window strategy. But it means every export needs a manual pass in Shape It before it reads as a building rather than a block diagram, and none of the site data Space It already computed — sun, wind, which wall faces the court — carries across to inform that pass.

Separately: this document does **not** reuse the word "opening." `core/voids.ts` already defines `Opening` — a gap in a *courtyard boundary* (breezeway or open run between volumes), read by the boundary walk (§3.5) and by wind (§3.7). That's an exterior-space concept: it describes the yard, not a wall. This addendum is about wall-face fenestration — doors and windows punched into a built volume's own walls, the thing rev 2.0 explicitly disclaims ("no wall openings," §7 scope table both revisions). Reusing "opening" for it would collide with a type that already means something else in this codebase. This document calls the new thing **fenestration** throughout, and proposes `core/fenestration.ts` as its home — a new module, reading `Opening`/void output as one of its inputs, never redefining it.

## 2. What this is not (v1 scope)

Climate drives fenestration strategy hard enough that one ruleset covering drylands, humid tropics, and temperate/humid-continental honestly would be three different design briefs wearing one interface. Rather than build a thin, generic version of all three, v1 builds **one real strategy, for one climate category**, and leaves the interface shaped so a second category is a new strategy module, not a rewrite.

**v1 ships:** a `drylands` strategy — low desert and high desert together, distinguished internally (§4.2). This is also the tool's own default site (`params.ts:141-142`, `lat: 31.9, lon: -109.1` — Chiricahua foothills high desert; the same region See It's default scene text already names), so v1 is designed against the site the tool already assumes when nobody sets one.

**v1 does not ship:** a tropics strategy, a temperate/humid strategy, or any climate auto-detection more sophisticated than the coarse desert check in §4.1. A future strategy is a new file implementing the same `FenestrationStrategy` interface (§6.1) and registered alongside `drylands` — not a branch inside it. Naming the interface and the registration point now is the point of doing this as one document instead of writing `drylands` straight into `toBuildit`.

**Experimental, opt-in, off by default.** This does not change what plain "Export for Buildit" produces. It's a second, clearly-labelled path — `toBuildit({ fenestration: 'drylands' })` or a distinct "Export with fenestration (experimental)" UI action — so the existing export stays exactly as predictable as it is today while this is being judged. Whether it graduates to the default is a decision for after real exports have been looked at in Shape It, not part of this document.

## 3. What's already usable, unmodified

Nothing here needs a new geometry pass over the field. Per built mass (`RenderMass`, `ui/exports.ts:13-25`):

- `cx, cy, w, d, angle` — footprint and rotation. The four wall bearings are `angle`, `angle+90`, `angle+180`, `angle+270` (mod 360), each already labelled a compass side by the same convention Shape It uses on import (`wallNames` in `shapeit/src/App.jsx:1748`: front=S, back=N, right=E, left=W — a volume's own `angle` is what fenestration must resolve into that S/N/E/W frame, since Shape It's wall slots are compass-fixed, not rotation-relative).
- `tier` — `service | habitable | primary`. Already a proxy for "does this volume want to read as a room or as a utility box."
- `band` — `public | domestic | intimate`, derived from `chainDepth` off the entry (`core/accrete.ts:89-90`). Already a privacy gradient: low `chainDepth` (near the seed/entry) is public, deep in a chain is intimate.
- `render.json.site` — `lat, lon`. Latitude is the input that matters here (§4.3); longitude mostly reorients solar noon within the day and doesn't change the strategy. **Not usable as-is: elevation.** `site` has no elevation field, and §4.4's reverse-engineered sizing rule needs one directly, not as a proxy — this is a real, newly-identified gap, not a deferred nice-to-have (§4.2, §9 question 5).
- `render.json.sun` — `date, utcOffsetHours`, already the exact input `core/sun.ts`'s suncalc integration takes.

What's **not** usable as-is: `core/sun.ts` and `core/wind.ts` both currently take a *void's* sample point(s) and report the void's exposure — `shadedHours` for a courtyard, `exposure` for a breezeway opening. Nothing today asks "how much direct sun does *this wall face* see, and when." That's a real new calculation (§6.2), not a relabelling of an existing one — but it's the same sun-position machinery (`core/sun.ts`'s `sunPositionAt`, the same `hourlyIntensity`/shadow-casting the void reading already does) pointed at a wall's outward normal instead of a court's sample point.

## 4. The drylands design brief

### 4.1 The desert check

A coarse, defensible-not-precise gate before the strategy engages at all, so it visibly refuses rather than silently misapplying itself somewhere it wasn't designed for:

```
isAridCandidate(lat) = 15° ≤ |lat| ≤ 40°
```

That's the latitude band where hot-arid and cold-arid (BWh/BWk in Köppen terms) climates cluster globally — it is explicitly not a Köppen lookup, just a cheap guard. Outside that band, the `drylands` strategy declines and export falls back to `openings: []`, unchanged, with a console note (matching `cli/toBuildit.ts`'s existing pattern of reporting skips). Getting this wrong in either direction is recoverable — it's a warning-level gate, not a hard validation error — but it means picking `drylands` on a site in Seattle produces nothing, loudly, instead of a confidently wrong building.

### 4.2 Low desert vs. high desert

Both are arid; they diverge on diurnal swing and winter heating need, and that divergence is exactly what should move the fenestration numbers:

| | **Low desert** (e.g. Phoenix/Tucson basin, ~elev < 3000 ft) | **High desert** (e.g. Chiricahua foothills, ~elev ≥ 3000 ft) |
|---|---|---|
| Design driver | Cooling-dominated nearly year-round; summer heat is the enemy every month | Cooling-dominated in summer, but real heating load in winter; bigger day/night swing |
| South glazing (the only orientation with a real allowance — §4.5) | Lower allowed-percent baseline — daylighting-scale, always shaded | Higher allowed-percent baseline — winter solar gain is worth capturing; shading must be seasonal (deep overhang or deciduous planting reads this as "summer-shaded, winter-open"), not blanket |
| West/east glazing | **Zero, by rule** (§4.5) — a west or east wall gets no window regardless of climate; low afternoon sun angle in a low-desert summer is the single worst source of unwanted heat gain in the region and high desert doesn't earn an exception either. The only things that ever appear on an E/W wall are a courtyard-facing ventilate opening or a program-driven door (§4.5). | Same rule, same reason — no climate split here. |
| North glazing | Small — a reduced fraction of south's allowed percent (§4.5), not zero | Same, slightly larger fraction — still well under south |
| Operable / cross-vent | Lower priority — night flush works, but the diurnal swing is smaller so the payoff is smaller | Higher priority — big diurnal swing makes night-flush cross-ventilation genuinely load-reducing; this is where `core/wind.ts`'s per-wall exposure earns its place in the rule (§6.2) |
| Overall floor-area glazing budget | Lower ceiling | Higher ceiling, concentrated on south |

**Correction — elevation is a real required input, not a deferrable placeholder.** The first draft treated the latitude-offset seam above as a stand-in for elevation, to be swapped later if the strategy proved worth keeping. That's no longer right: §4.4 below reverse-engineers your 12% figure as coming from a methodology (Balcomb/LANL) that takes elevation as a direct input to the calculation, not a coarse proxy for it — so elevation has to be a real field on `render.json.site`, added now, not deferred. Space It has no such field today (`site` is `lat, lon` only); this document doesn't resolve how it's collected (user-entered ft/m, or a lookup from lat/lon against a DEM dataset) — that's a real scoping decision, moved to §9 as a new question rather than left as the old placeholder. Until it exists, the latitude-offset seam (`lat.abs() ≥ 32°` reads `high`) stays as the fallback when elevation isn't supplied, not as the intended long-term rule.

### 4.3 Why latitude, not longitude

You asked which one — latitude. Latitude sets sun altitude and (as a coarse proxy, §4.2) heating-vs-cooling balance; it's the axis climate severity actually moves along. Longitude mostly just shifts solar noon's clock time within the day (folded into `utcOffsetHours` already) and has no independent bearing on how much glass a wall should carry. A real project would eventually want a climate-zone lookup (ASHRAE/IECC) instead of raw latitude — coastal and continental sites at the same latitude diverge — but that's a dataset dependency out of scope for an experimental v1 (§8).

### 4.4 The governing input: glazing percent of floor area

No fixed reference dimension (the first draft's "hero window") drives this any more. The actual governing input is an **allowed glazing percent of the room's floor area**. Floor area is trivial to get: it's the mass's own footprint, `w × d` (`RenderMass`, already in hand, no new geometry).

```
targetGlazingArea = allowedPercent(wall) × (mass.w × mass.d)
```

**Floor area, not wall area, confirmed as the standard basis — for this specific purpose.** You asked to lead with whatever's standard if it differs from your own understanding; it doesn't. There are genuinely two different established metrics, for two different jobs, and they get confused because both are colloquially "glazing percent":

- **Window-to-wall ratio (WWR)** — glazing as a percent of *wall* area. This is the general daylighting/energy-code metric (IECC, ASHRAE 90.1) — how much of a facade is glass, mainly asked for envelope heat-loss/gain accounting and daylighting minimums.
- **South glazing as a percent of *floor* area** — the actual passive-solar direct-gain sizing metric, and the one that applies here. Your own reasoning for it — "floor holds the energy from the wall opening" — is exactly the mechanism: floor area (plus whatever thermal mass sits on/near it) is what a direct-gain system needs to absorb and buffer the solar heat admitted through south glass, so the glass is sized against the mass that has to swallow the gain, not against the wall it happens to sit in. This is the Mazria/Balcomb lineage (Edward Mazria, *The Passive Solar Energy Book*, 1979; J. Douglas Balcomb et al., Los Alamos National Laboratory's *Passive Solar Design Handbook*, DOE, 1980) — LANL work done at Los Alamos, NM itself: high desert, ~35.9°N, ~7300 ft elevation, the same broad climate class as your Chiricahua site, and the origin of most of the passive-solar rules of thumb still cited for the New Mexico/Arizona high desert specifically.

**Reverse-engineering your 12% figure.** The classic version of this rule of thumb, near-universally cited in that lineage, is a two-tier threshold, not a single number:

- **~7% of floor area** — south glazing with *no added thermal mass* beyond ordinary construction (a "sun-tempered" building: free useful heat, low overheat risk).
- **Up to ~12% of floor area** — the ceiling once *adequate thermal mass* is present to absorb the extra gain, before you'd need to engineer dedicated additional mass (a mass floor, a Trombe/water wall) to go further.

12% lands exactly on that second threshold — which fits this vernacular suspiciously well, since rammed earth and lavacrete (`BUILDIT_MATERIAL = 'earth'`, `ui/exports.ts:146` — the only material this pipeline ever exports) *are* the "adequate thermal mass" the rule assumes, structurally, in every wall, with no separate mass element required. That's very likely where your 12% comes from, or at least the tradition it sits inside — worth verifying directly against the Balcomb/LANL numbers (they also publish a more precise Load-Collector-Ratio method, which is where latitude and elevation actually enter as calculation inputs rather than as a rule-of-thumb footnote — insolation intensity rises with elevation, heating load rises with both elevation and latitude-driven winter sun angle, and the two partly offset), rather than taken as confirmed by this document.

`allowedPercent(wall)` is **zero for every wall except south**, by rule (§4.2 — this is the "max glazing should only apply to S" instruction, taken literally: east and west get no percent-driven allowance at all, not a reduced one). North gets a reduced fraction of south's percent — proposed here as roughly half, flagged as inferred rather than stated, since only south and east/west were specified directly (§9, question 2). `tier` and `band` still modulate the south (and north) baseline the way the first draft proposed — `service`/`intimate` shrink it, `primary`/`public` don't — carried over as an assumption, also flagged (§9, question 4), since this round's answer addressed orientation, not whether tier/band still matter.

The actual percent *numbers* — confirmed: **12% for south, at your latitude/elevation** (high desert); low desert's south figure, north's fraction, and tier/band's multipliers are still unset. Flagged as open (§9, questions 1, 2 and 4).

### 4.5 Shape follows area — the vernacular's rule, not a category picker

The first draft picked a shape category (minimize/maximize/ventilate) *before* sizing anything. That's wrong for this vernacular — shape is a **consequence** of how much area `targetGlazingArea` (§4.4) demands, tested against one threshold:

```
width = 1 ft                                  // always the starting assumption
height = targetGlazingArea / width             // = targetGlazingArea, numerically, since width = 1

if height ≤ 6 ft (i.e. targetGlazingArea ≤ 6 ft², the area of a 1×6):
    shape = tall-narrow, 1 ft × height
else:
    shape = square, side = √targetGlazingArea   // still delivers the same target area, just re-proportioned
```

That's the whole rule for a south (or north) wall with a nonzero allowance: **tall and narrow up to 6 ft² of required glazing; a square sized to the same required area beyond that.** Both shapes are clamped to the wall's actual physical dimensions afterward (can't exceed the wall's real length or the volume's real height) — an implementation bound, not a design choice. This directly replaces the earlier categorical minimize/maximize picker; there's no separate "primary/public → square" rule any more; a small `primary` room with a modest allowed percent still comes out tall-narrow, and a large `service` room with enough floor area could in principle cross the 6 ft² line into a square, if its (much smaller) tier-adjusted percent still multiplies out that high. The shape isn't chosen for a tier; it falls out of the area.

**All sills are ground level. Always.** `sillFt = 0` on every window this strategy emits, full stop — no exceptions by tier, band, or orientation. This overrides Shape It's own window default (`SILL = 3` at `shapeit/src/App.jsx:27`); the strategy sets `sill: 0` explicitly on every window entry rather than omitting the field.

**East and west get nothing, by default — two named exceptions.**

1. **A courtyard-facing ventilate opening.** A wall that would otherwise get zero (east, west, or a north wall in a context where north's own allowance doesn't apply) but faces a courtyard gets a low, wide band instead — height capped at **1 ft**, positioned at the floor (not the head), specifically because it's drawing in the court's own cooler air rather than admitting daylight or a view. Its width isn't specified by you directly; proposed here as the same §4.4 mechanism rotated 90° — a small, separate "ventilation percent" of floor area (smaller than south's), divided by the fixed 1 ft height to get width, same clamp rule. Flagged as inferred (§9, question 3).
2. **A program-driven door.** Where a wall is a plausible access point tied to how that room is used — light/air-motivated, not the project's front door (§8) — the strategy can place `type: 'door'` there regardless of orientation and **regardless of the glazing-percent cap**: doors are an explicit exception to §4.4's allowance, sized at a fixed default rather than computed from area — **3 ft wide × 7 ft tall**, ground-level sill, which is this vernacular's default door size (a correction to Shape It's own default of 4 ft × 7 ft — the export sets `width`/`height` explicitly rather than relying on Shape It's fallback, §7). In this vernacular every door is glass, steel-casement — closer to a full window than an opaque door — but Shape It's schema has no material/frame field (`type` is only `'door' | 'window'`), so that's a fixed reading of what this strategy's `type: 'door'` means, not something exported per-opening.

**One opening per wall. Never more.** Confirmed directly: "no wall should ever have more than one." A wall gets at most one entry — a south/north glazed opening (tall-narrow or square, per the area rule above), *or* a ventilate band, *or* a door, never a combination, and not every wall needs one at all. This also resolves how the glazed rule and the ventilate exception interact on the same wall: **a south-facing wall always uses §4.4's area-driven glazed rule, never the ventilate shape**, even when it also faces a courtyard — a generous south window into a courtyard already does the job a low vent band exists to do elsewhere. The ventilate exception only fires on a wall that would otherwise get nothing — an inference, not a direct answer, so it's flagged in §9's resolved-list note above rather than treated as settled.

## 6. Mechanism

### 6.1 Interface (new module, `core/fenestration.ts`)

```ts
export interface FenestrationStrategy {
  id: string;                                  // 'drylands'
  applies(site: { lat: number; lon: number }): boolean;   // §4.1
  plan(mass: RenderMass, walls: WallFace[], allowance: GlazingAllowance, sunBearing: PerWallSun): WallFenestration[];
}

// §4.4 — percents, not dimensions. south's baseline is the only one specified directly by you;
// north/vent are proposed fractions of it (§9, questions 1 and 3).
interface GlazingAllowance { southPercentOfFloorArea: number; northFractionOfSouth: number; ventPercentOfFloorArea: number; tierMultiplier: Record<Tier, number>; bandMultiplier: Record<Band, number> }

type Kind = 'glazed' | 'ventilate' | 'door' | 'none';   // §4.5 — one per wall, never a purpose category chosen up front

interface WallFace { side: 'front' | 'back' | 'left' | 'right'; bearingDeg: number; length: number; facesCourt: boolean }
interface WallFenestration { side: WallFace['side']; kind: Kind; type: 'window' | 'door'; widthFt: number; heightFt: number; sillFt: 0 }
```

`plan()` computes `targetGlazingArea` per wall from §4.4's allowance (zero on east/west by rule; south/north from the percent; tier/band multiplying it), turns that into a shape via §4.5's 6 ft² threshold, and only falls to the `ventilate`/`door`/`none` exceptions where the area rule itself yields nothing. It's pure — it takes what §3 already lists plus one new per-wall sun reading, and returns a plan Shape It's schema (§7) is a direct lowering of. Nothing in `core/accrete.ts`, `core/voids.ts`, or the objective changes; this reads their output. No `count` field this time — §4.5's one-opening-per-wall rule means each wall produces at most one `WallFenestration`, not a repeatable shape along its length.

### 6.2 The one new calculation: per-wall sun exposure

`core/sun.ts`'s integration is void-centred (a sample point in a courtyard). Fenestration needs the same suncalc position/altitude series evaluated against a **wall's outward normal** instead: `facing = max(0, dot(wallNormal, sunDirectionAt(t)))`, integrated over the day the same way `shadedHours` already is, reusing `sunPositionAt` unchanged. This is new code, not a reuse of an existing export — flagged so it isn't assumed free.

Wind reuses `core/wind.ts`'s existing per-bearing `facing`/`sheltered` logic outright (§4.2's high-desert cross-vent weighting reads it directly, no new wind code needed).

## 7. Output — lowering into Shape It's real schema

Confirmed directly against `shapeit/src/App.jsx` (not guessed): an opening there is

```js
{ id, wall: 'front'|'back'|'left'|'right', type: 'door'|'window', pos, width?, height?, sill? }
```

(`front`=S, `back`=N, `right`=E, `left`=W, per `wallNames` at `App.jsx:1748`; `pos` is signed distance along the wall from centre; omitted `width`/`height`/`sill` fall back to Shape It's own defaults — 4ft/7ft head/3ft sill — at `App.jsx:20-28`.)

`toBuildit()` (`ui/exports.ts:151-163`) currently maps one `RenderMass` to one `BuilditVolume` with `openings: []`. With a strategy supplied, that becomes: run `plan()` per mass, convert each wall's single `WallFenestration` (§4.5's one-per-wall rule — at most four per volume, one per side, centred: `pos: 0`) into one `{wall, type, pos: 0, width, height, sill: 0}` entry, skip walls `plan()` returned `'none'` for, and set the result on the volume instead of `[]`. `BuilditVolume.openings`'s type changes from `never[]` to `BuilditOpening[]` only on the experimental path (§2) — the plain export keeps emitting `never[]` unchanged.

Two schema notes specific to the vernacular in §4.5:

- **`sill: 0` is written explicitly**, not omitted — Shape It's own load-time default for an omitted sill is 3ft (`SILL = 3`, `App.jsx:27`), which is exactly wrong for this vernacular, so the field is always present and always zero.
- **A program door is exported as `type: 'door'` with `width: 3, height: 7`** — this vernacular's own default (§4.5), not Shape It's (`OPEN_W = 4`, `HEAD = 7`, `App.jsx:20-27`). The export sets both explicitly rather than omitting them and relying on Shape It's fallback, since the two defaults disagree on width.

## 8. Explicitly out of scope for v1

- **Primary entry sequencing.** §4.5 does let the strategy autonomously place secondary, program/light/air-driven doors (confirmed, §9 resolved question 5 below) — that's in scope, per your note that doors are part of the same glazed system in this vernacular. What's still out of scope is *which wall is the project's front door* — that's a circulation/arrival decision, still left to Shape It, by hand, same as today.
- Any strategy but `drylands` — tropics, temperate/humid-continental, coastal. New modules against the same interface (§6.1), not attempted here.
- Cylinder volumes. Space It's palette is all rectangular (`core/palette.ts`); Shape It's cylinder wall model (angle-based rather than side-based openings) is a separate lowering this doesn't attempt.
- Real elevation/climate-zone data. §4.2's latitude-offset high/low-desert seam is a named placeholder, not a model — first thing to replace if this strategy proves worth keeping.
- Glazing spec (U-value, material, operable vs. fixed hardware) and structural implications (lintels/headers). Sizes and positions only, matching the level of detail Shape It's own opening model already works at.

## 9. Open questions

Your answers across both rounds resolved almost everything mechanical (shape-from-area, one-per-wall, autonomous doors, E/W = zero, floor-area basis, south's high-desert number). What's left is narrower still — mostly numbers, one new required input, and two fractions this document had to infer rather than being told directly.

**Resolved, kept here only as a record of where the answer lives:**

- ~~Tall-narrow's height~~ → §4.5: `height = targetGlazingArea / 1 ft`, directly.
- ~~Hero window as one scalar vs. a `{w,h}` pair~~ → §4.4/§4.5: neither — no governing dimension at all; shape falls out of `targetGlazingArea`.
- ~~Does the strategy ever autonomously place a door~~ → yes, confirmed (§4.5, §6.1).
- ~~One shape per wall, or can they stack~~ → one, never more, confirmed (§4.5).
- ~~Ventilate vs. the orientation rule when a wall qualifies for both~~ → resolved by inference: south always wins on a south wall (§4.5's closing paragraph) — flag me if that inference is wrong, since you didn't state it as directly as the others.
- ~~Floor area or wall area as the percent's basis~~ → floor area, confirmed as the actual standard for this specific purpose (passive-solar direct-gain sizing, not WWR daylighting), not just your own guess (§4.4).
- ~~South's baseline, at least at your own site~~ → 12% of floor area, at your latitude/elevation (§4.4) — reverse-engineered as almost certainly the Mazria/Balcomb "adequate thermal mass" threshold, which rammed earth/lavacrete satisfy structurally.

**Still open:**

1. **South's baseline in low desert.** 12% is confirmed for your high-desert site; low desert's own number (likely lower, per §4.2's qualitative direction, but not quantified) is still unset.
2. **North's fraction of south's percent.** Proposed here as roughly half (§4.4), not stated by you — confirm or replace.
3. **The ventilate exception's own width rule.** §4.5 proposes mirroring §4.4's mechanism at a smaller "ventilation percent," divided by the fixed 1 ft height — but you described *when* a ventilate opening appears, not how its width is set, so this is this document's own guess.
4. **Whether tier/band still modulate the south/north percent**, the way the first draft's tier/band multipliers did, or whether orientation now does all the work and tier/band drop out of sizing (they'd still matter for the door-as-program-access read, separately).
5. **Elevation as a real input, newly required (§4.2).** Not a placeholder any more — the 12% figure's own derivation takes elevation directly, so it needs a real field on `render.json.site`. Undecided: user-entered, or looked up from `lat, lon` against a DEM/elevation dataset — and if the latter, what service/dataset.
6. **Where the exact high/low-desert elevation seam sits**, now that it's a real input rather than the old latitude-offset placeholder (§4.2) — what elevation actually divides the two, for the Balcomb-style calculation to run correctly on either side of it.
7. **UI surface vs. CLI-only for v1** — leaning CLI-only first, per the first draft's reasoning; unaddressed since.

## 10. Acceptance sketch (for whenever this is built — south's high-desert 12% is set; §9's remaining questions still gate the rest)

Run against the tool's own default field and site (`lat 31.9, lon -109.1` — high desert by §4.2; depth-2 defaults):

- No east- or west-facing wall in the export has `type: 'window'`, ever — only `door` or nothing.
- Every exported window has `sill === 0`, with no exceptions.
- Every glazed opening's area (`width × height`) equals its wall's `targetGlazingArea` within rounding — i.e. shape is always a lossless re-proportioning of the same target area, never a category that changes how much area gets through.
- No glazed opening on any wall exceeds `1 ft` width until its target area passes 6 ft², and no wall shows both a `1 × h` and a square — the crossover is a hard switch, not a blend.
- Every `type: 'door'` entry is exactly `3 × 7`, sill `0`, regardless of which wall it's on.
- No single volume has more than one opening on the same wall side, across the whole export.
- The south wall of the `primary`-tier seed volume has strictly more glazing area than its north wall, which has strictly more than either its east or west wall (which should be zero unless a door or ventilate exception fires there).
- Re-running at a non-arid site (e.g. `lat 47.6`) with the same strategy selected produces `openings: []` on every volume and a console note that `drylands` declined, not a silently-applied desert ruleset somewhere it doesn't belong.

No implementation is taken from this document by an agent without it being reviewed first — same as the existing gate addenda's own closing convention.
