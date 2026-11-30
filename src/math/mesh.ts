import {
  describe,
  normalize,
  safeCompile,
  splitTop,
  splitRestriction,
  type MathEnvironment,
} from './engine';
import { zeroCrossing } from './zero-crossing';
import type { MathObject, MeshData } from '../types';
const tetra = [
  [0, 5, 1, 6],
  [0, 1, 2, 6],
  [0, 2, 3, 6],
  [0, 3, 7, 6],
  [0, 7, 4, 6],
  [0, 4, 5, 6],
];
const offsets = [
  [0, 0, 0],
  [1, 0, 0],
  [1, 1, 0],
  [0, 1, 0],
  [0, 0, 1],
  [1, 0, 1],
  [1, 1, 1],
  [0, 1, 1],
];
type V = [number, number, number];
export function buildMesh(
  o: MathObject,
  scope: Record<string, number>,
  quality: string,
  environment?: MathEnvironment,
): MeshData {
  const positions: number[] = [];
  if (o.kind) return { id: o.id, positions, error: 'Рисунки и подписи отображаются в режиме 2D' };
  try {
    const compile = (text: string) => safeCompile(text, false, environment);
    const restricted = splitRestriction(o.expression),
      domain = [restricted.domain, o.domain]
        .filter(Boolean)
        .map((c) => `(${c})`)
        .join(' and '),
      condition = domain ? compile(domain) : null;
    const within = (p: V, variables: Record<string, number> = {}) => {
      if (!condition) return true;
      const value = condition.value({ ...scope, ...variables, x: p[0], y: p[1], z: p[2] });
      return Number.isFinite(value) && value !== 0;
    };
    const text = normalize(restricted.body),
      d = describe(text),
      bound = 5;
    const add = (a: V, b: V, c: V) => {
      if (
        [...a, ...b, ...c].every(Number.isFinite) &&
        [a, b, c].every((p) => p.every((x) => Math.abs(x) < 10000))
      )
        positions.push(...a, ...b, ...c);
    };
    if (d.kind === 'surface' || /^(surface|revolve)\(/.test(text)) {
      const revolve = /^revolve\(/.test(text),
        param = /^surface\(/.test(text),
        p = param || revolve ? splitTop(text.slice(8, -1)) : d.parts;
      const f = param ? p.slice(0, 3).map((s) => compile(s)) : [compile(p[0])];
      const n = quality === 'low' ? 28 : 64;
      const limits =
        param && p.length >= 7
          ? p.slice(3, 7).map((s) => compile(s).value(scope))
          : revolve
            ? [
                p[1] ? compile(p[1]).value(scope) : 0,
                p[2] ? compile(p[2]).value(scope) : 4,
                0,
                2 * Math.PI,
              ]
            : [-bound, bound, -bound, bound];
      if (!limits.every(Number.isFinite) || limits[1] <= limits[0] || limits[3] <= limits[2])
        throw new Error('Проверьте границы поверхности');
      const at = (i: number, j: number): V => {
        const u = limits[0] + ((limits[1] - limits[0]) * i) / n,
          v = limits[2] + ((limits[3] - limits[2]) * j) / n;
        if (revolve) {
          const radius = f[0].value({ ...scope, x: u, t: u });
          const p: V = [radius * Math.cos(v), radius * Math.sin(v), u];
          return within(p, { u, v }) ? p : [NaN, NaN, NaN];
        }
        const point: V = param
          ? [
              f[0].value({ ...scope, u, v }),
              f[1].value({ ...scope, u, v }),
              f[2].value({ ...scope, u, v }),
            ]
          : [u, v, f[0].value({ ...scope, x: u, y: v })];
        return within(point, { u, v }) ? point : [NaN, NaN, NaN];
      };
      for (let j = 0; j < n; j++)
        for (let i = 0; i < n; i++) {
          const a = at(i, j),
            b = at(i + 1, j),
            c = at(i + 1, j + 1),
            e = at(i, j + 1);
          if (
            [a, b, c, e, at(i + 0.5, j + 0.5)].every(
              (p) => p.every(Number.isFinite) && Math.abs(p[2]) <= bound * 2,
            )
          ) {
            add(a, b, c);
            add(a, c, e);
          }
        }
    } else if (d.kind === 'implicit') {
      const f = compile(`(${d.parts[0]})-(${d.parts[1]})`),
        n = quality === 'low' ? 19 : 32,
        step = (bound * 2) / n;
      const values = new Float64Array((n + 1) ** 3);
      const edgeCache = new Map<number, V>();
      const index = (i: number, j: number, k: number) => (k * (n + 1) + j) * (n + 1) + i;
      for (let k = 0; k <= n; k++)
        for (let j = 0; j <= n; j++)
          for (let i = 0; i <= n; i++)
            values[index(i, j, k)] = within([
              -bound + i * step,
              -bound + j * step,
              -bound + k * step,
            ])
              ? f.value({
                  ...scope,
                  x: -bound + i * step,
                  y: -bound + j * step,
                  z: -bound + k * step,
                })
              : NaN;
      for (let k = 0; k < n; k++)
        for (let j = 0; j < n; j++)
          for (let i = 0; i < n; i++) {
            const ps = offsets.map(
                ([a, b, c]) =>
                  [-bound + (i + a) * step, -bound + (j + b) * step, -bound + (k + c) * step] as V,
              ),
              vs = offsets.map(([a, b, c]) => values[index(i + a, j + b, k + c)]);
            if (
              vs.every((v) => v > 0) ||
              vs.every((v) => v < 0) ||
              vs.some((v) => !Number.isFinite(v))
            )
              continue;
            for (const ids of tetra) {
              const inside = ids.filter((v) => vs[v] >= 0),
                outside = ids.filter((v) => vs[v] < 0);
              if (!inside.length || !outside.length) continue;
              const lerp = (a: number, b: number): V => {
                const ia = index(i + offsets[a][0], j + offsets[a][1], k + offsets[a][2]),
                  ib = index(i + offsets[b][0], j + offsets[b][1], k + offsets[b][2]),
                  key = Math.min(ia, ib) * values.length + Math.max(ia, ib),
                  cached = edgeCache.get(key);
                if (cached) return cached;
                const t = zeroCrossing(vs[a], vs[b], (t) => {
                  const p = ps[a].map((v, k) => v + t * (ps[b][k] - v));
                  return f.value({ ...scope, x: p[0], y: p[1], z: p[2] });
                });
                const point: V =
                  t === null ? [NaN, NaN, NaN] : (ps[a].map((v, k) => v + t * (ps[b][k] - v)) as V);
                edgeCache.set(key, point);
                return point;
              };
              if (inside.length === 1)
                add(...(outside.map((b) => lerp(inside[0], b)) as [V, V, V]));
              else if (outside.length === 1) {
                const pts = inside.map((a) => lerp(outside[0], a));
                add(pts[0], pts[2], pts[1]);
              } else {
                const a = lerp(inside[0], outside[0]),
                  b = lerp(inside[0], outside[1]),
                  c = lerp(inside[1], outside[0]),
                  d = lerp(inside[1], outside[1]);
                add(a, b, c);
                add(b, d, c);
              }
            }
          }
    } else
      return {
        id: o.id,
        positions,
        error:
          'Поддерживаются z=f(x,y), F(x,y,z)=0, surface(x(u,v),y(u,v),z(u,v)) и геометрические шаблоны',
      };
    if (!positions.length)
      return { id: o.id, positions, error: 'В области −5…5 поверхность не найдена' };
    return { id: o.id, positions };
  } catch (e) {
    return {
      id: o.id,
      positions: [],
      error: e instanceof Error ? e.message : 'Ошибка поверхности',
    };
  }
}
