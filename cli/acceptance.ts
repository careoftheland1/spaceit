// T0.7 — Visual sign-off (§0.4). Renders the default parcel at 1, 4 and 10 candidates, same
// scale, side by side, each volume's angle and tier labelled, to tests/fixtures/acceptance.svg.
// Human gate: Koku reviews and approves; it then becomes the CI snapshot fixture.
//
// At Gate 0a the rotation objective is stubbed to angle 0 (§7 step 0), so every volume here is
// axis-aligned — a grid is the expected result until objective.ts (step 1) lands.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateParcel, type Slot } from '../core/accrete.js';
import { corners } from '../core/geom.js';
import { DEFAULT_PARAMS, type Params } from '../core/params.js';

const PX_PER_FT = 3;
const PANEL_PAD = 40;
const LABEL_HEIGHT = 28;
const PANEL_GAP = 32;

const TINT: Record<Slot['tier'], string> = {
  primary: '#5f7a8c',
  habitable: '#7a8f6b',
  service: '#8a7355',
};

function renderPanel(candidateCount: number): { svg: string; width: number; height: number } {
  const params: Params = { ...DEFAULT_PARAMS, candidateCount };
  const { slots, order } = generateParcel(params);

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const id of order) {
    for (const c of corners(slots[id]!.obb)) {
      minX = Math.min(minX, c.x);
      maxX = Math.max(maxX, c.x);
      minY = Math.min(minY, c.y);
      maxY = Math.max(maxY, c.y);
    }
  }
  const spanFt = Math.max(maxX - minX, maxY - minY);
  const width = spanFt * PX_PER_FT + PANEL_PAD * 2;
  const height = width + LABEL_HEIGHT;
  const cx0 = (minX + maxX) / 2;
  const cy0 = (minY + maxY) / 2;

  const toPx = (x: number, y: number) => ({
    px: (x - cx0) * PX_PER_FT + width / 2,
    py: -(y - cy0) * PX_PER_FT + width / 2, // flip y: +y is up in site space
  });

  const parts: string[] = [];
  for (const id of order) {
    const s = slots[id]!;
    const pts = corners(s.obb).map((c) => toPx(c.x, c.y));
    const pointsAttr = pts.map((p) => `${p.px.toFixed(1)},${p.py.toFixed(1)}`).join(' ');
    parts.push(`<polygon points="${pointsAttr}" fill="${TINT[s.tier]}" stroke="#1a1a1a" stroke-width="2"/>`);
    const centre = toPx(s.obb.c.x, s.obb.c.y);
    const label = `${s.id} ${Math.round(s.obb.angle)}° ${s.tier[0]!.toUpperCase()}`;
    parts.push(
      `<text x="${centre.px.toFixed(1)}" y="${centre.py.toFixed(1)}" text-anchor="middle" dominant-baseline="middle" font-family="monospace" font-size="9" fill="#fff">${label}</text>`,
    );
  }

  const footprintLabel = `candidateCount ${candidateCount} — field ${order.length} — span ${spanFt.toFixed(0)} ft`;
  const svg = `
    <g>${parts.join('\n      ')}</g>
    <text x="${width / 2}" y="${height - 8}" text-anchor="middle" font-family="monospace" font-size="12" fill="#333">${footprintLabel}</text>
  `;

  return { svg, width, height };
}

function main(): void {
  const panels = [1, 4, 10].map(renderPanel);
  const totalWidth = panels.reduce((a, p) => a + p.width, 0) + PANEL_GAP * (panels.length - 1);
  const totalHeight = Math.max(...panels.map((p) => p.height));

  let x = 0;
  const groups: string[] = [];
  for (const p of panels) {
    groups.push(`<g transform="translate(${x}, 0)">${p.svg}</g>`);
    x += p.width + PANEL_GAP;
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${totalWidth}" height="${totalHeight}" viewBox="0 0 ${totalWidth} ${totalHeight}">
  <rect x="0" y="0" width="${totalWidth}" height="${totalHeight}" fill="#fafaf8"/>
  ${groups.join('\n  ')}
</svg>
`;

  const here = dirname(fileURLToPath(import.meta.url));
  const outPath = resolve(here, '../tests/fixtures/acceptance.svg');
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, svg, 'utf8');
  console.log(`Wrote ${outPath}`);
  console.log('T0.7: human sign-off required. At Gate 0a every volume is axis-aligned (angle');
  console.log('stubbed to 0) — confirm the field grows sensibly (no overlaps, sane branching)');
  console.log('at the same scale across all three panels; the grid look is expected here.');
}

main();
