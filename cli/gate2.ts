// Gate 2 (§3.9, §7 step 3): solstice shading bands. Run with `npx tsx cli/gate2.ts`.
import { generateParcel } from '../core/accrete.js';
import { DEFAULT_PARAMS } from '../core/params.js';
import type { OBB, Params } from '../core/params.js';
import { resolveState, builtObbsOf, builtHeightsOf } from '../core/resolve.js';
import { evaluateVoids } from '../core/voids.js';
import { buildDate, sunPosition } from '../core/sun.js';

function altitudeAt14(date: string): number {
  const { lat, lon, utcOffsetHours } = DEFAULT_PARAMS.sun;
  const instant = buildDate(date, 14, 0, utcOffsetHours);
  return (sunPosition(instant, lat, lon).altitude * 180) / Math.PI;
}

function main(): void {
  const juneAlt = altitudeAt14('2026-06-21');
  const decAlt = altitudeAt14('2026-12-21');
  const wallHeight = DEFAULT_PARAMS.heightByTier.primary.min; // matches the old single wallHeight (10ft) exactly, §8 item 5
  const juneShadow = wallHeight / Math.tan((juneAlt * Math.PI) / 180);
  const decShadow = wallHeight / Math.tan((decAlt * Math.PI) / 180);
  console.log(`14:00 Jun 21: altitude=${juneAlt.toFixed(1)}deg, 10ft shadow=${juneShadow.toFixed(1)}ft (spec: ~66deg, ~4.5ft)`);
  console.log(`14:00 Dec 21: altitude=${decAlt.toFixed(1)}deg, 10ft shadow=${decShadow.toFixed(1)}ft (spec: ~30deg, ~17ft)`);
  const closedForm = Math.abs(juneAlt - 66) < 3 && Math.abs(decAlt - 30) < 3 && Math.abs(juneShadow - 4.5) < 1.5 && Math.abs(decShadow - 17) < 3;
  console.log(`closed-form solstice check: ${closedForm ? 'PASS' : 'FAIL'}`);

  const { slots, order } = generateParcel(DEFAULT_PARAMS);
  for (const id of order) resolveState(slots[id]!, []);
  const obbs: OBB[] = builtObbsOf(slots, order);
  const heights = builtHeightsOf(slots, order);

  const juneParams: Params = { ...DEFAULT_PARAMS, sun: { ...DEFAULT_PARAMS.sun, date: '2026-06-21' } };
  const decParams: Params = { ...DEFAULT_PARAMS, sun: { ...DEFAULT_PARAMS.sun, date: '2026-12-21' } };
  const juneVoids = evaluateVoids(obbs, heights, juneParams);
  const decVoids = evaluateVoids(obbs, heights, decParams);

  console.log('\ncourts (Jun 21 -> Dec 21):');
  let anyFlip = false;
  let noneFlippedWrong = true;
  for (const jv of juneVoids) {
    if (jv.kind !== 'court') continue;
    const dv = decVoids.find((v) => v.id === jv.id)!;
    const jShade = jv.shade.atReportTimes[DEFAULT_PARAMS.sun.middayTime] ?? 0;
    const dShade = dv.shade.atReportTimes[DEFAULT_PARAMS.sun.middayTime] ?? 0;
    console.log(`  ${jv.id}: W=${jv.W.toFixed(1)}ft  Jun21 shade=${jShade.toFixed(2)} type=${jv.type}  |  Dec21 shade=${dShade.toFixed(2)} type=${dv.type}`);
    if (jv.type !== dv.type) anyFlip = true;
    if (dShade < jShade - 1e-9) noneFlippedWrong = false;
  }
  console.log(`\nat least one seasonal type flip observed: ${anyFlip} (informational — depends on this field's court sizes)`);
  console.log(`monotonicity (no court shades less at Dec 21 than at Jun 21): ${noneFlippedWrong ? 'PASS' : 'FAIL'}`);

  const pass = closedForm && noneFlippedWrong;
  console.log(`\nGate 2: ${pass ? 'PASS' : 'FAIL'}`);
  if (!pass) process.exitCode = 1;
}

main();
