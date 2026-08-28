// Node-side CLI wrapper for `toBuildit` (ui/exports.ts) — the conversion itself is browser-safe
// and shared with the UI's "Export for Buildit" button; this file only adds the file I/O a browser
// can't do directly. Run with `npx tsx cli/toBuildit.ts <render.json> [out.json] [--fenestration=drylands]`.
//
// The fenestration flag is CLI-only for now (fenestration-resolutions-v2.md §9 question 7, resolved
// "CLI-only for v1") — no UI toggle exists yet. Per resolutions v2 §10's instruction, this always
// prints the per-wall factors so a real export can be looked at before anything is judged.
import { readFileSync, writeFileSync } from 'node:fs';
import { toBuildit, type FenestrationDebugRow, type RenderJson, type ToBuilditOptions } from '../ui/exports.js';

function main(): void {
  const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  const flags = process.argv.slice(2).filter((a) => a.startsWith('--'));
  const [inPath, outPath = 'buildit-project.json'] = args;
  if (!inPath) {
    console.error('usage: tsx cli/toBuildit.ts <render.json> [out.json] [--fenestration=drylands]');
    process.exitCode = 1;
    return;
  }

  const fenestrationFlag = flags.find((f) => f.startsWith('--fenestration='))?.split('=')[1];
  const options: ToBuilditOptions = {};
  const debugRows: FenestrationDebugRow[] = [];
  if (fenestrationFlag === 'drylands') {
    options.fenestration = 'drylands';
    options.onFenestrationDebug = (row) => debugRows.push(row);
    options.onFenestrationDeclined = (reason) => console.log(`fenestration: ${reason}`);
  }

  const render = JSON.parse(readFileSync(inPath, 'utf8')) as RenderJson;
  const project = toBuildit(render, options);
  writeFileSync(outPath, JSON.stringify(project, null, 2));

  const droppedVoids = render.voids?.length ?? 0;
  const skipped = render.masses.length - project.volumes.length;
  console.log(`${project.volumes.length} volumes written to ${outPath}`);
  if (skipped > 0) console.log(`skipped ${skipped} mass(es) not in a built state (deferred/omitted)`);
  if (droppedVoids > 0) console.log(`dropped ${droppedVoids} void(s) — buildit has no court/void geometry to receive them`);

  if (fenestrationFlag === 'drylands') {
    const totalOpenings = project.volumes.reduce((n, v) => n + v.openings.length, 0);
    console.log(`fenestration: ${totalOpenings} opening(s) across ${project.volumes.length} volume(s) (site elevationFt=${render.site.elevationFt ?? 'unset — using latitude fallback'})`);
    console.log('fenestration: per-wall factors (slotId, wall, cardinal, allowedPercent, winterSunFactor, targetGlazingArea ft²)');
    for (const r of debugRows) {
      console.log(`  ${r.slotId}\t${r.wall}\t${r.cardinal}\tallowed=${(r.allowedPercent * 100).toFixed(1)}%\tsunFactor=${r.winterSunFactor.toFixed(2)}\ttargetArea=${r.targetGlazingArea.toFixed(2)}`);
    }
  }
}

// Only run main() when this file is the process's actual entry point (`tsx cli/toBuildit.ts ...`),
// not when another module imports it — nothing here imports this file for its exports (there are
// none; `toBuildit` itself lives in ui/exports.ts), but the guard costs nothing and matches the
// other cli/*.ts scripts' pattern of being safely importable.
if (process.argv[1] && import.meta.url === `file://${process.argv[1]}`) main();
