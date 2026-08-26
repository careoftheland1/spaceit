// Node-side CLI wrapper for `toBuildit` (ui/exports.ts) — the conversion itself is browser-safe
// and shared with the UI's "Export for Buildit" button; this file only adds the file I/O a browser
// can't do directly. Run with `npx tsx cli/toBuildit.ts <render.json> [out.json]`.
import { readFileSync, writeFileSync } from 'node:fs';
import { toBuildit, type RenderJson } from '../ui/exports.js';

function main(): void {
  const [inPath, outPath = 'buildit-project.json'] = process.argv.slice(2);
  if (!inPath) {
    console.error('usage: tsx cli/toBuildit.ts <render.json> [out.json]');
    process.exitCode = 1;
    return;
  }

  const render = JSON.parse(readFileSync(inPath, 'utf8')) as RenderJson;
  const project = toBuildit(render);
  writeFileSync(outPath, JSON.stringify(project, null, 2));

  const droppedVoids = render.voids?.length ?? 0;
  const skipped = render.masses.length - project.volumes.length;
  console.log(`${project.volumes.length} volumes written to ${outPath}`);
  if (skipped > 0) console.log(`skipped ${skipped} mass(es) not in a built state (deferred/omitted)`);
  if (droppedVoids > 0) console.log(`dropped ${droppedVoids} void(s) — buildit has no court/void geometry to receive them`);
}

// Only run main() when this file is the process's actual entry point (`tsx cli/toBuildit.ts ...`),
// not when another module imports it — nothing here imports this file for its exports (there are
// none; `toBuildit` itself lives in ui/exports.ts), but the guard costs nothing and matches the
// other cli/*.ts scripts' pattern of being safely importable.
if (process.argv[1] && import.meta.url === `file://${process.argv[1]}`) main();
