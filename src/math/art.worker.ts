import { approximateStroke, type FitOptions, type FittedCurve } from './fit';
import { extractImageContours, type ImageOptions } from './image-contours';
import { ART_CATALOG, createArt } from './art-library';
import { computeGraphs } from './universal';
import { approximationError } from './approximation-error';
import type { MathObject, Vec2 } from '../types';
function preview(curves: FittedCurve[]) {
  const objects: MathObject[] = curves.map((c, i) => ({
    id: String(i),
    name: c.name,
    expression: c.expression,
    color: c.color || '#ab8bfa',
    fill: c.fill,
    visible: true,
    opacity: 1,
    width: 2,
  }));
  let maxX = 0,
    maxY = 0;
  curves.forEach((c) =>
    c.points.forEach((p) => {
      maxX = Math.max(maxX, Math.abs(p[0]));
      maxY = Math.max(maxY, Math.abs(p[1]));
    }),
  );
  const scale = Math.min(90, 320 / Math.max(1, maxX), 200 / Math.max(1, maxY));
  return {
    plots: computeGraphs(objects, { x: 0, y: 0, scale, ratio: 1 }, 700, 440, {}, 'low'),
    previewScale: scale,
  };
}
self.onmessage = (
  e: MessageEvent<{
    request: number;
    type: 'strokes' | 'image' | 'preview' | 'gallery';
    curves?: FittedCurve[];
    strokes?: Vec2[][];
    options: FitOptions & ImageOptions;
    pixels?: Uint8ClampedArray;
    width?: number;
    height?: number;
  }>,
) => {
  const d = e.data;
  try {
    if (d.type === 'gallery') {
      const drawings = ART_CATALOG.map((item) => {
        const project = createArt(item.id);
        return {
          id: item.id,
          objects: project.objects,
          plots: computeGraphs(
            project.objects,
            { x: 0, y: 0, scale: 24, ratio: 1 },
            200,
            168,
            {},
            'low',
          ),
        };
      });
      self.postMessage({ request: d.request, phase: 'complete', drawings });
      return;
    }
    let result: { curves: FittedCurve[]; warning?: string };
    if (d.type === 'preview') result = { curves: d.curves || [] };
    else if (d.type === 'strokes')
      result = {
        curves: (d.strokes || []).flatMap((stroke, i) => {
          self.postMessage({
            request: d.request,
            phase: 'progress',
            done: i,
            total: d.strokes!.length,
          });
          return approximateStroke(stroke, d.options);
        }),
      };
    else
      result = extractImageContours(d.pixels!, d.width!, d.height!, d.options, (done, total) =>
        self.postMessage({ request: d.request, phase: 'progress', done, total }),
      );
    if (result.curves.length > 1200) {
      result.curves = result.curves.slice(0, 1200);
      result.warning = 'Достигнут бюджет 1200 кривых. Уменьшите число штрихов или детализацию.';
    }
    const rendered = preview(result.curves);
    for (let i = 0; i < result.curves.length; i++) {
      const p = rendered.plots[i];
      if (p && !p.error) {
        const error = approximationError(result.curves[i].points, p.segments);
        if (error !== null) result.curves[i].error = error;
      }
    }
    self.postMessage({
      request: d.request,
      phase: 'complete',
      ...result,
      ...rendered,
    });
  } catch (error) {
    self.postMessage({
      request: d.request,
      phase: 'error',
      error: error instanceof Error ? error.message : 'Не удалось преобразовать контуры',
    });
  }
};
