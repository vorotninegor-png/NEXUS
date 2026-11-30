import { describe, math, safeCompile } from './engine';
import type { Vec2 } from '../types';
export interface GeometryFeature {
  key: string;
  label: string;
  value: string;
  points?: Vec2[];
  lines?: { origin: Vec2; direction: Vec2 }[];
}
export interface Conic {
  name: string;
  features: GeometryFeature[];
  ellipse?: { center: Vec2; u: Vec2; v: Vec2 };
}
const fmt = (n: number) => Number(n.toPrecision(6)).toString();
const pair = (p: Vec2) => `(${p.map(fmt).join('; ')})`;
const plus = (p: Vec2, d: Vec2, s: number): Vec2 => [p[0] + d[0] * s, p[1] + d[1] * s];
const along = (p: Vec2, d: Vec2, s: number): Vec2[] => [plus(p, d, s), plus(p, d, -s)];
export function conic(expression: string, scope: Record<string, number> = {}): Conic | null {
  try {
    const desc = describe(expression);
    if (!['explicit', 'implicit'].includes(desc.kind)) return null;
    const body =
        desc.kind === 'explicit' ? `(${desc.parts[0]})-y` : `(${desc.parts[0]})-(${desc.parts[1]})`,
      f = safeCompile(body);
    const value = (node: string, x = 0, y = 0) => safeCompile(node).value({ ...scope, x, y });
    // A quadratic is accepted only if all third derivatives simplify to zero.
    for (const variables of [
      ['x', 'x', 'x'],
      ['x', 'x', 'y'],
      ['x', 'y', 'y'],
      ['y', 'y', 'y'],
    ]) {
      let n = f.node;
      for (const variable of variables) n = math.derivative(n, variable);
      if (math.simplify(n).toString() !== '0') return null;
    }
    const A = value(math.derivative(math.derivative(f.node, 'x'), 'x').toString()) / 2,
      B = value(math.derivative(math.derivative(f.node, 'x'), 'y').toString()),
      C = value(math.derivative(math.derivative(f.node, 'y'), 'y').toString()) / 2,
      D = value(math.derivative(f.node, 'x').toString()),
      E = value(math.derivative(f.node, 'y').toString()),
      F = f.value({ ...scope, x: 0, y: 0 });
    if (![A, B, C, D, E, F].every(Number.isFinite)) return null;
    const eps = 1e-9 * Math.max(1, Math.abs(A), Math.abs(B), Math.abs(C)),
      det = A * C - (B * B) / 4;
    const features: GeometryFeature[] = [];
    const add = (
      key: string,
      label: string,
      text: string,
      points?: Vec2[],
      lines?: GeometryFeature['lines'],
    ) => features.push({ key, label, value: text, points, lines });
    if (Math.abs(A) + Math.abs(B) + Math.abs(C) < eps) {
      if (Math.hypot(D, E) < eps) return null;
      const l = Math.hypot(D, E),
        foot: Vec2 = [(-F * D) / l ** 2, (-F * E) / l ** 2];
      add('normal', 'Нормаль', pair([D, E]));
      add('distance', 'Расстояние до (0; 0)', fmt(Math.abs(F) / l), [[0, 0], foot]);
      return { name: 'Прямая', features };
    }
    const angle = 0.5 * Math.atan2(B, A - C),
      u: Vec2 = [Math.cos(angle), Math.sin(angle)],
      v: Vec2 = [-Math.sin(angle), Math.cos(angle)],
      disc = Math.hypot(A - C, B),
      l1 = (A + C + disc) / 2,
      l2 = (A + C - disc) / 2;
    if (Math.abs(det) > eps * eps) {
      const center: Vec2 = [(-C * D + (B * E) / 2) / (2 * det), ((B * D) / 2 - A * E) / (2 * det)],
        fc = f.value({ ...scope, x: center[0], y: center[1] }),
        r1 = -fc / l1,
        r2 = -fc / l2;
      add('center', 'Центр', pair(center), [center]);
      if (r1 > eps && r2 > eps) {
        const radius1 = Math.sqrt(r1),
          radius2 = Math.sqrt(r2),
          a = Math.max(radius1, radius2),
          b = Math.min(radius1, radius2),
          major = r1 >= r2 ? u : v,
          minor = r1 >= r2 ? v : u,
          c = Math.sqrt(Math.max(0, a * a - b * b)),
          ecc = c / a;
        const vertices = [...along(center, major, a), ...along(center, minor, b)];
        add('axes', 'Полуоси', `${fmt(a)}; ${fmt(b)}`);
        add('vertices', 'Вершины', vertices.map(pair).join(' · '), vertices);
        if (ecc < 1e-6) {
          add('radius', 'Радиус', fmt(a));
          return {
            name: 'Окружность',
            features,
            ellipse: { center, u: [major[0] * a, major[1] * a], v: [minor[0] * b, minor[1] * b] },
          };
        }
        add(
          'foci',
          'Фокусы',
          along(center, major, c).map(pair).join(' · '),
          along(center, major, c),
        );
        add('ecc', 'Эксцентриситет', fmt(ecc));
        add(
          'directrices',
          'Директрисы',
          `Расстояние a/e = ${fmt(a / ecc)}`,
          undefined,
          along(center, major, a / ecc).map((p) => ({ origin: p, direction: minor })),
        );
        return {
          name: 'Эллипс',
          features,
          ellipse: { center, u: [major[0] * a, major[1] * a], v: [minor[0] * b, minor[1] * b] },
        };
      }
      if (r1 * r2 < 0) {
        const transverse = r1 > 0 ? u : v,
          conjugate = r1 > 0 ? v : u,
          a = Math.sqrt(r1 > 0 ? r1 : r2),
          b = Math.sqrt(-(r1 < 0 ? r1 : r2)),
          c = Math.hypot(a, b),
          ecc = c / a;
        add('axes', 'Полуоси', `${fmt(a)}; ${fmt(b)}`);
        add(
          'vertices',
          'Вершины',
          along(center, transverse, a).map(pair).join(' · '),
          along(center, transverse, a),
        );
        add(
          'foci',
          'Фокусы',
          along(center, transverse, c).map(pair).join(' · '),
          along(center, transverse, c),
        );
        add('ecc', 'Эксцентриситет', fmt(ecc));
        add('asymptotes', 'Асимптоты', `Наклон в главных осях ±${fmt(b / a)}`, undefined, [
          { origin: center, direction: plus(transverse, conjugate, b / a) },
          { origin: center, direction: plus(transverse, conjugate, -b / a) },
        ]);
        add(
          'directrices',
          'Директрисы',
          `Расстояние a/e = ${fmt(a / ecc)}`,
          undefined,
          along(center, transverse, a / ecc).map((p) => ({ origin: p, direction: conjugate })),
        );
        return { name: 'Гипербола', features };
      }
      return { name: 'Вырожденная или мнимая квадрика', features };
    }
    const quadratic = Math.abs(l1) > Math.abs(l2) ? u : v,
      axis = Math.abs(l1) > Math.abs(l2) ? v : u,
      lambda = Math.abs(l1) > Math.abs(l2) ? l1 : l2,
      lu = D * quadratic[0] + E * quadratic[1],
      lv = D * axis[0] + E * axis[1];
    if (Math.abs(lv) < eps) return null;
    const uc = -lu / (2 * lambda),
      vc = -(F - (lu * lu) / (4 * lambda)) / lv,
      vertex: Vec2 = [uc * quadratic[0] + vc * axis[0], uc * quadratic[1] + vc * axis[1]],
      p = -lv / (4 * lambda),
      focus = plus(vertex, axis, p);
    add('vertex', 'Вершина', pair(vertex), [vertex]);
    add('focus', 'Фокус', pair(focus), [focus]);
    add('parameter', 'Фокусное расстояние', fmt(Math.abs(p)));
    add('ecc', 'Эксцентриситет', '1');
    add('axis', 'Ось симметрии', 'Через вершину и фокус', undefined, [
      { origin: vertex, direction: axis },
    ]);
    add('directrix', 'Директриса', `На расстоянии ${fmt(Math.abs(p))} от вершины`, undefined, [
      { origin: plus(vertex, axis, -p), direction: quadratic },
    ]);
    return { name: 'Парабола', features };
  } catch {
    return null;
  }
}
export type V3 = [number, number, number];
export const sub3 = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot3 = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross3 = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const norm3 = (a: V3) => Math.hypot(...a);
export function angle3(a: V3, b: V3) {
  if (norm3(a) * norm3(b) < 1e-12) throw new Error('Угол с нулевым вектором не определён');
  return (Math.acos(Math.max(-1, Math.min(1, dot3(a, b) / norm3(a) / norm3(b)))) * 180) / Math.PI;
}
export function distancePointLine(p: V3, a: V3, d: V3) {
  if (norm3(d) < 1e-12) throw new Error('Направление прямой должно быть ненулевым');
  return norm3(cross3(sub3(p, a), d)) / norm3(d);
}
export function distancePointPlane(p: V3, n: V3, d: number) {
  if (norm3(n) < 1e-12) throw new Error('Нормаль плоскости должна быть ненулевой');
  return Math.abs(dot3(p, n) + d) / norm3(n);
}
export function linePlane(a: V3, v: V3, n: V3, d: number) {
  const denominator = dot3(v, n);
  if (norm3(v) < 1e-12 || norm3(n) < 1e-12) throw new Error('Нулевое направление или нормаль');
  if (Math.abs(denominator) < 1e-10)
    throw new Error(
      Math.abs(dot3(n, a) + d) < 1e-10
        ? 'Прямая лежит в плоскости'
        : 'Прямая параллельна плоскости',
    );
  const t = -(dot3(n, a) + d) / denominator;
  return a.map((x, i) => x + t * v[i]) as V3;
}
export function planePlane(n1: V3, d1: number, n2: V3, d2: number) {
  const v = cross3(n1, n2),
    len = dot3(v, v);
  if (len < 1e-12) throw new Error('Плоскости параллельны или совпадают');
  const q: V3 = [d2 * n1[0] - d1 * n2[0], d2 * n1[1] - d1 * n2[1], d2 * n1[2] - d1 * n2[2]],
    p = cross3(q, v).map((x) => x / len) as V3;
  return { point: p, direction: v };
}
