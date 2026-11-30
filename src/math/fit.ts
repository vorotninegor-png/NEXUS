import type { Vec2 } from '../types';
import { resample } from './motion';
export interface FittedCurve {
  expression: string;
  name: string;
  points: Vec2[];
  error: number;
  closed: boolean;
  color?: string;
  fill?: boolean;
}
export interface FitOptions {
  detail: number;
  method: 'auto' | 'bezier' | 'spline' | 'fourier';
}
const number = (v: number) => Number(v.toFixed(5)).toString(),
  tuple = (p: Vec2) => `(${p.map(number).join(',')})`;
const distance = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const direction = (a: Vec2, b: Vec2): Vec2 => {
  const d = distance(a, b) || 1;
  return [(b[0] - a[0]) / d, (b[1] - a[1]) / d];
};
export function simplify(points: Vec2[], epsilon: number): Vec2[] {
  if (points.length < 3) return points;
  const keep = new Set([0, points.length - 1]),
    stack: [[number, number]] | [number, number][] = [[0, points.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!,
      p = points[a],
      q = points[b],
      dx = q[0] - p[0],
      dy = q[1] - p[1],
      l = dx * dx + dy * dy;
    let max = epsilon,
      index = -1;
    for (let i = a + 1; i < b; i++) {
      const t = l
          ? Math.max(0, Math.min(1, ((points[i][0] - p[0]) * dx + (points[i][1] - p[1]) * dy) / l))
          : 0,
        d = distance(points[i], [p[0] + t * dx, p[1] + t * dy]);
      if (d > max) {
        max = d;
        index = i;
      }
    }
    if (index >= 0) {
      keep.add(index);
      stack.push([a, index], [index, b]);
    }
  }
  return [...keep].sort((a, b) => a - b).map((i) => points[i]);
}
export function smoothStroke(points: Vec2[]) {
  const distinct = points.filter((p, i) => !i || distance(p, points[i - 1]) > 1e-7);
  if (distinct.length < 5) return distinct;
  return distinct.map((p, i) =>
    i === 0 || i === distinct.length - 1
      ? p
      : ([
          (distinct[i - 1][0] + 2 * p[0] + distinct[i + 1][0]) / 4,
          (distinct[i - 1][1] + 2 * p[1] + distinct[i + 1][1]) / 4,
        ] as Vec2),
  );
}
function solve3(matrix: number[][]) {
  const a = matrix.map((r) => [...r]);
  for (let i = 0; i < 3; i++) {
    let pivot = i;
    for (let j = i + 1; j < 3; j++) if (Math.abs(a[j][i]) > Math.abs(a[pivot][i])) pivot = j;
    if (Math.abs(a[pivot][i]) < 1e-12) return null;
    [a[i], a[pivot]] = [a[pivot], a[i]];
    const p = a[i][i];
    for (let k = i; k < 4; k++) a[i][k] /= p;
    for (let j = 0; j < 3; j++)
      if (j !== i) {
        const f = a[j][i];
        for (let k = i; k < 4; k++) a[j][k] -= f * a[i][k];
      }
  }
  return a.map((r) => r[3]);
}
export function fitCircle(points: Vec2[]) {
  let xx = 0,
    xy = 0,
    x = 0,
    yy = 0,
    y = 0,
    xq = 0,
    yq = 0,
    q = 0;
  for (const p of points) {
    const z = p[0] ** 2 + p[1] ** 2;
    xx += p[0] ** 2;
    xy += p[0] * p[1];
    x += p[0];
    yy += p[1] ** 2;
    y += p[1];
    xq += p[0] * z;
    yq += p[1] * z;
    q += z;
  }
  const a = solve3([
    [xx, xy, x, -xq],
    [xy, yy, y, -yq],
    [x, y, points.length, -q],
  ]);
  if (!a) return null;
  const center: Vec2 = [-a[0] / 2, -a[1] / 2],
    r = Math.sqrt(center[0] ** 2 + center[1] ** 2 - a[2]);
  if (!Number.isFinite(r) || r < 1e-7) return null;
  const error = Math.sqrt(
    points.reduce((n, p) => n + (distance(p, center) - r) ** 2, 0) / points.length,
  );
  return { center, r, error };
}
function cubic(control: Vec2[], t: number): Vec2 {
  const u = 1 - t;
  return [0, 1].map(
    (k) =>
      u ** 3 * control[0][k] +
      3 * u * u * t * control[1][k] +
      3 * u * t * t * control[2][k] +
      t ** 3 * control[3][k],
  ) as Vec2;
}
function fitCubic(points: Vec2[]) {
  const p0 = points[0],
    p3 = points.at(-1)!,
    t0 = direction(p0, points[1]),
    t1 = direction(p3, points.at(-2)!);
  let length = 0;
  const lengths = [0];
  for (let i = 1; i < points.length; i++) {
    length += distance(points[i - 1], points[i]);
    lengths.push(length);
  }
  const ts = lengths.map((l) => l / (length || 1));
  let aa = 0,
    ab = 0,
    bb = 0,
    ax = 0,
    bx = 0;
  points.forEach((p, i) => {
    const t = ts[i],
      u = 1 - t,
      a = 3 * u * u * t,
      b = 3 * u * t * t,
      x0 = u ** 3 * p0[0] + t ** 3 * p3[0] + a * p0[0] + b * p3[0],
      y0 = u ** 3 * p0[1] + t ** 3 * p3[1] + a * p0[1] + b * p3[1],
      A: Vec2 = [a * t0[0], a * t0[1]],
      B: Vec2 = [b * t1[0], b * t1[1]],
      v: Vec2 = [p[0] - x0, p[1] - y0];
    aa += A[0] ** 2 + A[1] ** 2;
    ab += A[0] * B[0] + A[1] * B[1];
    bb += B[0] ** 2 + B[1] ** 2;
    ax += A[0] * v[0] + A[1] * v[1];
    bx += B[0] * v[0] + B[1] * v[1];
  });
  const det = aa * bb - ab * ab;
  let alpha = det ? (ax * bb - bx * ab) / det : length / 3,
    beta = det ? (aa * bx - ab * ax) / det : length / 3;
  if (alpha < length * 0.001 || beta < length * 0.001 || alpha > length * 2 || beta > length * 2)
    alpha = beta = length / 3;
  const control: Vec2[] = [
    p0,
    [p0[0] + alpha * t0[0], p0[1] + alpha * t0[1]],
    [p3[0] + beta * t1[0], p3[1] + beta * t1[1]],
    p3,
  ];
  let max = 0,
    split = Math.floor(points.length / 2),
    sum = 0;
  points.forEach((p, i) => {
    const e = distance(p, cubic(control, ts[i]));
    sum += e * e;
    if (e > max) {
      max = e;
      split = i;
    }
  });
  return { control, max, split, error: Math.sqrt(sum / points.length) };
}
export function fitBezier(points: Vec2[], epsilon: number, limit = 128): FittedCurve[] {
  const out: FittedCurve[] = [],
    stack: { points: Vec2[]; depth: number }[] = [{ points, depth: 0 }];
  while (stack.length && out.length < limit) {
    const { points: p, depth } = stack.pop()!;
    if (p.length < 2) continue;
    const fit = fitCubic(p);
    if (
      fit.max <= epsilon ||
      p.length <= 4 ||
      depth >= 10 ||
      out.length + stack.length >= limit - 1
    ) {
      out.push({
        expression: `bezier(${fit.control.map(tuple).join(',')})`,
        name: 'Кривая Безье',
        points: fit.control,
        error: fit.error,
        closed: false,
      });
    } else {
      const split = Math.max(1, Math.min(p.length - 2, fit.split));
      stack.push(
        { points: p.slice(split), depth: depth + 1 },
        { points: p.slice(0, split + 1), depth: depth + 1 },
      );
    }
  }
  return out;
}
export function fitFourier(points: Vec2[], detail: number): FittedCurve {
  const samples = resample(points, 257).slice(0, -1),
    n = samples.length,
    order = Math.max(2, Math.min(24, Math.round(detail / 4))),
    cx = samples.reduce((s, p) => s + p[0], 0) / n,
    cy = samples.reduce((s, p) => s + p[1], 0) / n;
  const coefficients: number[][] = [];
  for (let k = 1; k <= order; k++) {
    const terms = [0, 0, 0, 0];
    samples.forEach((p, i) => {
      const t = (i * 2 * Math.PI) / n;
      terms[0] += (p[0] * Math.cos(k * t) * 2) / n;
      terms[1] += (p[0] * Math.sin(k * t) * 2) / n;
      terms[2] += (p[1] * Math.cos(k * t) * 2) / n;
      terms[3] += (p[1] * Math.sin(k * t) * 2) / n;
    });
    coefficients.push(terms);
  }
  const expression = (axis: number, center: number) =>
    number(center) +
    coefficients
      .map(
        (c, i) => `+(${number(c[axis])})*cos(${i + 1}*t)+(${number(c[axis + 1])})*sin(${i + 1}*t)`,
      )
      .join('');
  let error = 0;
  samples.forEach((p, i) => {
    const t = (i * 2 * Math.PI) / n,
      x =
        cx +
        coefficients.reduce(
          (s, c, k) => s + c[0] * Math.cos((k + 1) * t) + c[1] * Math.sin((k + 1) * t),
          0,
        ),
      y =
        cy +
        coefficients.reduce(
          (s, c, k) => s + c[2] * Math.cos((k + 1) * t) + c[3] * Math.sin((k + 1) * t),
          0,
        );
    error += (p[0] - x) ** 2 + (p[1] - y) ** 2;
  });
  return {
    expression: `param(${expression(0, cx)},${expression(2, cy)},0,2*pi)`,
    name: `Параметрический контур · ${order} гармоник`,
    points,
    error: Math.sqrt(error / n),
    closed: true,
  };
}
export function approximateStroke(raw: Vec2[], options: FitOptions): FittedCurve[] {
  const points = smoothStroke(raw);
  if (points.length < 2) return [];
  const xs = points.map((p) => p[0]),
    ys = points.map((p) => p[1]),
    size = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), 0.01),
    closed = distance(points[0], points.at(-1)!) < size * 0.18,
    epsilon = size * (0.035 - (Math.max(1, Math.min(100, options.detail)) - 1) * 0.00032);
  if (options.method === 'auto') {
    const a = points[0],
      b = points.at(-1)!,
      l = distance(a, b);
    if (l > size * 0.6) {
      const error = Math.sqrt(
        points.reduce(
          (sum, p) =>
            sum + ((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) ** 2 / l ** 2,
          0,
        ) / points.length,
      );
      if (error < size * 0.02)
        return [
          {
            expression: `segment(${tuple(a)},${tuple(b)})`,
            name: 'Отрезок',
            points: [a, b],
            error,
            closed: false,
          },
        ];
    }
    if (closed) {
      const circle = fitCircle(points);
      if (circle && circle.error / circle.r < 0.035)
        return [
          {
            expression: `(x-(${number(circle.center[0])}))^2+(y-(${number(circle.center[1])}))^2=${number(circle.r ** 2)}`,
            name: 'Окружность · наименьшие квадраты',
            points,
            error: circle.error,
            closed: true,
          },
        ];
      const center: Vec2 = [
          points.reduce((s, p) => s + p[0], 0) / points.length,
          points.reduce((s, p) => s + p[1], 0) / points.length,
        ],
        xx = points.reduce((s, p) => s + (p[0] - center[0]) ** 2, 0) / points.length,
        yy = points.reduce((s, p) => s + (p[1] - center[1]) ** 2, 0) / points.length,
        xy =
          points.reduce((s, p) => s + (p[0] - center[0]) * (p[1] - center[1]), 0) / points.length,
        angle = 0.5 * Math.atan2(2 * xy, xx - yy),
        c = Math.cos(angle),
        s = Math.sin(angle),
        a = Math.sqrt(Math.max(1e-8, xx + yy + Math.hypot(xx - yy, 2 * xy))),
        b = Math.sqrt(Math.max(1e-8, xx + yy - Math.hypot(xx - yy, 2 * xy))),
        error =
          Math.sqrt(
            points.reduce((sum, p) => {
              const x = (p[0] - center[0]) * c + (p[1] - center[1]) * s,
                y = -(p[0] - center[0]) * s + (p[1] - center[1]) * c;
              return sum + (Math.hypot(x / a, y / b) - 1) ** 2;
            }, 0) / points.length,
          ) * Math.min(a, b);
      if (error < size * 0.025 && a / b < 15)
        return [
          {
            expression: `(((x-(${number(center[0])}))*(${number(c)})+(y-(${number(center[1])}))*(${number(s)}))/${number(a)})^2+((-(x-(${number(center[0])}))*(${number(s)})+(y-(${number(center[1])}))*(${number(c)}))/${number(b)})^2=1`,
            name: 'Эллипс · приближение',
            points,
            error,
            closed: true,
          },
        ];
    }
  }
  if (closed && (options.method === 'fourier' || options.method === 'auto'))
    return [fitFourier([...points.slice(0, -1), points[0]], options.detail)];
  if (options.method === 'spline') {
    let simplified = simplify(points, epsilon);
    if (simplified.length > 96) simplified = resample(simplified, 96);
    return [
      {
        expression: `spline(${simplified.map(tuple).join(',')})`,
        name: 'Интерполирующий сплайн',
        points: simplified,
        error: epsilon,
        closed,
      },
    ];
  }
  return fitBezier(points, epsilon);
}
