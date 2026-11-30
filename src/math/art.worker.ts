import { approximateStroke, type FitOptions, type FittedCurve } from './fit';
import { extractImageContours, type ImageOptions } from './image-contours';
import { ART_CATALOG, createArt } from './art-library';
import { computeGraphs } from './universal';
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
  return computeGraphs(objects, { x: 0, y: 0, scale: 90, ratio: 1 }, 700, 440, {}, 'low');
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
    self.postMessage({
      request: d.request,
      phase: 'complete',
      ...result,
      plots: preview(result.curves),
    });
  } catch (error) {
    self.postMessage({
      request: d.request,
      phase: 'error',
      error: error instanceof Error ? error.message : 'Не удалось преобразовать контуры',
    });
  }
};
