// §5.1 Left: parameters — the rule. Kept deliberately secondary to the plan: no rotation slider,
// no per-volume angle input, no size slider (§5.1) — a parameter change regenerates the field, it
// doesn't hand-tune it. Advanced (rotation weights, search resolution, extraction radii) starts
// collapsed.
import { PALETTE } from '../core/palette.js';
import type { Params, Tier } from '../core/params.js';

export function renderControls(container: HTMLElement, params: Params, onChange: (next: Params) => void): void {
  const form = document.createElement('div');
  form.className = 'controls';

  const field = (label: string, input: HTMLElement) => {
    const row = document.createElement('label');
    row.className = 'control-row';
    const span = document.createElement('span');
    span.textContent = label;
    row.append(span, input);
    return row;
  };

  const numberInput = (value: number, step: number, apply: (v: number) => Params) => {
    const input = document.createElement('input');
    input.type = 'number';
    input.value = String(value);
    input.step = String(step);
    input.addEventListener('change', () => onChange(apply(Number(input.value))));
    return input;
  };

  const candidateCount = numberInput(params.candidateCount, 1, (v) => ({ ...params, candidateCount: Math.max(1, Math.min(24, Math.round(v))) }));
  form.appendChild(field('candidateCount', candidateCount));

  // Free text, not a picker: the seed is the one volume that doesn't need to be a fixed palette
  // member (it's depth 0 by construction and never enters the tier-substitution ladder any other
  // placement draws from — see resolveSeedFootprint in palette.ts). Accepts an existing palette id
  // or a literal "WxD" in feet. The datalist offers every palette size as a suggestion without
  // restricting input to them.
  const seedInput = document.createElement('input');
  seedInput.type = 'text';
  seedInput.value = params.seedFootprint;
  seedInput.setAttribute('list', 'seed-footprint-options');
  seedInput.placeholder = 'e.g. 18x22';
  const seedOptions = document.createElement('datalist');
  seedOptions.id = 'seed-footprint-options';
  for (const fp of PALETTE) {
    const opt = document.createElement('option');
    opt.value = fp.id;
    seedOptions.appendChild(opt);
  }
  seedInput.addEventListener('change', () => onChange({ ...params, seedFootprint: seedInput.value }));
  form.appendChild(field('seedFootprint', seedInput));
  form.appendChild(seedOptions);

  const entryBearing = numberInput(params.entryBearing, 5, (v) => ({ ...params, entryBearing: ((v % 360) + 360) % 360 }));
  form.appendChild(field('entryBearing', entryBearing));

  const gapMin = numberInput(params.gap.min, 1, (v) => ({ ...params, gap: { ...params.gap, min: v } }));
  form.appendChild(field('gap.min', gapMin));
  const gapMax = numberInput(params.gap.max, 1, (v) => ({ ...params, gap: { ...params.gap, max: v } }));
  form.appendChild(field('gap.max', gapMax));

  const tierRuleSelect = document.createElement('select');
  for (const rule of ['gradient', 'program'] as const) {
    const opt = document.createElement('option');
    opt.value = rule;
    opt.textContent = rule;
    if (rule === params.tierRule) opt.selected = true;
    tierRuleSelect.appendChild(opt);
  }
  tierRuleSelect.addEventListener('change', () => onChange({ ...params, tierRule: tierRuleSelect.value as Params['tierRule'] }));
  form.appendChild(field('tierRule', tierRuleSelect));

  // §8 item 5: one range per tier, not one wallHeight for every volume — heightFor (core/height.ts)
  // picks a point in the tier's own range per volume from its solved angle.
  (['service', 'habitable', 'primary'] as Tier[]).forEach((tier) => {
    const minInput = numberInput(params.heightByTier[tier].min, 1, (v) => ({
      ...params,
      heightByTier: { ...params.heightByTier, [tier]: { ...params.heightByTier[tier], min: v } },
    }));
    form.appendChild(field(`heightByTier.${tier}.min`, minInput));
    const maxInput = numberInput(params.heightByTier[tier].max, 1, (v) => ({
      ...params,
      heightByTier: { ...params.heightByTier, [tier]: { ...params.heightByTier[tier], max: v } },
    }));
    form.appendChild(field(`heightByTier.${tier}.max`, maxInput));
  });

  const windBearing = numberInput(params.wind.bearingFrom, 5, (v) => ({ ...params, wind: { bearingFrom: ((v % 360) + 360) % 360 } }));
  form.appendChild(field('wind.bearingFrom', windBearing));

  const sunDate = document.createElement('input');
  sunDate.type = 'date';
  sunDate.value = params.sun.date;
  sunDate.addEventListener('change', () => onChange({ ...params, sun: { ...params.sun, date: sunDate.value } }));
  form.appendChild(field('sun.date', sunDate));

  const details = document.createElement('details');
  details.className = 'advanced';
  const summary = document.createElement('summary');
  summary.textContent = 'Advanced';
  details.appendChild(summary);

  const weightRow = (name: keyof Params['rotation']['weights']) => {
    const input = numberInput(params.rotation.weights[name], 0.1, (v) => ({ ...params, rotation: { ...params.rotation, weights: { ...params.rotation.weights, [name]: v } } }));
    details.appendChild(field(`weights.${name}`, input));
  };
  (['enclosure', 'solar', 'windCourt', 'windVolume', 'chain', 'sprawl'] as const).forEach(weightRow);

  const solarTolerance = numberInput(params.rotation.solarTolerance, 5, (v) => ({ ...params, rotation: { ...params.rotation, solarTolerance: v } }));
  details.appendChild(field('solarTolerance', solarTolerance));
  const enclosureTarget = numberInput(params.rotation.enclosureTarget, 0.05, (v) => ({ ...params, rotation: { ...params.rotation, enclosureTarget: v } }));
  details.appendChild(field('enclosureTarget', enclosureTarget));

  form.appendChild(details);
  container.replaceChildren(form);
}
