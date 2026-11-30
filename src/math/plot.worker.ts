import { plotObject } from './engine';
import type { MathObject, Viewport } from '../types';
self.onmessage = (
  e: MessageEvent<{
    request: number;
    objects: MathObject[];
    view: Viewport;
    width: number;
    height: number;
    scope: Record<string, number>;
    quality: string;
    radians: boolean;
  }>,
) => {
  const d = e.data;
  self.postMessage({
    request: d.request,
    plots: d.objects.map((o) =>
      plotObject(o, d.view, d.width, d.height, d.scope, d.quality, d.radians),
    ),
  });
};
