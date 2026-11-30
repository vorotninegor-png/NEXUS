import { buildUnifiedMesh } from './spatial';
import { graphObject } from './universal';
import { prepareEnvironment } from './environment';
import type { MathObject, Viewport } from '../types';
let current = 0;
self.onmessage = async (
  e: MessageEvent<{
    objects: MathObject[];
    allObjects?: MathObject[];
    scope: Record<string, number>;
    quality: string;
    request?: number;
    view?: Viewport;
    type?: 'cancel';
  }>,
) => {
  const token = ++current,
    d = e.data;
  if (d.type === 'cancel') return;
  const all = d.allObjects || d.objects,
    env = prepareEnvironment(all, d.scope, 8000),
    meshes = [];
  const visible = d.objects.filter((o) => o.visible);
  for (const [i, o] of visible.entries()) {
    if (token !== current) return;
    meshes.push(buildUnifiedMesh(o, all, d.scope, d.quality, env, d.view, graphObject));
    self.postMessage({ request: d.request, phase: 'progress', done: i + 1, total: visible.length });
    await new Promise((r) => setTimeout(r, 0));
  }
  if (token === current)
    self.postMessage({ request: d.request, phase: 'complete', meshes, variables: env.variables });
};
