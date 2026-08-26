// §5 Interface specification. The plan (centre) and the primary interaction — click a volume to
// cycle its state — lead; parameters (left) are a secondary, mostly-collapsed panel that
// regenerates the field rather than hand-tuning it (§5.1: "no rotation slider... no size slider").
// State changes (§2.8) resolve synchronously (cheap), but re-evaluating voids from the resolved
// field runs in a worker (evaluate.worker.ts) — extraction's sightline pass can take seconds, and
// this is the tool's primary interaction (R6/R10: the user chooses what's built), so it can't block.
import type { Annotation, Slot } from '../core/accrete.js';
import { DEFAULT_PARAMS, type Params, type SlotState } from '../core/params.js';
import { resolveState, builtObbsOf, builtHeightsOf } from '../core/resolve.js';
import type { Void } from '../core/voids.js';
import { summarize, type Summary } from '../core/summary.js';
import { renderPlan } from './plan.js';
import { renderFieldTable, renderCourtTable } from './tables.js';
import { renderControls } from './controls.js';
import type { GenerateRequest, GenerateResponse } from './workers/generate.worker.js';
import type { EvaluateRequest, EvaluateResponse } from './workers/evaluate.worker.js';
import { buildProjectJson, buildRenderJson, courtTableCSV, downloadFile, fieldTableCSV, parseProjectJson, serializeSVG, toBuildit } from './exports.js';

const root = document.getElementById('app')!;
root.innerHTML = `
  <style>
    :root { color-scheme: light; }
    body { margin: 0; font-family: system-ui, sans-serif; font-size: 13px; }
    #layout { display: grid; grid-template-columns: var(--left-w, 220px) 6px 1fr 6px var(--right-w, 340px); height: 100vh; }
    #left { padding: 12px; overflow-y: auto; border-right: 1px solid #ddd; min-width: 0; }
    #centre { display: flex; flex-direction: column; overflow: hidden; min-width: 0; }
    .resizer { cursor: col-resize; background: transparent; position: relative; }
    .resizer::after { content: ''; position: absolute; top: 0; bottom: 0; left: 2px; width: 2px; background: #ddd; }
    .resizer:hover::after, .resizer.dragging::after { background: #999; }
    #headline { padding: 8px 12px; font-weight: 600; border-bottom: 1px solid #ddd; background: #f5f5f2; }
    #toolbar { display: flex; gap: 6px; padding: 6px 12px; border-bottom: 1px solid #ddd; align-items: center; flex-wrap: wrap; }
    #toolbar button { font: inherit; font-size: 12px; padding: 3px 8px; cursor: pointer; }
    #toolbar button.active { background: #333; color: #fff; }
    #toolbar label.file-button { font-size: 12px; padding: 3px 8px; border: 1px solid #888; cursor: pointer; }
    #toolbar input[type=file] { display: none; }
    #plan { flex: 1; overflow: auto; padding: 12px; display: flex; gap: 12px; align-items: flex-start; }
    #plan .plan-pane { display: flex; flex-direction: column; gap: 4px; }
    #plan .plan-pane h4 { margin: 0; font-size: 11px; text-transform: uppercase; color: #888; font-weight: 500; }
    #right { padding: 12px; overflow-y: auto; border-left: 1px solid #ddd; min-width: 0; }
    .control-row { display: flex; justify-content: space-between; gap: 8px; margin-bottom: 6px; align-items: center; }
    .control-row span { color: #555; }
    .control-row input, .control-row select { width: 110px; }
    details.advanced summary { cursor: pointer; margin: 8px 0 4px; color: #555; }
    table { border-collapse: collapse; width: 100%; margin-bottom: 16px; font-size: 12px; }
    th, td { text-align: left; padding: 2px 6px; border-bottom: 1px solid #eee; }
    th { color: #777; font-weight: 500; }
    h3 { font-size: 12px; text-transform: uppercase; color: #888; margin: 0 0 6px; }
    #status { padding: 4px 12px; font-size: 11px; color: #999; }
    #plan.voids-pending svg .void { opacity: 0.35; transition: opacity 0.15s; }
    #court-table.voids-pending { opacity: 0.4; transition: opacity 0.15s; }
  </style>
  <div id="layout">
    <div id="left"><h3>Parameters</h3><div id="controls"></div></div>
    <div id="resizer-left" class="resizer"></div>
    <div id="centre">
      <div id="headline"></div>
      <div id="toolbar">
        <button id="export-json">Export JSON</button>
        <button id="export-svg">Export SVG</button>
        <button id="export-csv">Export CSV</button>
        <button id="export-render">Export render.json</button>
        <button id="export-buildit">Export for Buildit</button>
        <label class="file-button">Import<input id="import-json" type="file" accept="application/json" /></label>
        <button id="compare-toggle">Compare</button>
      </div>
      <div id="status"></div>
      <div id="plan"></div>
    </div>
    <div id="resizer-right" class="resizer"></div>
    <div id="right">
      <h3>Field</h3><div id="field-table"></div>
      <h3>Courts</h3><div id="court-table"></div>
    </div>
  </div>
`;

