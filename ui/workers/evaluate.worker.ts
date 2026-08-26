// evaluateVoids' extraction pass now casts rays per raster cell (core/extract.ts's sightline-based
// enclosed/exterior mask) and can take seconds, so it runs off the main thread like generation does
// — otherwise the primary interaction (§5.2: click a volume to cycle its state) freezes the tab on
// every click. A fresh worker per request, terminated and replaced by app.ts on the next request
// rather than queued behind it, is what makes rapid clicks drop stale evaluations instead of
// serializing through all of them.
import { evaluateVoids, type Void, type VoidParams } from '../../core/voids.js';
import type { OBB } from '../../core/params.js';

export interface EvaluateRequest {
  requestId: number;
  obbs: OBB[];
  heights: number[];
  params: VoidParams;
  computeShadeCurve: boolean;
}

export interface EvaluateResponse {
  requestId: number;
  voids: Void[];
}

self.onmessage = (ev: MessageEvent<EvaluateRequest>) => {
  const { requestId, obbs, heights, params, computeShadeCurve } = ev.data;
  const voids = evaluateVoids(obbs, heights, params, computeShadeCurve);
  const response: EvaluateResponse = { requestId, voids };
  (self as unknown as Worker).postMessage(response);
};
