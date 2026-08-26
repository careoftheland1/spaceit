// T0.7 — Visual sign-off (§0.4). Renders depth 0, 1, 2 at defaults side by side, the unit drawn
// at the same on-screen size in all three (zoom-to-unit, §5.2), to tests/fixtures/acceptance.svg.
// Human gate: Koku reviews the file and approves; it then becomes the CI snapshot fixture.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { generate, type Lattice, type Volume } from '../core/lattice.js';
import { DEFAULT_PARAMS, type Params } from '../core/params.js';

const PX_PER_METRE = 6; // fixed scale: the unit (4.2 m) is always drawn at 4.2*6 = 25.2 px.
const PANEL_PAD = 24;
const PANEL_GAP = 32;
const LABEL_HEIGHT = 28;

function panelFor(depth: 0 | 1 | 2): { lattice: Lattice; depth: 0 | 1 | 2 } {
  const params: Params = { ...DEFAULT_PARAMS, depth };
  return { lattice: generate(params), depth };
}

function volumeRect(v: Volume): { x: number; y: number; w: number; h: number } {
  return {
    x: v.footprint.cx - v.footprint.edge / 2,
    y: v.footprint.cy - v.footprint.edge / 2,
    w: v.footprint.edge,
    h: v.footprint.edge,
  };
}

const TINT_BY_SCALE: Record<number, string> = {
  0: '#8a7355', // unit-scale mass (depth 0 root)
  1: '#7a8f6b', // units inside a cluster
  2: '#5f7a8c', // units inside a compound's clusters (unreachable at depth<=2 units, kept for completeness)
};

function renderPanel({ lattice, depth }: { lattice: Lattice; depth: 0 | 1 | 2 }): {
  svg: string;
  width: number;
  height: number;
} {
  const envelopePx = lattice.summary.envelopeEdge * PX_PER_METRE;
  const half = envelopePx / 2;
  const parts: string[] = [];

  parts.push(
    `<rect x="${-half}" y="${-half}" width="${envelopePx}" height="${envelopePx}" fill="none" stroke="#ccc" stroke-width="1" stroke-dasharray="4 3"/>`,
  );

  for (const v of lattice.volumes) {
    const r = volumeRect(v);
    const x = r.x * PX_PER_METRE;
    const y = -(r.y * PX_PER_METRE) - r.h * PX_PER_METRE; // flip y: +y is up in lattice space
    const w = r.w * PX_PER_METRE;
    const h = r.h * PX_PER_METRE;
    const fill = TINT_BY_SCALE[v.parentScale] ?? '#8a7355';
    parts.push(
      `<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${w.toFixed(2)}" height="${h.toFixed(2)}" fill="${fill}" stroke="#1a1a1a" stroke-width="2"/>`,
    );
  }

  const width = envelopePx + PANEL_PAD * 2;
  const height = envelopePx + PANEL_PAD * 2 + LABEL_HEIGHT;
  const label = `depth ${depth} — ${lattice.summary.envelopeName} — envelope ${lattice.summary.envelopeEdge.toFixed(2)} m — ${lattice.summary.unitCount} unit${lattice.summary.unitCount === 1 ? '' : 's'}`;

  const svg = `
    <g transform="translate(${PANEL_PAD + half}, ${PANEL_PAD + half})">
      ${parts.join('\n      ')}
    </g>
    <text x="${width / 2}" y="${height - 8}" text-anchor="middle" font-family="monospace" font-size="12" fill="#333">${label}</text>
  `;

  return { svg, width, height };
}

function main(): void {
  const panels = [panelFor(0), panelFor(1), panelFor(2)].map(renderPanel);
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
  console.log('T0.7: human sign-off required — open the SVG and confirm the unit is the same');
  console.log('on-screen size in all three panels, and depth 1/2 read as rings wrapping it.');
}

main();
