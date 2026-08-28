# Fenestration addendum — resolutions and build instruction (v2)

**Applies to:** `fenestration-addendum-v1.md`, which is otherwise correct and stands. This document resolves its §9 open questions, corrects two errors, and fixes one dead branch. Nothing in compound-lattice spec rev 2.0 changes.

**Build this.** v1 was written as a proposal awaiting answers; the answers are below. Implement the addendum with these resolutions folded in. Still experimental and opt-in, still CLI-first — the plain export path is untouched.

---

## 1. Corrections to v1

**1.1 — 12% is a hard ceiling, not a mass-dependent one.** §4.4 states that 12% is the limit "before you'd need to engineer dedicated additional mass to go further." That is wrong. The published rule gives 12% of floor area as the maximum for south glazing *regardless of how much thermal mass is present* — past it the problems are glare and fabric fading, which mass does not fix. Going higher requires a different system type (sunspace, Trombe wall), not more mass. Correct the sentence; the number is unaffected.

**1.2 — North's fraction is a third, not a half.** §4.4 proposes north at roughly half of south's percent, flagged as inferred. The same Mazria/Balcomb lineage gives explicit orientation limits: north and east not exceeding 4% of floor area, west not exceeding 2%. So north is **one third of south's percent**, not one half.

Note in §4.5 that the E/W = zero rule is a deliberate tightening of a published limit (4% east, 2% west) rather than an invented constraint. It is the right direction for hot-arid and worth stating as a decision rather than leaving it looking like the only option.

## 2. The dead branch — §4.5's tall-narrow shape can never fire

The shape threshold is 6 ft² of target glazing. At 12%, that requires a floor area of 50 ft² or less. The palette's smallest entries are 10×10, 8×12 and 6×16 — 96 to 100 ft². Every volume therefore lands at 11.5 ft² minimum and every window comes out square. The 1 ft-wide tall-narrow shape, which is the distinctive element of this vernacular, never gets built.

**This resolves §9 question 4 by force: tier and band multipliers stay.** They are not optional refinement — without them §4.5's shape rule has an unreachable branch.

For tall-narrow to appear on the smallest volumes, the combined multiplier must reach about **0.52 or below**. Proposed values, to be treated as a starting point and reviewed against real exports:

```
tierMultiplier:  service 0.5,  habitable 0.8,  primary 1.0
bandMultiplier:  public 1.0,   domestic 0.9,   intimate 0.8
```

A service volume in an intimate band gets 0.5 × 0.8 = 0.40, well under the threshold — tall-narrow. A primary public volume gets 1.0 — square. That is the intended reading of the vernacular: utility and privacy produce slots, primary public rooms produce openings.

**Add an assertion to the acceptance list:** across a default depth-2 export, at least one volume produces a tall-narrow window and at least one produces a square. If either is absent, the multipliers are wrong and the shape rule is decorative.

## 3. The unused sun input — wire it in

§6.1 threads `sunBearing: PerWallSun` into `plan()`, and §4.4's formula never uses it. The parameter is currently passed and ignored.

This matters more here than in an ordinary building. The 7–12% rule was derived for a freestanding house with an unobstructed south face. This compound shades itself by design — a south wall facing into a cornered court receives a fraction of the winter sun the rule assumes. Space It already computes shade, so this is the one place the tool can do better than the rule of thumb instead of merely applying it.

```
targetGlazingArea = allowedPercent(wall)
                  × (mass.w × mass.d)
                  × winterSunFactor(wall)
```

where `winterSunFactor` is that wall's actual December-solstice direct-sun exposure (from §6.2's per-wall normal calculation) as a fraction of what an unobstructed wall at the same bearing would receive, **clamped to [0.5, 1.0]**.

The clamp matters. A fully shaded south wall should still get daylight, so the factor never drives glazing to zero; and the factor never exceeds 1, so it can only reduce the published percent, never inflate it. Report the computed factor per wall in the CLI output so it can be checked against the plan.

## 4. Low desert — §9 question 1

No usable figure exists in the literature. The hot-arid research is window-to-wall ratio, simulation-based, and for insulated air-conditioned buildings; it does not convert to floor-area basis for uninsulated earthen mass, and it disagrees with itself across studies. So this is our own recommendation, made deliberately rather than defaulted into.

**Low desert = 7% of floor area.**