const leftEl = document.getElementById('controls')!;
const planEl = document.getElementById('plan')!;
const headlineEl = document.getElementById('headline')!;
const statusEl = document.getElementById('status')!;
const fieldTableEl = document.getElementById('field-table')!;
const courtTableEl = document.getElementById('court-table')!;
const exportJsonBtn = document.getElementById('export-json')!;
const exportSvgBtn = document.getElementById('export-svg')!;
const exportCsvBtn = document.getElementById('export-csv')!;
const exportRenderBtn = document.getElementById('export-render')!;
const exportBuilditBtn = document.getElementById('export-buildit')!;
const importInput = document.getElementById('import-json') as HTMLInputElement;
const compareToggleBtn = document.getElementById('compare-toggle')!;
const layoutEl = document.getElementById('layout')!;
const resizerLeftEl = document.getElementById('resizer-left')!;
const resizerRightEl = document.getElementById('resizer-right')!;

// Left/right column widths, draggable via the two .resizer handles and remembered per browser —
// there's no server-side project state for this (it's a viewing preference, not part of
// {params, annotations} in §5.5's export), so localStorage is the right home for it.
const COLUMN_WIDTHS_KEY = 'compound-lattice-column-widths';
const MIN_COLUMN_WIDTH = 160;
const MAX_COLUMN_WIDTH = 640;

function loadColumnWidths(): { left: number; right: number } {
  try {
    const raw = localStorage.getItem(COLUMN_WIDTHS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { left?: number; right?: number };
      if (typeof parsed.left === 'number' && typeof parsed.right === 'number') return { left: parsed.left, right: parsed.right };
    }
  } catch {
    // localStorage unavailable (private browsing, etc.) — fall through to defaults.
  }
  return { left: 220, right: 340 };
}

function applyColumnWidths(widths: { left: number; right: number }): void {
  layoutEl.style.setProperty('--left-w', `${widths.left}px`);
  layoutEl.style.setProperty('--right-w', `${widths.right}px`);
}

