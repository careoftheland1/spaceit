# Fenestration research brief — everything so far, everything still open

A working companion to `fenestration-addendum-v1.md` (the technical spec), meant to leave the repo — print it, put it in front of a reference book, discuss it with whoever knows the numbers. It doesn't assume you have the technical doc open; every rule below is restated in plain terms.

**What this covers:** a proposed feature for Space It's export to Shape It — automatically generating window/door openings on exported volumes, following a drylands-specific design vernacular, instead of today's export (which always produces zero openings). Nothing described here is built yet.

---

## 1. What you've told me — the vernacular, as given

**Ground rule.** Every window in this vernacular starts at floor level. Sill height is always zero — no exceptions for room type, privacy, or orientation.

**Three shapes, chosen by how much glazing a wall needs, not picked as a style up front:**

- **Small need → tall and narrow.** Fixed at 1 ft wide. Height is derived: take the required glazing area for that wall (see below) and divide by the 1 ft width — so a wall needing 4 sq ft of glass gets a 1×4, a wall needing 6 sq ft gets a 1×6.
- **Large need → square.** Once the required area would make a 1-ft-wide window taller than 6 ft (i.e., past a 1×6, past 6 sq ft), it switches to a square instead — sized so the square's area still matches what was required, not an arbitrarily bigger opening.
- **Airflow need → low and wide.** A different case entirely, not a continuation of the size scale: a horizontal band near the floor (height capped at 1 ft, width open), used specifically to draw cooler air in from an adjacent courtyard. This is about drawing in the court's microclimate, not about daylight or glazing percent.

**Orientation rule.** Maximum glazing applies only on south walls. East and west walls get no glazing at all by default — no exceptions for climate, tier, or band. A west or east wall only ever gets an opening if it's (a) facing a courtyard and serving the airflow case above, or (b) a door placed for programmatic access.

**Doors.** Every door in this vernacular is glass, in a steel casement — visually and functionally more like a full window than an opaque door. Doors are exempt from the glazing-percent budget entirely (they don't count against a room's allowance) and exempt from the east/west restriction (they're placed for access/program reasons, not solar reasons). Default door size: **7 ft tall × 3 ft wide.** The strategy can place a door on its own, autonomously, wherever program/light/air logic calls for one — not only size a door a person already placed. (This doesn't include the project's actual front door / primary entry — that's still a human decision.)

**One opening per wall, maximum.** Every wall gets at most one opening — one window, or one door, never both, never two of the same kind. Not every wall needs one at all.

**The sizing budget itself is a percent of the room's floor area** (not the wall's own area — see §2 below for why that distinction matters and which one is actually standard here), applied to the south wall. At your own latitude and elevation, that figure is **12%**.

---

## 2. What I found when I checked that against standard practice

You described the logic behind floor-area-basis yourself, unprompted: the floor is what has to absorb and hold the heat that comes in through the south glass, so the glass should be sized against what the floor (and the mass around it) can handle — not against how big the wall happens to be. That's exactly right, and it happens to be the actual standard for this specific purpose, not a simplification of one:

- **Window-to-wall ratio (WWR)** — glazing as a percent of *wall* area — is a real, standard metric, but it's used for a different job: general daylighting minimums and energy-code envelope accounting (the kind of number ASHRAE/IECC care about).
- **South glazing as a percent of *floor* area** is the metric actually used for passive-solar heat-gain sizing — your job here. It traces to Edward Mazria's *The Passive Solar Energy Book* (1979) and the Los Alamos National Laboratory *Passive Solar Design Handbook* (J. Douglas Balcomb et al., DOE, 1980) — LANL work, done at Los Alamos, NM: high desert, ~35.9°N, ~7,300 ft elevation. Much of what's still cited as "the" passive-solar rule of thumb for the New Mexico/Arizona high desert traces back to that project specifically.

**Where 12% likely comes from.** The classic version of this rule isn't one number, it's a two-tier threshold:

- ~7% of floor area — south glazing with *no added thermal mass* beyond normal construction.
- **Up to ~12%** of floor area — the ceiling once *adequate thermal mass* is already present, before you'd need to engineer something extra (a dedicated mass floor, a Trombe or water wall) to keep going higher.

12% landing exactly on that second number is very likely not a coincidence: rammed earth and lavacrete — the only two materials this whole pipeline ever builds in — *are* "adequate thermal mass," structurally, in every wall, with nothing extra required. Worth verifying directly against Balcomb's actual tables (he also published a more precise method, the Load-Collector Ratio, where latitude and elevation are direct calculation inputs rather than a rule-of-thumb footnote) rather than taking this as confirmed — but it's a strong, specific lead, not a guess pulled from nowhere.

---

## 3. What's still unknown — the actual research list

1. **South's percent in low desert.** 12% is now anchored to your specific high-desert site. Low desert almost certainly wants a lower number (less winter heating need, same overheating risk) — but nothing here quantifies it yet.
2. **North's percent, as a fraction of south's.** Some daylighting-only allowance on north walls seems right, but no number or fraction has been set — this document has been guessing "roughly half" with no basis given.
3. **The airflow/ventilate opening's width.** You've described *when* this shape appears (a wall facing a cooler courtyard) but not how wide it should be. The working guess mirrors the same percent-of-floor-area mechanism, rotated 90°, at a smaller number — unconfirmed.
4. **Whether tier and band still shrink the percent.** Space It already tags every volume with a `tier` (service/habitable/primary — how utilitarian a room is) and a `band` (public/domestic/intimate — how close to the entry it sits, a privacy gradient). The original assumption was that a service-tier or intimate-band room gets a smaller share of the 12%-type allowance than a primary/public one. Does that still hold, now that orientation (south-only) is doing most of the work — or does every south wall just get the same percent regardless of what kind of room it is?
5. **Elevation as a real input.** The 12% figure's own likely source (Balcomb's method) takes elevation directly, not latitude alone — so this can no longer be a "someday" field. Two open sub-questions: should it be entered by hand per project, or looked up automatically from latitude/longitude against an elevation dataset — and if the latter, which one?
6. **Where the high-desert/low-desert line actually sits, in elevation terms.** Once elevation is a real number rather than a latitude proxy, what elevation is the actual dividing line between the two categories, for this calculation to run correctly on either side of it?
7. **Whether this ships as a UI toggle or a command-line-only flag first**, before any real interface commitment — not a design question so much as a sequencing one.

---

## 4. One thing to double back on, if it matters

The airflow/ventilate shape and the south glazing rule can, in principle, land on the same wall — a south wall that also happens to face a courtyard. The working assumption in the technical doc is that south's rule always wins outright in that case (a generous south window into a courtyard already moves air, on top of admitting light), and the airflow shape only ever appears on a wall that would otherwise get nothing at all. That was inferred from "no wall should ever have more than one," not stated directly — worth a quick gut-check that it's actually what you meant.
