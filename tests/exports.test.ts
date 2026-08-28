// §7 step 8 (Exports). Pure builders in ui/exports.ts, checked against a real generated field
// rather than hand-built fixtures — the point is that render.json's shape survives contact with
// what accrete.ts/voids.ts actually produce, and round-trips through toBuildit.ts (cli/toBuildit.ts)
// the way a user chaining the two tools would.
import { describe, expect, it } from 'vitest';
import { generateParcel } from '../core/accrete.js';
import { DEFAULT_PARAMS } from '../core/params.js';
import type { OBB } from '../core/params.js';
import { resolveState, builtObbsOf, builtHeightsOf } from '../core/resolve.js';
import { evaluateVoids } from '../core/voids.js';
import { buildProjectJson, buildRenderJson, courtTableCSV, fieldTableCSV, parseProjectJson, toBuildit } from '../ui/exports.js';

function generatedField() {
  const { slots, order } = generateParcel(DEFAULT_PARAMS);
  for (const id of order) resolveState(slots[id]!, []);
  const obbs: OBB[] = builtObbsOf(slots, order);
  const heights = builtHeightsOf(slots, order);
  const voids = evaluateVoids(obbs, heights, DEFAULT_PARAMS, false);
  return { slots, order, voids };
}

describe('exports', () => {
  it('buildProjectJson round-trips through parseProjectJson', () => {
    const project = buildProjectJson(DEFAULT_PARAMS, []);
    const text = JSON.stringify(project);
    const parsed = parseProjectJson(text);
    expect('error' in parsed).toBe(false);
    if (!('error' in parsed)) {
      expect(parsed.params).toEqual(DEFAULT_PARAMS);
      expect(parsed.annotations).toEqual([]);
    }
  });

  it('parseProjectJson rejects malformed input', () => {
    expect(parseProjectJson('not json')).toEqual({ error: 'not valid JSON' });
    expect(parseProjectJson('{}')).toEqual({ error: 'missing params or annotations' });
    expect(parseProjectJson('{"params":1,"annotations":[]}')).toEqual({ error: 'params is not an object' });
    expect(parseProjectJson('{"params":{},"annotations":{}}')).toEqual({ error: 'annotations is not an array' });
  });

  it(
    'buildRenderJson matches Appendix B shape: one mass per slot, site/sun from params',
    () => {
      const { slots, order, voids } = generatedField();
      const render = buildRenderJson(DEFAULT_PARAMS, slots, order, voids);

      expect(render.units).toBe('ft');
      expect(render.site).toEqual({ lat: DEFAULT_PARAMS.sun.lat, lon: DEFAULT_PARAMS.sun.lon, northBearingOfY: DEFAULT_PARAMS.northBearingOfY, elevationFt: DEFAULT_PARAMS.sun.elevationFt });
      expect(render.sun).toEqual({ date: DEFAULT_PARAMS.sun.date, utcOffsetHours: DEFAULT_PARAMS.sun.utcOffsetHours });
      expect(render.masses).toHaveLength(order.length);

      const m0 = render.masses[0]!;
      const s0 = slots[order[0]!]!;
      expect(m0.slotId).toBe(s0.id);
      expect(m0.cx).toBe(s0.obb.c.x);
      expect(m0.cy).toBe(s0.obb.c.y);
      expect(m0.w).toBe(s0.obb.w);
      expect(m0.d).toBe(s0.obb.d);
      expect(m0.angle).toBe(s0.obb.angle);
      expect(m0.h).toBe(s0.builtHeight ?? s0.height);

      expect(render.voids).toHaveLength(voids.length);
      if (voids.length > 0) {
        expect(render.voids[0]!.polygon[0]).toHaveLength(2); // [x, y] tuple, not {x, y}
      }
    },
    60_000,
  );

  it(
    'render.json produced here converts cleanly through toBuildit',
    () => {
      const { slots, order, voids } = generatedField();
      const render = buildRenderJson(DEFAULT_PARAMS, slots, order, voids);
      const project = toBuildit(render);
      const builtCount = order.filter((id) => slots[id]!.state === 'full' || slots[id]!.state === 'scaled').length;
      expect(project.volumes).toHaveLength(builtCount);
      for (const v of project.volumes) {
        expect(v.shape).toBe('cubiform');
        expect(typeof v.x).toBe('number');
        expect(typeof v.rot).toBe('number');
      }
    },
    60_000,
  );

  it(
    'fieldTableCSV and courtTableCSV emit one header row plus one row per entry',
    () => {
      const { slots, order, voids } = generatedField();
      const fieldCsv = fieldTableCSV(slots, order).split('\n');
      expect(fieldCsv).toHaveLength(order.length + 1);
      expect(fieldCsv[0]).toBe('id,tier,footprint,angle,parent,depth,band,state,span_exceeds_16');

      const courtCsv = courtTableCSV(voids).split('\n');
      expect(courtCsv).toHaveLength(voids.length + 1);
      expect(courtCsv[0]).toBe('id,kind,type,W,area,hit,gapDeg,porosity,HW,shadedHours,windExposure');
    },
    60_000,
  );
});
