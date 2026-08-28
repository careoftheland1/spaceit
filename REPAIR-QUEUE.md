# Repair queue

Known issues, noticed but not yet fixed. Not a design backlog (see spec/*.md's own open
questions for that) — this is specifically "we saw this break, someone should go fix it."

- **Parameters panel is empty until the first generation finishes.** `renderControls` (the left
  panel) is only ever called from inside `render()`, and `render()` is only called from the
  generate/evaluate worker callbacks — so on first load, before `regenerate()`'s background
  generation completes, the whole Parameters column is blank. On a slow generation (~40-50s
  observed in one sandboxed test environment; unknown on a normal machine) a first-time visitor
  sees an empty left panel for that whole stretch. Fix: render the panel synchronously from
  `DEFAULT_PARAMS`/`state.params` before `regenerate()` is ever called, so it's populated
  immediately on load instead of waiting on the first worker round-trip. `ui/app.ts`.
