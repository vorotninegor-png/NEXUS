import type { Vec2 } from '../types';
import { simplify, approximateStroke, type FittedCurve } from './fit';
import { stitchSegments } from './universal';
export interface ImageOptions {
  threshold: number;
  noise: number;
  detail: number;
  mode: 'simple' | 'balanced' | 'maximum';
  colors: boolean;
  fill: boolean;
}
const hex = (c: number[]) =>
  '#' +
  c
    .slice(0, 3)
    .map((v) => Math.round(v).toString(16).padStart(2, '0'))
    .join('');
function maskContours(mask: Uint8Array, width: number, height: number) {
  const segments: Vec2[][] = [];
  const at = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < width && y < height ? mask[y * width + x] : 0;
  for (let y = -1; y < height; y++)
    for (let x = -1; x < width; x++) {
      const v = [at(x, y), at(x + 1, y), at(x + 1, y + 1), at(x, y + 1)],
        edges: Vec2[] = [];
      const p: Vec2[] = [
        [x, y],
        [x + 1, y],
        [x + 1, y + 1],
        [x, y + 1],
      ];
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        if (v[i] !== v[j]) edges.push([(p[i][0] + p[j][0]) / 2, (p[i][1] + p[j][1]) / 2]);
      }
      if (edges.length === 2) segments.push(edges);
      else if (edges.length === 4) segments.push([edges[3], edges[0]], [edges[1], edges[2]]);
    }
  return stitchSegments(segments, 0.001);
}
function denoise(mask: Uint8Array, width: number, height: number, passes: number) {
  let current = mask;
  for (let pass = 0; pass < passes; pass++) {
    const next = current.slice();
    for (let y = 1; y < height - 1; y++)
      for (let x = 1; x < width - 1; x++) {
        let sum = 0;
        for (let j = -1; j <= 1; j++)
          for (let i = -1; i <= 1; i++) sum += current[(y + j) * width + x + i];
        next[y * width + x] = sum >= 5 ? 1 : 0;
      }
    current = next;
  }
  return current;
}
export function extractImageContours(
  pixels: Uint8ClampedArray,
  inputWidth: number,
  inputHeight: number,
  options: ImageOptions,
  progress?: (done: number, total: number) => void,
): { curves: FittedCurve[]; width: number; height: number; warning?: string } {
  const max = options.mode === 'simple' ? 160 : options.mode === 'balanced' ? 256 : 512,
    scale = Math.min(1, max / Math.max(inputWidth, inputHeight)),
    width = Math.max(2, Math.round(inputWidth * scale)),
    height = Math.max(2, Math.round(inputHeight * scale)),
    data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4,
        j =
          (Math.min(inputHeight - 1, Math.floor(y / scale)) * inputWidth +
            Math.min(inputWidth - 1, Math.floor(x / scale))) *
          4;
      data.set(pixels.subarray(j, j + 4), i);
    }
  const groups: { color: string; mask: Uint8Array }[] = [];
  if (options.colors) {
    const histogram = new Map<number, { sum: number[]; count: number }>();
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 32) continue;
      const key = (data[i] >> 5) * 64 + (data[i + 1] >> 5) * 8 + (data[i + 2] >> 5);
      const v = histogram.get(key) || { sum: [0, 0, 0], count: 0 };
      v.count++;
      for (let k = 0; k < 3; k++) v.sum[k] += data[i + k];
      histogram.set(key, v);
    }
    const colors = [...histogram.values()]
      .sort((a, b) => b.count - a.count)
      .slice(0, options.mode === 'maximum' ? 12 : 8)
      .map((v) => v.sum.map((x) => x / v.count));
    for (const color of colors) {
      if (color.every((c) => c > options.threshold)) continue;
      groups.push({ color: hex(color), mask: new Uint8Array(width * height) });
    }
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 32) continue;
      let best = -1,
        distance = Infinity;
      groups.forEach((g, index) => {
        const c = [
            parseInt(g.color.slice(1, 3), 16),
            parseInt(g.color.slice(3, 5), 16),
            parseInt(g.color.slice(5, 7), 16),
          ],
          d = c.reduce((s, v, k) => s + (v - data[i + k]) ** 2, 0);
        if (d < distance) {
          best = index;
          distance = d;
        }
      });
      const luminance = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
      if (best >= 0 && luminance < options.threshold) groups[best].mask[i / 4] = 1;
    }
  } else {
    const mask = new Uint8Array(width * height);
    for (let i = 0; i < mask.length; i++) {
      const a = data[i * 4 + 3] / 255,
        l =
          a * (0.2126 * data[i * 4] + 0.7152 * data[i * 4 + 1] + 0.0722 * data[i * 4 + 2]) +
          (1 - a) * 255;
      mask[i] = l < options.threshold ? 1 : 0;
    }
    groups.push({ color: '#ab8bfa', mask });
  }
  const curves: FittedCurve[] = [],
    limit = options.mode === 'simple' ? 140 : options.mode === 'balanced' ? 400 : 1000,
    worldPerPixel = 7 / Math.max(width, height);
  let warning: string | undefined;
  groups.forEach((g, index) => {
    const mask = denoise(g.mask, width, height, options.noise),
      contours = maskContours(mask, width, height)
        .filter((p) => p.length >= 8)
        .sort((a, b) => b.length - a.length),
      expressions: string[] = [],
      allPoints: Vec2[][] = [];
    let totalError = 0;
    for (const contour of contours) {
      if (curves.length + expressions.length >= limit) {
        warning = `Достигнут бюджет ${limit} кривых. Часть мелких деталей пропущена.`;
        break;
      }
      let twiceArea = 0;
      for (let i = 1; i < contour.length; i++)
        twiceArea += contour[i - 1][0] * contour[i][1] - contour[i][0] * contour[i - 1][1];
      if (Math.abs(twiceArea) < (options.mode === 'maximum' ? 3 : 8)) continue;
      const points = contour.map(
          ([x, y]) => [(x - width / 2) * worldPerPixel, (height / 2 - y) * worldPerPixel] as Vec2,
        ),
        epsilon = worldPerPixel * (2.5 - options.detail * 0.021),
        simple = simplify(points, epsilon);
      let reduced = simple;
      if (reduced.length > 128) {
        const step = Math.ceil(reduced.length / 128);
        reduced = reduced.filter((_p, i) => i % step === 0);
        if (reduced.at(-1) !== simple.at(-1)) reduced.push(simple.at(-1)!);
      }
      const natural = approximateStroke(points, { detail: options.detail, method: 'auto' });
      const expression =
        natural.length === 1 && natural[0].name.startsWith('Окружность')
          ? natural[0].expression
          : `${options.mode === 'simple' ? 'polygon' : 'spline'}(${reduced.map((p) => `(${p.map((v) => Number(v.toFixed(5))).join(',')})`).join(',')})`;
      const error =
        natural.length === 1 && natural[0].name.startsWith('Окружность')
          ? natural[0].error
          : epsilon;
      expressions.push(expression);
      allPoints.push(points);
      totalError += error;
      if (!options.fill) {
        curves.push({
          expression,
          name: 'Контур изображения',
          points,
          error,
          closed: true,
          color: g.color,
          fill: false,
        });
        expressions.pop();
        allPoints.pop();
      }
    }
    if (options.fill && expressions.length) {
      const expression =
        expressions.length === 1 ? expressions[0] : `compound(${expressions.join(',')})`;
      if (expression.length <= 24000)
        curves.push({
          expression,
          name: 'Цветовая область · контуры и отверстия',
          points: allPoints.flat(),
          error: totalError / expressions.length,
          closed: true,
          color: g.color,
          fill: true,
        });
      else {
        warning =
          'Сложная область разбита на контуры без заливки, чтобы сохранить отверстия корректно.';
        expressions.forEach((expression, i) =>
          curves.push({
            expression,
            name: 'Контур сложной области',
            points: allPoints[i],
            error: totalError / expressions.length,
            closed: true,
            color: g.color,
            fill: false,
          }),
        );
      }
    }
    progress?.(index + 1, groups.length);
  });
  return { curves, width, height, warning };
}