function makeResizable(handle: HTMLElement, side: 'left' | 'right'): void {
  handle.addEventListener('mousedown', (downEvt) => {
    downEvt.preventDefault();
    const widths = loadColumnWidths();
    const startX = downEvt.clientX;
    const startWidth = widths[side];
    handle.classList.add('dragging');
    document.body.style.userSelect = 'none';

    // CSS var updates every move (cheap, no reflow-triggering reads); localStorage only on
    // mouseup — writing it on every mousemove would fire dozens of times a second for no benefit.
    let latest = widths;
    const onMove = (moveEvt: MouseEvent) => {
      const delta = side === 'left' ? moveEvt.clientX - startX : startX - moveEvt.clientX;
      const next = Math.max(MIN_COLUMN_WIDTH, Math.min(MAX_COLUMN_WIDTH, startWidth + delta));
      latest = { ...latest, [side]: next };
      applyColumnWidths(latest);
    };
    const onUp = () => {
      handle.classList.remove('dragging');
      document.body.style.userSelect = '';
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      try {
        localStorage.setItem(COLUMN_WIDTHS_KEY, JSON.stringify(latest));
      } catch {
        // localStorage unavailable — the width still applies for this session, just won't persist.
      }
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  });
}

applyColumnWidths(loadColumnWidths());
makeResizable(resizerLeftEl, 'left');
makeResizable(resizerRightEl, 'right');

interface CompareSnapshot {
  slots: Record<string, Slot>;
  order: string[];
  voids: Void[];
}

interface AppState {
  params: Params;
  annotations: Annotation[];
  slots: Record<string, Slot>;
  order: string[];
  voids: Void[];
  summary: Summary;
  selectedVoidId: string | null;
  voidsPending: boolean;
  compareSnapshot: CompareSnapshot | null;
}

let state: AppState = {
  params: DEFAULT_PARAMS,
  annotations: [],
  slots: {},
  order: [],
  voids: [],
  summary: null as unknown as Summary,
  selectedVoidId: null,
  voidsPending: false,
  compareSnapshot: null,
};

const worker = new Worker(new URL('./workers/generate.worker.ts', import.meta.url), { type: 'module' });
let nextRequestId = 0;
let pendingRequestId = -1;

worker.onmessage = (ev: MessageEvent<GenerateResponse>) => {
  const { requestId, result } = ev.data;
  if (requestId !== pendingRequestId) return; // superseded by a newer request
  state.slots = result.slots;
  state.order = result.order;
  reapplyAnnotationsAfterRegeneration();
  reEvaluate();
  statusEl.textContent = '';
  render();
};

worker.onerror = (ev: ErrorEvent) => {
  statusEl.textContent = `generation failed: ${ev.message}`;
};

function regenerate(): void {
  statusEl.textContent = 'generating…';
  pendingRequestId = nextRequestId++;
  const request: GenerateRequest = { requestId: pendingRequestId, params: state.params, annotations: state.annotations };
  worker.postMessage(request);
}

// §2.8: "pinned annotations bound by slotId re-apply if the id exists; else... orphaned." (The
// nearest-centre rebind fallback is a further refinement not built yet — orphaned annotations are
// simply dropped here rather than left dangling against ids that no longer exist.)
function reapplyAnnotationsAfterRegeneration(): void {
  state.annotations = state.annotations.filter((a) => 'slotId' in a.bind && a.bind.slotId in state.slots);
}

// A fresh worker per evaluate request, terminated on the next one rather than left to finish: three
// rapid clicks should drop the first two in-flight evaluations, not queue three renders behind each
// other. State resolution (§2.8) stays synchronous here — it's cheap and needs to be immediate so
// the clicked volume's own state flips instantly; only the void extraction that follows is deferred.
let evalWorker: Worker | null = null;
let nextEvalRequestId = 0;
let pendingEvalRequestId = -1;

function spawnEvalWorker(): Worker {
  const w = new Worker(new URL('./workers/evaluate.worker.ts', import.meta.url), { type: 'module' });
  w.onmessage = (ev: MessageEvent<EvaluateResponse>) => {
    if (ev.data.requestId !== pendingEvalRequestId) return; // stale; shouldn't arrive post-termination, but defensive
    state.voids = ev.data.voids;
    state.summary = summarize(state.slots, state.order, state.voids);
    state.voidsPending = false;
    render();
  };
  w.onerror = (ev: ErrorEvent) => {
    statusEl.textContent = `evaluation failed: ${ev.message}`;
    state.voidsPending = false;
    render();
  };
  return w;
}

function reEvaluate(): void {
  for (const id of state.order) resolveState(state.slots[id]!, state.annotations, state.slots);
  const obbs = builtObbsOf(state.slots, state.order);
  const heights = builtHeightsOf(state.slots, state.order);

  evalWorker?.terminate();
  evalWorker = spawnEvalWorker();
  pendingEvalRequestId = nextEvalRequestId++;
  state.voidsPending = true;
  const request: EvaluateRequest = { requestId: pendingEvalRequestId, obbs, heights, params: state.params, computeShadeCurve: true };
  evalWorker.postMessage(request);
}

function cycleState(current: SlotState): SlotState {
  return current === 'full' ? 'deferred' : current === 'deferred' ? 'omitted' : 'full';
}

function onVolumeClick(slotId: string): void {
  const slot = state.slots[slotId]!;
  const next = cycleState(slot.state);
  const others = state.annotations.filter((a) => !('slotId' in a.bind) || a.bind.slotId !== slotId);
  const annotation: Annotation = { bind: { slotId }, state: next, reason: { kind: 'preference' }, pinned: true };
  state.annotations = next === 'full' ? others : [...others, annotation];
  reEvaluate();
  render();
}

function onCourtSelect(voidId: string | null): void {
  state.selectedVoidId = voidId;
  render();
}

function onParamsChange(next: Params): void {
  state.params = next;
  regenerate();
}

// §5.5 export. JSON/CSV/render.json read straight from state; SVG re-serializes the plan that's
// already on screen (querying #plan-live rather than re-rendering means what you export is
// exactly what you were just looking at, rays and selection included).
function exportJson(): void {
  downloadFile('compound-lattice.json', JSON.stringify(buildProjectJson(state.params, state.annotations), null, 2), 'application/json');
}

function exportSvg(): void {
  const svg = document.querySelector('#plan-live svg');
  if (!svg) return;
  downloadFile('compound-lattice-plan.svg', serializeSVG(svg as SVGSVGElement), 'image/svg+xml');
}

function exportCsv(): void {
  downloadFile('compound-lattice-field.csv', fieldTableCSV(state.slots, state.order), 'text/csv');
  downloadFile('compound-lattice-courts.csv', courtTableCSV(state.voids), 'text/csv');
}

function exportRender(): void {
  downloadFile('render.json', JSON.stringify(buildRenderJson(state.params, state.slots, state.order, state.voids), null, 2), 'application/json');
}

// buildit.onthe.land requires its own project shape (version/shape/material/openings render.json
// doesn't carry) — this skips the render.json/toBuildit.ts round trip and gives back a file buildit
// will actually load, straight from the browser.
function exportBuildit(): void {
  const render = buildRenderJson(state.params, state.slots, state.order, state.voids);
  downloadFile('buildit-project.json', JSON.stringify(toBuildit(render), null, 2), 'application/json');
}

function onImportFile(file: File): void {
  file
    .text()
    .then((text) => {
      const parsed = parseProjectJson(text);
      if ('error' in parsed) {
        statusEl.textContent = `import failed: ${parsed.error}`;
        return;
      }
      state.params = parsed.params;
      state.annotations = parsed.annotations;
      state.compareSnapshot = null;
      regenerate();
    })
    .catch((err: unknown) => {
      statusEl.textContent = `import failed: ${err instanceof Error ? err.message : String(err)}`;
    });
}

// §5.4: "Compare toggle: a second plan at a parameter snapshot, same scale." Freezes the field as
// it stands right now, alongside the live one which keeps responding to further changes — cheaper
// than re-running generation at a remembered params snapshot, and reads the same either way since
// the live field IS a snapshot at the moment you'd otherwise have had to re-generate one from.
function onCompareToggle(): void {
  state.compareSnapshot = state.compareSnapshot ? null : { slots: state.slots, order: state.order, voids: state.voids };
  render();
}

exportJsonBtn.addEventListener('click', exportJson);
exportSvgBtn.addEventListener('click', exportSvg);
exportCsvBtn.addEventListener('click', exportCsv);
exportRenderBtn.addEventListener('click', exportRender);
exportBuilditBtn.addEventListener('click', exportBuildit);
compareToggleBtn.addEventListener('click', onCompareToggle);
importInput.addEventListener('change', () => {
  const file = importInput.files?.[0];
  if (file) onImportFile(file);
  importInput.value = ''; // allow re-importing the same filename consecutively
});

function headlineText(s: Summary): string {
  const types = Object.entries(s.types)
    .filter(([, n]) => n > 0)
    .map(([t, n]) => `${t} ×${n}`)
    .join(', ');
  return `${s.voids.courts} courts · ${s.voids.throats} throats · types: ${types || '-'} · enclosure ${s.enclosure.mean.toFixed(2)} mean (${s.enclosure.min.toFixed(2)}-${s.enclosure.max.toFixed(2)}) · angle spread ${s.angleSpreadDeg.toFixed(0)}°`;
}

function renderPlanArea(): void {
  const snap = state.compareSnapshot;
  if (snap) {
    planEl.innerHTML = `
      <div class="plan-pane"><h4>current</h4><div id="plan-live"></div></div>
      <div class="plan-pane"><h4>snapshot</h4><div id="plan-compare"></div></div>
    `;
    renderPlan(document.getElementById('plan-live')!, state.slots, state.order, state.voids, {
      onVolumeClick,
      onCourtSelect,
      selectedVoidId: state.selectedVoidId,
    });
    renderPlan(document.getElementById('plan-compare')!, snap.slots, snap.order, snap.voids, {
      onVolumeClick: () => {},
      onCourtSelect: () => {},
      selectedVoidId: null,
    });
  } else {
    planEl.innerHTML = '<div id="plan-live"></div>';
    renderPlan(document.getElementById('plan-live')!, state.slots, state.order, state.voids, {
      onVolumeClick,
      onCourtSelect,
      selectedVoidId: state.selectedVoidId,
    });
  }
}

function render(): void {
  renderControls(leftEl, state.params, onParamsChange);
  renderPlanArea();
  renderFieldTable(fieldTableEl, state.slots, state.order, onVolumeClick);
  renderCourtTable(courtTableEl, state.voids, state.selectedVoidId, onCourtSelect);
  headlineEl.textContent = state.summary ? headlineText(state.summary) : '';
  planEl.classList.toggle('voids-pending', state.voidsPending);
  courtTableEl.classList.toggle('voids-pending', state.voidsPending);
  compareToggleBtn.classList.toggle('active', Boolean(state.compareSnapshot));
}

regenerate();
