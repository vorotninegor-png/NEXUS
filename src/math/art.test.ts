import { it, expect } from 'vitest';
import { ART_CATALOG, createArt } from './art-library';
import { approximateStroke, fitCircle } from './fit';
import { extractImageContours } from './image-contours';
import { computeGraphs } from './universal';
import type { MathObject, Vec2 } from '../types';
const view = { x: 0, y: 0, scale: 60, ratio: 1 };
function graph(expression: string): MathObject {
  return {
    id: crypto.randomUUID(),
    name: 'Контур',
    expression,
    color: '#ab8bfa',
    visible: true,
    opacity: 1,
    width: 2,
  };
}
for (const item of ART_CATALOG)
  it(`Art: ${item.name} consists of working editable equations`, () => {
    const art = createArt(item.id),
      plots = computeGraphs(art.objects, view, 600, 500, {}, 'low');
    expect(plots).toHaveLength(art.objects.length);
    expect(plots.flatMap((p) => (p.error ? [p.error] : []))).toEqual([]);
    expect(plots.every((p) => p.segments.length || p.points?.length)).toBe(true);
  });
it('recognizes a noisy drawn circle with numerical least squares', () => {
  const stroke: Vec2[] = Array.from({ length: 181 }, (_, i) => {
    const t = (i * Math.PI) / 90,
      r = 1.5 + 0.012 * Math.sin(i * 3);
    return [0.4 + r * Math.cos(t), -0.25 + r * Math.sin(t)];
  });
  const circle = fitCircle(stroke)!;
  expect(circle.center[0]).toBeCloseTo(0.4, 2);
  expect(circle.r).toBeCloseTo(1.5, 2);
  const fit = approximateStroke(stroke, { detail: 80, method: 'auto' });
  expect(fit).toHaveLength(1);
  expect(fit[0].name).toContain('Окружность');
  expect(fit[0].error).toBeLessThan(0.02);
  expect(
    computeGraphs(
      fit.map((c) => graph(c.expression)),
      view,
      600,
      500,
      {},
      'low',
    )[0].error,
  ).toBeUndefined();
});
it('approximates arbitrary open strokes with editable Bezier segments', () => {
  const stroke: Vec2[] = Array.from({ length: 200 }, (_, i) => {
    const x = i / 40 - 2.5;
    return [x, Math.sin(2 * x) * 0.7 + 0.1 * x * x];
  });
  const fit = approximateStroke(stroke, { detail: 80, method: 'bezier' });
  expect(fit.length).toBeGreaterThan(1);
  expect(fit.every((c) => c.expression.startsWith('bezier('))).toBe(true);
  expect(Math.max(...fit.map((c) => c.error))).toBeLessThan(0.05);
  expect(
    computeGraphs(
      fit.map((c) => graph(c.expression)),
      view,
      600,
      500,
      {},
      'low',
    ).every((p) => !p.error),
  ).toBe(true);
});
it('extracts local raster contours and preserves holes as even-odd compound paths', () => {
  const width = 96,
    height = 96,
    pixels = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const r = Math.hypot(x - 48, y - 48),
        i = (y * width + x) * 4,
        v = r < 32 && r > 17 ? 0 : 255;
      pixels.set([v, v, v, 255], i);
    }
  const result = extractImageContours(pixels, width, height, {
    threshold: 180,
    noise: 1,
    detail: 70,
    mode: 'balanced',
    colors: false,
    fill: true,
  });
  expect(result.curves).toHaveLength(1);
  expect(result.curves[0].expression).toMatch(/^compound\(/);
  const plots = computeGraphs(
    result.curves.map((c) => ({ ...graph(c.expression), fill: true })),
    view,
    600,
    500,
    {},
    'low',
  );
  expect(plots[0].error).toBeUndefined();
  expect(plots[0].closed).toBe(true);
  expect(plots[0].segments).toHaveLength(2);
});
