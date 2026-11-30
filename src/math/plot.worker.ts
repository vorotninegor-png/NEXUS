import { graphObject } from './universal';
import { prepareEnvironment, definition } from './environment';
import type { MathObject, PlotData, Viewport } from '../types';
interface Job {
  request: number;
  objects: MathObject[];
  view: Viewport;
  width: number;
  height: number;
  scope: Record<string, number>;
  quality: string;
  radians: boolean;
  type?: 'cancel';
}
let current = 0;
const cache = new Map<string, PlotData>();
let cachedVertices = 0;
const hash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};
self.onmessage = async (e: MessageEvent<Job>) => {
  const d = e.data,
    token = ++current;
  if (d.type === 'cancel') return;
  const start = performance.now(),
    env = prepareEnvironment(d.objects, d.scope),
    signature = hash(
      JSON.stringify([d.objects.filter((o) => definition(o)).map((o) => o.expression), d.scope]),
    ),
    base = JSON.stringify([d.view, d.width, d.height, d.quality, d.radians, signature]),
    plots: PlotData[] = [];
  let vertices = 0;
  for (let i = 0; i < d.objects.length; i++) {
    if (token !== current) return;
    const o = d.objects[i],
      key = JSON.stringify([
        o.id,
        o.expression,
        o.visible,
        o.domain,
        o.transform,
        o.fill,
        o.display2d,
        o.kind,
        o.strokes,
        o.position,
        o.spatial,
        base,
      ]);
    let plot = cache.get(key);
    if (!plot) {
      plot = graphObject(o, d.view, d.width, d.height, env, d.quality, d.radians);
      if (!plot.error) {
        cache.set(key, plot);
        cachedVertices += plot.segments.reduce((n, s) => n + s.length, 0);
      }
    }
    plots.push(plot);
    vertices += plot.segments.reduce((n, s) => n + s.length, 0);
    if (vertices > 160000) {
      plots.push({
        id: o.id,
        segments: [],
        error: 'Достигнут бюджет вершин. Скройте часть слоёв или уменьшите качество.',
      });
      break;
    }
    if (i % 4 === 0) {
      self.postMessage({
        request: d.request,
        phase: 'progress',
        done: i + 1,
        total: d.objects.length,
      });
      await new Promise((r) => setTimeout(r, 0));
    }
  }
  while (cache.size > 200 || cachedVertices > 250000) {
    const key = cache.keys().next().value;
    if (key === undefined) break;
    const p = cache.get(key)!;
    cachedVertices -= p.segments.reduce((n, s) => n + s.length, 0);
    cache.delete(key);
  }
  if (token === current)
    self.postMessage({
      request: d.request,
      phase: 'complete',
      plots,
      duration: performance.now() - start,
    });
};
