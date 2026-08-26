// §5.3 Right: numbers — the consequence, numerically. Field table (one row per volume, placement
// order) and court table (one row per void, courts first then throats).
import type { Slot } from '../core/accrete.js';
import type { Void } from '../core/voids.js';

function td(text: string): HTMLTableCellElement {
  const cell = document.createElement('td');
  cell.textContent = text;
  return cell;
}

export function renderFieldTable(container: HTMLElement, slots: Record<string, Slot>, order: string[], onRowClick: (slotId: string) => void): void {
  const table = document.createElement('table');
  table.className = 'field-table';
  const head = document.createElement('tr');
  for (const h of ['id', 'tier', 'footprint', 'angle', 'parent', 'depth', 'band', 'state', 'span']) {
    const th = document.createElement('th');
    th.textContent = h;
    head.appendChild(th);
  }
  table.appendChild(head);

  for (const id of order) {
    const s = slots[id]!;
    const row = document.createElement('tr');
    row.style.cursor = 'pointer';
    row.append(
      td(s.id),
      td(s.tier),
      td(s.footprint),
      td(`${Math.round(s.obb.angle)}°`),
      td(s.parentId ?? '-'),
      td(String(s.chainDepth)),
      td(s.band),
      td(s.state),
      td(s.flags.includes('span_exceeds_16') ? '⚑' : ''),
    );
    row.addEventListener('click', () => onRowClick(id));
    table.appendChild(row);
  }
  container.replaceChildren(table);
}

export function renderCourtTable(container: HTMLElement, voids: Void[], selectedVoidId: string | null, onRowClick: (voidId: string) => void): void {
  const table = document.createElement('table');
  table.className = 'court-table';
  const head = document.createElement('tr');
  for (const h of ['court', 'kind', 'type', 'W', 'area', 'hit', 'gap°', 'porosity', 'H/W', 'shaded h', 'wind']) {
    const th = document.createElement('th');
    th.textContent = h;
    head.appendChild(th);
  }
  table.appendChild(head);

  const sorted = [...voids].sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'court' ? -1 : 1));
  for (const v of sorted) {
    const row = document.createElement('tr');
    row.style.cursor = 'pointer';
    if (v.id === selectedVoidId) row.style.fontWeight = 'bold';
    row.append(
      td(v.id),
      td(v.kind),
      td(v.type),
      td(v.W.toFixed(1)),
      td(v.area.toFixed(0)),
      td(v.enclosure.hitFraction.toFixed(2)),
      td(v.enclosure.largestGapDeg.toFixed(0)),
      td(v.boundary.porosity.toFixed(2)),
      td(v.HW.toFixed(2)),
      td(v.shade.shadedHours.toFixed(1)),
      td(`${(v.wind.exposure * 100).toFixed(0)}%`),
    );
    row.addEventListener('click', () => onRowClick(v.id));
    table.appendChild(row);
  }
  container.replaceChildren(table);
}
