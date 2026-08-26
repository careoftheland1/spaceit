// §6: "generation (§2.3 is the one computation that can take seconds)" runs in a worker so the UI
// thread stays responsive. State changes (§2.8) are synchronous and never come through here.
import { generateParcel, type Annotation } from '../../core/accrete.js';
import type { Params } from '../../core/params.js';

export interface GenerateRequest {
  requestId: number;
  params: Params;
  annotations: Annotation[];
}

export interface GenerateResponse {
  requestId: number;
  result: ReturnType<typeof generateParcel>;
}

self.onmessage = (ev: MessageEvent<GenerateRequest>) => {
  const { requestId, params, annotations } = ev.data;
  const result = generateParcel(params, annotations);
  const response: GenerateResponse = { requestId, result };
  (self as unknown as Worker).postMessage(response);
};
