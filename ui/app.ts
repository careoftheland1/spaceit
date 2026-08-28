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
import { renderPlan, planBounds, type PlanBounds, tooltipText } from './plan.js';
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
    /* #app is always the outer flex column (topbar, mobile tabs, layout) — not just under the
       mobile breakpoint — so both share one height calculation instead of each computing its own
       calc() against the viewport. */
    #app { display: flex; flex-direction: column; height: 100vh; }
    /* Wordmark bar — styled after shapeit.onthe.land's own app-bar/wordmark (its palette and
       Source Code Pro, referenced directly): warm paper background, near-black ink, tiny lowercase
       monospace text with tight negative letter-spacing. Not absolutely-positioned like shapeit's
       (that app overlays a full-bleed 3D canvas; this one has a structured column layout beneath
       it that needs the room), so it sits in normal flow and the layout below just accounts for it. */
    #topbar { flex: 0 0 auto; height: 40px; display: flex; align-items: center; justify-content: space-between; padding: 0 16px; background: #eee9df; border-bottom: 1px solid rgba(34, 32, 24, 0.25); }
    #topbar .wordmark { font-family: 'Source Code Pro', monospace; font-size: 11px; letter-spacing: -0.02em; text-transform: lowercase; color: #222018; white-space: nowrap; }
    #topbar .guide-link { font-family: 'Source Code Pro', monospace; font-size: 9px; letter-spacing: 0.08em; text-transform: uppercase; color: #8d877c; text-decoration: none; white-space: nowrap; }
    #topbar .guide-link:hover { color: #9c502e; }
    #layout { display: grid; grid-template-columns: var(--left-w, 220px) 6px 1fr 6px var(--right-w, 340px); flex: 1; min-height: 0; }
    #left { padding: 12px; overflow-y: auto; border-right: 1px solid #ddd; min-width: 0; }
    #centre { display: flex; flex-direction: column; overflow: hidden; min-width: 0; }
    .resizer { cursor: col-resize; background: transparent; position: relative; }
    .resizer::after { content: ''; position: absolute; top: 0; bottom: 0; left: 2px; width: 2px; background: #ddd; }
    .resizer:hover::after, .resizer.dragging::after { background: #999; }
    #toolbar { display: flex; gap: 6px; padding: 6px 12px; align-items: center; flex-wrap: wrap; }
    #toolbar .toolbar-label { font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: #888; margin-right: 2px; }
    #toolbar button { font: inherit; font-size: 12px; padding: 3px 8px; cursor: pointer; }
    #toolbar button.active { background: #333; color: #fff; }
    #toolbar label.file-button { font-size: 12px; padding: 3px 8px; border: 1px solid #888; cursor: pointer; }
    #toolbar label.fenestration-toggle { display: flex; align-items: center; gap: 5px; font-size: 12px; padding: 3px 8px; border: 1px dashed #888; cursor: pointer; }
    #toolbar input[type=file] { display: none; }
    /* Import/Compare live under Generate now (§5.4 groups them with the regenerate action rather
       than the export toolbar, since both act on/around the current field, not export it). */
    #left .side-actions { margin-top: 8px; display: flex; flex-direction: column; gap: 6px; }
    #left .side-actions button, #left .side-actions label.file-button {
      font: inherit; font-size: 12px; padding: 6px 8px; cursor: pointer; border: 1px solid #888; background: #fff; text-align: center; box-sizing: border-box;
    }
    #left .side-actions button.active { background: #333; color: #fff; border-color: #333; }
    #left .side-actions input[type=file] { display: none; }
    /* safe center: centers the drawing when there's slack room (the common case, now that the
       plan auto-fits to the available space) but falls back to start-alignment instead of
       clipping if a field is ever too large to fit — plain center alignment can hide the
       overflowing edge behind the container boundary with no way to scroll to it. */
    /* Plan is always drawn with +y (lattice/site "up") on screen, which is true north only when
       northBearingOfY is 0 — the needle rotates to keep pointing at true north otherwise (render()
       sets its transform each time northBearingOfY can have changed). */
    #compass { flex: 0 0 auto; display: flex; justify-content: center; padding: 4px 0 0; color: #888; }
    #plan { flex: 1; overflow: auto; padding: 12px; display: flex; gap: 12px; justify-content: safe center; align-items: safe center; }
    #plan .plan-pane { display: flex; flex-direction: column; align-items: center; gap: 4px; }
    #plan .plan-pane h4 { margin: 0; font-size: 11px; text-transform: uppercase; color: #888; font-weight: 500; }
    #right { padding: 12px; overflow-y: auto; border-left: 1px solid #ddd; min-width: 0; }
    #field-table, #court-table { overflow-x: auto; }
    /* Stacked label-over-input rather than side-by-side: a fixed input width alongside a label
       overflowed the Parameters column at every width we tested, forcing an internal horizontal
       scrollbar — stacking adapts cleanly down to the resizer's own minimum width. */
    .control-row { display: flex; flex-direction: column; align-items: stretch; gap: 2px; margin-bottom: 8px; }
    .control-row span { color: #555; font-size: 11px; }
    .control-row input, .control-row select { width: 100%; box-sizing: border-box; }
    details.advanced summary { cursor: pointer; margin: 8px 0 4px; color: #555; }
    /* Style reference: the reference screenshot's full-width black "GET QUOTE" bar — the one
       action that commits pending parameter edits, so it earns the same weight. Sticky so it
       stays reachable while scrolling a tall parameter list, on both desktop and the mobile
       RULE tab (§5.1: "no rotation slider... a parameter change regenerates the field" — this
       button is what now performs that regeneration, deliberately, instead of on every edit). */
    #generate-btn {
      display: block; width: 100%; margin-top: 16px; padding: 14px 0; position: sticky; bottom: 0;
      background: #1a1a1a; color: #fff; border: none; cursor: pointer;
      font: inherit; font-size: 12px; letter-spacing: 0.1em; text-transform: uppercase; font-weight: 600;
    }
    #generate-btn:hover { background: #000; }
    #generate-btn.dirty { background: #9c502e; }
    #generate-btn.dirty:hover { background: #7c3f24; }
    table { border-collapse: collapse; width: 100%; margin-bottom: 16px; font-size: 12px; }
    th, td { text-align: left; padding: 2px 6px; border-bottom: 1px solid #eee; white-space: nowrap; }
    th { color: #777; font-weight: 500; }
    h3 { font-size: 12px; text-transform: uppercase; color: #888; margin: 0 0 6px; }
    #status { padding: 4px 12px; font-size: 11px; color: #999; }
    /* Void extraction's sightline pass is the slow step (evaluate.worker.ts) — busy replaces the
       quiet default styling with something that reads as "still working," not "stuck." */
    #status.busy { margin: 4px 12px; padding: 6px 10px; font-size: 12px; font-weight: 600; color: #7c3f24; background: #f6e9d8; border: 1px solid #e0c9a6; border-radius: 3px; }
    #plan.voids-pending svg .void { opacity: 0.35; transition: opacity 0.15s; }
    #court-table.voids-pending { opacity: 0.4; transition: opacity 0.15s; }
    #volume-detail { padding: 6px 12px; font-family: monospace; font-size: 11px; line-height: 1.5; white-space: pre-line; border-top: 1px solid #ddd; background: #fafaf8; color: #333; }
    #volume-detail.empty { color: #999; font-style: italic; }

    /* Mobile tab bar — hidden entirely above the breakpoint; typography (all-caps, letter-spaced,
       underline-active) borrowed from the reference screenshot's RANGE/STORIES/RESOURCES/ABOUT bar. */
    #mobile-tabs { display: none; }
    @media (max-width: 860px) {
      #mobile-tabs { display: flex; align-items: center; border-bottom: 1px solid #ddd; }
      #mobile-tabs button {
        font: inherit; background: none; border: none; cursor: pointer; padding: 12px 14px;
        font-size: 11px; letter-spacing: 0.08em; text-transform: uppercase; color: #888;
        border-bottom: 2px solid transparent;
      }
      #mobile-tabs button.active { color: #1a1a1a; border-bottom-color: #1a1a1a; font-weight: 600; }
      #mobile-tabs .tab-divider { width: 1px; align-self: stretch; background: #ddd; margin: 8px 0; }
      #layout { display: flex; flex-direction: column; }
      .resizer { display: none; }
      #left, #centre, #right { border: none; width: 100%; }
      #centre { flex: 1; min-height: 0; }
      #right { flex: 1; min-height: 0; }
      #plan { flex-direction: column; }
      .mobile-hidden { display: none !important; }
    }
  </style>
  <div id="topbar">
    <span class="wordmark">space it&nbsp;&nbsp; on the &nbsp;&nbsp;land</span>
    <a class="guide-link" href="/about.html" target="_blank" rel="noopener">what is this?</a>
  </div>
  <div id="mobile-tabs">
    <button id="tab-rule" data-tab="rule">Rule</button>
    <span class="tab-divider"></span>
    <button id="tab-plan" data-tab="plan">Plan</button>
    <button id="tab-numbers" data-tab="numbers">Numbers</button>
  </div>
  <div id="layout">
    <div id="left">
      <h3>Parameters</h3><div id="controls"></div><button id="generate-btn">Generate</button>
      <div class="side-actions">
        <label class="file-button">Import<input id="import-json" type="file" accept="application/json" /></label>
        <button id="compare-toggle">Compare</button>
      </div>
    </div>
    <div id="resizer-left" class="resizer"></div>
    <div id="centre">
      <div id="compass" title="true north">
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
          <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.5" />
          <line id="compass-needle" x1="12" y1="12" x2="12" y2="3" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
        </svg>
      </div>
      <div id="plan"></div>
      <div id="volume-detail" class="empty">tap a volume to see its detail</div>
      <div id="status"></div>
      <div id="toolbar">
        <span class="toolbar-label">Export</span>
        <label class="fenestration-toggle" title="Fenestration addendum, drylands strategy — experimental, opt-in. Off by default; leaves the Shape It export's output exactly as it was."><input id="fenestration-toggle" type="checkbox" />drylands openings (experimental)</label>
        <button id="export-json">JSON</button>
        <button id="export-svg">SVG</button>
        <button id="export-csv">CSV</button>
        <button id="export-buildit">Shape It</button>
      </div>
    </div>
    <div id="resizer-right" class="resizer"></div>
    <div id="right">
      <h3>Field</h3><div id="field-table"></div>
      <h3>Courts</h3><div id="court-table"></div>
    </div>
  </div>
`;

const leftEl = document.getElementById('controls')!;
const generateBtn = document.getElementById('generate-btn')!;
const planEl = document.getElementById('plan')!;
const statusEl = document.getElementById('status')!;
const compassNeedle = document.getElementById('compass-needle')!;
const fieldTableEl = document.getElementById('field-table')!;
const courtTableEl = document.getElementById('court-table')!;
const exportJsonBtn = document.getElementById('export-json')!;
const exportSvgBtn = document.getElementById('export-svg')!;
const exportCsvBtn = document.getElementById('export-csv')!;
const exportBuilditBtn = document.getElementById('export-buildit')!;
const fenestrationToggle = document.getElementById('fenestration-toggle') as HTMLInputElement;
const importInput = document.getElementById('import-json') as HTMLInputElement;
const compareToggleBtn = document.getElementById('compare-toggle')!;
const layoutEl = document.getElementById('layout')!;
const resizerLeftEl = document.getElementById('resizer-left')!;
const resizerRightEl = document.getElementById('resizer-right')!;
const leftPanelEl = document.getElementById('left')!;
const centrePanelEl = document.getElementById('centre')!;
const rightPanelEl = document.getElementById('right')!;
const volumeDetailEl = document.getElementById('volume-detail')!;
const ruleTabBtn = document.getElementById('tab-rule')!;
const planTabBtn = document.getElementById('tab-plan')!;
const numbersTabBtn = document.getElementById('tab-numbers')!;

// Mobile tab bar (<= 860px, see the media query above): RULE is exclusive (a distinct editing
// mode — no reason to share screen space with the result), PLAN/NUMBERS are independently
// toggleable so they can be viewed alone or together (stacked, there's no width for side-by-side)
// — "keep together, or just one" per the design discussion. At least one of plan/numbers must
// stay visible; toggling the last one off is a no-op rather than leaving the screen blank.
interface MobilePanels {
  showRule: boolean;
  showPlan: boolean;
  showNumbers: boolean;
}
const MOBILE_PANELS_KEY = 'compound-lattice-mobile-panels';

function loadMobilePanels(): MobilePanels {
  try {
    const raw = localStorage.getItem(MOBILE_PANELS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<MobilePanels>;
      if (typeof parsed.showRule === 'boolean' && typeof parsed.showPlan === 'boolean' && typeof parsed.showNumbers === 'boolean') {
        return { showRule: parsed.showRule, showPlan: parsed.showPlan, showNumbers: parsed.showNumbers };
      }
    }
  } catch {
    // localStorage unavailable — fall through to the default.
  }
  return { showRule: false, showPlan: true, showNumbers: false };
}

function applyMobilePanels(panels: MobilePanels): void {
  const showLeft = panels.showRule;
  const showCentre = !panels.showRule && panels.showPlan;
  const showRight = !panels.showRule && panels.showNumbers;
  leftPanelEl.classList.toggle('mobile-hidden', !showLeft);
  centrePanelEl.classList.toggle('mobile-hidden', !showCentre);
  rightPanelEl.classList.toggle('mobile-hidden', !showRight);
  ruleTabBtn.classList.toggle('active', showLeft);
  planTabBtn.classList.toggle('active', showCentre);
  numbersTabBtn.classList.toggle('active', showRight);
}

function saveAndApplyMobilePanels(panels: MobilePanels): void {
  try {
    localStorage.setItem(MOBILE_PANELS_KEY, JSON.stringify(panels));
  } catch {
    // localStorage unavailable — the choice still applies for this session, just won't persist.
  }
  applyMobilePanels(panels);
}

ruleTabBtn.addEventListener('click', () => {
  saveAndApplyMobilePanels({ ...loadMobilePanels(), showRule: true });
});
planTabBtn.addEventListener('click', () => {
  const panels = loadMobilePanels();
  // Coming from Rule, land on Plan alone — not a stale Numbers flag left over from before Rule
  // was opened. Split view is something you build deliberately by tapping the other tab next,
  // not a leftover you land on by surprise.
  if (panels.showRule) {
    saveAndApplyMobilePanels({ showRule: false, showPlan: true, showNumbers: false });
    return;
  }
  const showPlan = !panels.showPlan;
  if (!showPlan && !panels.showNumbers) return; // keep at least one of plan/numbers visible
  saveAndApplyMobilePanels({ ...panels, showPlan });
});
numbersTabBtn.addEventListener('click', () => {
  const panels = loadMobilePanels();
  if (panels.showRule) {
    saveAndApplyMobilePanels({ showRule: false, showPlan: false, showNumbers: true });
    return;
  }
  const showNumbers = !panels.showNumbers;
  if (!showNumbers && !panels.showPlan) return; // keep at least one of plan/numbers visible
  saveAndApplyMobilePanels({ ...panels, showNumbers });
});

applyMobilePanels(loadMobilePanels());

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
      render(); // re-fit the plan to the column's new width — only on drag end, not per mousemove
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
  selectedVoidId: string | null;
  voidsPending: boolean;
  compareSnapshot: CompareSnapshot | null;
  lastVolumeId: string | null;
  paramsDirty: boolean;
}

let state: AppState = {
  params: DEFAULT_PARAMS,
  annotations: [],
  slots: {},
  order: [],
  voids: [],
  selectedVoidId: null,
  voidsPending: false,
  compareSnapshot: null,
  lastVolumeId: null,
  paramsDirty: false,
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
  render();
};

worker.onerror = (ev: ErrorEvent) => {
  statusEl.classList.remove('busy');
  statusEl.textContent = `generation failed: ${ev.message}`;
};

function regenerate(): void {
  state.paramsDirty = false;
  generateBtn.classList.remove('dirty');
  statusEl.classList.add('busy');
  statusEl.textContent = 'generating — larger fields can take a while, please be patient…';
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
    state.voidsPending = false;
    statusEl.classList.remove('busy');
    statusEl.textContent = '';
    render();
  };
  w.onerror = (ev: ErrorEvent) => {
    statusEl.classList.remove('busy');
    statusEl.textContent = `evaluation failed: ${ev.message}`;
    state.voidsPending = false;
    render();
  };
  return w;
}

// The sightline pass this kicks off is the slow step (evaluate.worker.ts) — surfaced here, not just
// in regenerate(), since clicking a volume (onVolumeClick) re-evaluates too and used to leave the
// status line blank for the whole wait.
function reEvaluate(): void {
  for (const id of state.order) resolveState(state.slots[id]!, state.annotations, state.slots);
  const obbs = builtObbsOf(state.slots, state.order);
  const heights = builtHeightsOf(state.slots, state.order);

  evalWorker?.terminate();
  evalWorker = spawnEvalWorker();
  pendingEvalRequestId = nextEvalRequestId++;
  state.voidsPending = true;
  statusEl.classList.add('busy');
  statusEl.textContent = 'evaluating courtyards — this can take a while on larger fields, please be patient…';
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
  state.lastVolumeId = slotId; // drives the volume-detail strip — the no-hover, tap-driven readout
  reEvaluate();
  render();
}

function onCourtSelect(voidId: string | null): void {
  state.selectedVoidId = voidId;
  render();
}

// Params no longer regenerate on every edit (§5.1's "a parameter change regenerates the field" is
// now mediated by the Generate button below) — an edit just records the pending change and flags
// it, without touching leftEl/render(): rebuilding the controls form on every keystroke-commit
// would recreate the very input the user just finished editing, stealing focus right after.
// Patches the "height" input's disabled/value state directly rather than going through render()
// (which would rebuild the whole Parameters form and steal focus from whatever's mid-edit, the
// same reason onParamsChange itself no longer re-renders). Runs after every param edit, not just
// heightByTier ones, since it's cheap and the alternative is guessing which edits might matter.
function syncHeightField(): void {
  const input = document.getElementById('height-input') as HTMLInputElement | null;
  if (!input) return;
  const values = (['service', 'habitable', 'primary'] as const).flatMap((t) => [state.params.heightByTier[t].min, state.params.heightByTier[t].max]);
  const uniform = values.every((v) => v === values[0]);
  input.disabled = !uniform;
  if (uniform) {
    input.value = String(values[0]);
    input.placeholder = '';
  } else {
    input.value = '';
    input.placeholder = 'mixed, see Advanced';
  }
}

function onParamsChange(next: Params): void {
  state.params = next;
  state.paramsDirty = true;
  generateBtn.classList.add('dirty');
  if (!state.voidsPending) statusEl.textContent = 'parameters changed — click Generate to apply';
  syncHeightField();
}

// §5.5 export. JSON/CSV read straight from state; SVG re-serializes the plan that's already on
// screen (querying #plan-live rather than re-rendering means what you export is exactly what you
// were just looking at, rays and selection included). render.json (Appendix B) has no export
// button of its own — Shape It builds it internally via buildRenderJson and converts it on the fly.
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

// shapeit.onthe.land requires its own project shape (version/shape/material/openings render.json
// doesn't carry) — this skips a round trip through cli/toBuildit.ts and gives back a file Shape It
// will actually load, straight from the browser.
//
// The fenestration checkbox is opt-in and defaults unchecked — unticked, this calls toBuildit()
// exactly as before this addendum existed, same output as always. Ticking it is the only thing
// that can change what comes out; the checkbox itself can't touch generation or the plan.
function exportBuildit(): void {
  const render = buildRenderJson(state.params, state.slots, state.order, state.voids);
  const useFenestration = fenestrationToggle.checked;
  let declined = '';
  const project = toBuildit(render, useFenestration ? { fenestration: 'drylands', onFenestrationDeclined: (reason) => { declined = reason; } } : {});
  downloadFile('buildit-project.json', JSON.stringify(project, null, 2), 'application/json');

  if (useFenestration) {
    const openingCount = project.volumes.reduce((n, v) => n + v.openings.length, 0);
    statusEl.textContent = declined ? `fenestration: ${declined}` : `exported ${project.volumes.length} volume(s), ${openingCount} opening(s) — drylands, elevationFt=${render.site.elevationFt ?? 'unset (latitude fallback)'}`;
  }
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
exportBuilditBtn.addEventListener('click', exportBuildit);
compareToggleBtn.addEventListener('click', onCompareToggle);
importInput.addEventListener('change', () => {
  const file = importInput.files?.[0];
  if (file) onImportFile(file);
  importInput.value = ''; // allow re-importing the same filename consecutively
});
generateBtn.addEventListener('click', regenerate);

const MIN_PX_PER_FT = 3;
const MAX_PX_PER_FT = 12;
const PLAN_PAD_PX = 40; // matches plan.ts's own pad*2 margin around the drawing

// Scales the drawing to fill whatever room the window actually gives the plan pane, instead of a
// fixed 4px/ft that leaves a small drawing stranded in a sea of empty space on a wide monitor.
function fitPxPerFt(bounds: PlanBounds, availWidth: number, availHeight: number): number {
  const extentX = Math.max(1, bounds.maxX - bounds.minX);
  const extentY = Math.max(1, bounds.maxY - bounds.minY);
  const fit = Math.min((availWidth - PLAN_PAD_PX) / extentX, (availHeight - PLAN_PAD_PX) / extentY);
  return Math.max(MIN_PX_PER_FT, Math.min(MAX_PX_PER_FT, fit));
}

function renderPlanArea(): void {
  const availWidth = planEl.clientWidth;
  const availHeight = planEl.clientHeight;
  const snap = state.compareSnapshot;
  if (snap) {
    const paneGap = 12;
    const paneWidth = (availWidth - paneGap) / 2;
    const liveFit = fitPxPerFt(planBounds(state.slots, state.order, state.voids), paneWidth, availHeight);
    const snapFit = fitPxPerFt(planBounds(snap.slots, snap.order, snap.voids), paneWidth, availHeight);
    // §5.4: "a second plan at a parameter snapshot, same scale" — the more zoomed-out of the two
    // fits, so neither pane overflows its half of the split.
    const pxPerFt = Math.min(liveFit, snapFit);
    planEl.innerHTML = `
      <div class="plan-pane"><h4>current</h4><div id="plan-live"></div></div>
      <div class="plan-pane"><h4>snapshot</h4><div id="plan-compare"></div></div>
    `;
    renderPlan(document.getElementById('plan-live')!, state.slots, state.order, state.voids, {
      onVolumeClick,
      onCourtSelect,
      selectedVoidId: state.selectedVoidId,
      pxPerFt,
    });
    renderPlan(document.getElementById('plan-compare')!, snap.slots, snap.order, snap.voids, {
      onVolumeClick: () => {},
      onCourtSelect: () => {},
      selectedVoidId: null,
      pxPerFt,
    });
  } else {
    const pxPerFt = fitPxPerFt(planBounds(state.slots, state.order, state.voids), availWidth, availHeight);
    planEl.innerHTML = '<div id="plan-live"></div>';
    renderPlan(document.getElementById('plan-live')!, state.slots, state.order, state.voids, {
      onVolumeClick,
      onCourtSelect,
      selectedVoidId: state.selectedVoidId,
      pxPerFt,
    });
  }
}

// Window resizes and column-divider drags change how much room the plan has — re-fit on both
// (debounced on window resize, which can fire dozens of times a second; the column resizer already
// only calls this via applyColumnWidths's caller on mouseup, not per-move, so no debounce needed there).
let resizeDebounce = -1;
window.addEventListener('resize', () => {
  window.clearTimeout(resizeDebounce);
  resizeDebounce = window.setTimeout(() => render(), 120);
});

function renderVolumeDetail(): void {
  const slot = state.lastVolumeId ? state.slots[state.lastVolumeId] : undefined;
  if (slot) {
    volumeDetailEl.textContent = tooltipText(slot);
    volumeDetailEl.classList.remove('empty');
  } else {
    volumeDetailEl.textContent = 'tap a volume to see its detail';
    volumeDetailEl.classList.add('empty');
  }
}

function render(): void {
  // northBearingOfY is the true compass bearing of the plan's own +y ("up") axis — the needle
  // rotates by its negative to keep pointing at true north (bearing 0) regardless.
  compassNeedle.setAttribute('transform', `rotate(${-state.params.northBearingOfY} 12 12)`);
  renderControls(leftEl, state.params, onParamsChange);
  renderFieldTable(fieldTableEl, state.slots, state.order, onVolumeClick);
  renderCourtTable(courtTableEl, state.voids, state.selectedVoidId, onCourtSelect);
  renderVolumeDetail();
  // After the surrounding elements' content is set, not before: the plan sits above them now and
  // its fit-to-window sizing reads their heights via clientHeight, so it needs their current
  // content in the DOM already, not last render's.
  renderPlanArea();
  planEl.classList.toggle('voids-pending', state.voidsPending);
  courtTableEl.classList.toggle('voids-pending', state.voidsPending);
  compareToggleBtn.classList.toggle('active', Boolean(state.compareSnapshot));
}

// Populate the Parameters panel immediately, before the first generation ever runs — render() is
// otherwise only called from inside the generate/evaluate worker callbacks, so without this the
// panel sat empty for the whole first generation (REPAIR-QUEUE.md).
renderControls(leftEl, state.params, onParamsChange);
regenerate();