Do not invent a third number. The Mazria/Balcomb rule already has two rungs — 7% sun-tempered, 12% with mass — and this strategy already has two climate tiers. Map them onto each other. Low desert takes the sun-tempered rung: enough south glass for useful winter gain and daylight, low enough that overheating is not mass-dependent. Because these walls *are* mass, a building at 7% has buffering the rung does not assume, which errs conservative.

It checks from the other direction too. Heating degree days at Portal run roughly three times Phoenix's; scaling 12% by that ratio gives about 4%, which is below what daylighting alone needs. So 7% is a daylighting floor rather than a solar figure, and that is the honest justification: below it the room is under-lit, above it you are heating a building that does not need heat.

## 5. The elevation seam — §9 question 6, dissolved

There is no seam to find. Climate does not step at a threshold, and a hard high/low cutover would put two nearly identical sites on opposite sides of a 5-percentage-point jump. Replace the categorical split with a ramp:

```
southPercentOfFloorArea(elevationFt):
    ≤ 2000 ft  → 0.07
    ≥ 4800 ft  → 0.12
    between    → linear interpolation
```

Portal (~4800 ft) returns 12%, reproducing the figure Koku gave from his own practice. Tucson (~2400 ft) returns 7.7%. Phoenix (~1100 ft) clamps to 7%.

State plainly in the doc that **only the upper anchor is calibrated** — it comes from built work at that site — the lower anchor is the published sun-tempered rung, and the ramp between them is interpolation, not physics.

`low`/`high` desert remain useful labels for the qualitative guidance in §4.2's table, but they no longer gate a number. Nothing branches on them.

## 6. Elevation as an input — §9 question 5

Add `elevationFt` to `render.json.site`. User-entered for now; do not build a lookup in v1.

When a lookup is added later, **look up heating degree days (HDD65), not elevation.** HDD is the actual variable — elevation is a proxy for it, and a mediocre one across latitudes. Label the field as a proxy in the code comment so the next person doesn't mistake it for the real quantity.

Fallback when `elevationFt` is absent: keep v1's latitude seam (`|lat| ≥ 32°` reads high desert → 12%, else 7%) and emit a console warning that the ramp is unavailable. Do not silently interpolate from a guessed elevation.

## 7. Overhangs — a new gap, not from §9

The entire south-only strategy is conditional on seasonal shading. Twelve percent south glazing with no overhang is a bad building anywhere in this range, and the export currently has no overhang concept at all — §4.2 mentions "deep overhang or deciduous planting" as an assumption and nothing carries it across.

Two acceptable resolutions. Either:

- **(a)** emit a recommended overhang depth alongside each south opening, computed to shade it fully at the summer-solstice noon altitude for the site's latitude and admit it fully at the winter-solstice noon altitude — a standard construction, and the geometry is already available from `core/sun.ts`; or
- **(b)** state in the doc, and in the CLI output at export time, that these percentages assume seasonal shading which the export does not provide.

**Prefer (a).** It is a small calculation, it uses machinery already present, and it closes the gap rather than documenting it. If (a) is taken, add the depth to `WallFenestration` as `recommendedOverhangFt` and note that Shape It's schema has no field for it — this is advisory output for the human, not something the import consumes.

## 8. Remaining questions, unchanged

**§9 question 3 — the ventilate opening's width.** Still open. Keep the v1 proposal (a smaller ventilation percent of floor area divided by the fixed 1 ft height), flagged as inferred. Nothing found to settle it.

**§9 question 7 — CLI-only vs UI.** CLI-only for v1, as v1 leaned. Revisit after real exports have been looked at in Shape It.

**§4.5's south-beats-ventilate inference.** Koku has not contradicted it across two rounds. Treat as confirmed and remove the flag.

## 9. Acceptance additions

Keep v1 §10's list, and add:

- At least one volume in a default depth-2 export produces a tall-narrow window and at least one produces a square (§2).
- Every glazed opening's area equals `allowedPercent × floorArea × winterSunFactor` within rounding, and the CLI prints the factor per wall (§3).
- A site at 2400 ft returns a south percent between 7% and 12%, not one of the two endpoints (§5) — the ramp is live, not a disguised cutover.
- North glazing on any volume is one third of that volume's south percent, not one half (§1.2).
- With `elevationFt` absent, the export still succeeds using the latitude fallback and emits a warning (§6).

## 10. Instruction

Implement §§1–7 and 9. Report §3's per-wall sun factors and §5's ramp output from a default-field export before anything is judged — those two are the changes most likely to produce surprising numbers, and they should be looked at against a real plan rather than accepted from a passing test.
