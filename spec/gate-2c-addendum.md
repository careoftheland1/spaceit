# Gate 2 addendum — probes 2c and 2d

**Applies to:** compound-lattice-spec rev 1.3, §3.8 and §7 step 2.
**Status:** additive. Nothing in rev 1.3 changes. Gate 2a and 2b are implemented exactly as specified; this adds two further runs to the same script and one change to the scope condition.
**Build this as part of step 2.** Do not begin step 3 until 2b, 2c and 2d have been run and reported.

---

## 1. Why

Rev 1.3 §3.8 predicts `spread.shadedHours ≈ 1.0` and `verdict = decorative` at depth-2 defaults on both solstices, on the grounds that the nearest foreign shadow caster is 7.06 m from a 5.88 m cluster court and cannot reach it before the court's own ring has already shaded it.

That reasoning is correct, but the cause it names is downstream of a more basic one. **Uniform height is what guarantees uniformity.** Under R6 every court in a scale is bounded by masses of identical height at identical offset, so every court has the same self-shading profile by construction. The recursion is not failing to differentiate — with height fixed and geometry regular, there is no variable left within a scale for it to differentiate with.

The distinction matters because it is cheap to test and it changes what the result means. If 2b comes back flat, we do not yet know whether the geometry cannot differentiate or whether R6 is masking it. 2c separates those. 2d checks a second confound.

## 2. Gate 2c — height as the differentiating variable

Same script, same defaults, one change: unit height varies by band instead of being fixed.

```
public   → 2.4 m
domestic → 3.0 m
intimate → 3.6 m
```

Read `band` off each volume, which is already populated. No other parameter moves; the generator is untouched. `Volume.height` is already per-volume and the shadow routine in §3.6 already reads it, so this is a mapping applied after generation, not a model change.

Run at depth 2, defaults, both solstices. Report the same figures as 2b: `spread.shadedHours` across the eight cluster courts, `byScale[1].distinctTypes`, `byScale[1].verdict`, and each court's `shadedHours` and `type`.

**Reading the result:**

- Spread stays ≈ 1.0 → within-scale differentiation is not available from this geometry at all, and the tool is an authoring instrument by nature rather than by omission. That is a legitimate finding and should be written into §0.1 as what the tool is.
- Spread opens → within-scale differentiation is real and R6 is what suppresses it. Height then belongs in the generator, not in §8 item 5, and height coupling moves ahead of site mode in the build order.

## 3. Gate 2d — H/W confound

The default court is H/W 0.51. Hot-arid courtyard literature points nearer 1.0 for meaningful thermal benefit, so the default may simply be too open for shade differences of any kind to register. Verify the threshold against a real source before quoting a number anywhere client-facing.

Run 2b once more, unmodified, at `height.unit = 6.0` — H/W ≈ 1.02 at the default 5.88 m court. Report the same figures.

This is a probe, not a proposed default. Its only job is to establish whether a flat 2b result is a property of the recursion or an artifact of a shallow court.

## 4. Scope condition

Replaces the step 3–8 condition in rev 1.3 §7.

Steps 3–8 are conditional on **2b, 2c and 2d together**. The decision they inform is one question, and it is not whether authored differentiation counts:

> Does unit height enter the generator as a coupled variable, or stay a single number?

Answer it from the three reports before starting step 3. Routing around a flat 2b by declaring authoring sufficient is not an available answer, because 2c is what determines whether authoring is a choice or a consequence.

## 5. Output

One report covering 2b, 2c and 2d, ending in the same place: stop and hand it over. No implementation decisions are taken from these numbers by the agent.

Report per run: configuration, per-court `shadedHours` and `type`, `spread.shadedHours`, `byScale[1].distinctTypes`, `byScale[1].verdict`. Then a plain-language line on which of the two readings in §2 the 2c result supports, and whether 2d changes it.
