import { ShapeUtils, Vector2 } from 'three';

import { buildMesh } from './mesh';
import { definition } from './environment';
import {
  describe,
  safeCompile,
  isSpatial,
  splitRestriction,
  plotObject,
  type MathEnvironment,
} from './engine';
import { cross3, norm3, type V3 } from './geometry';
import type { MathObject, MeshData, PlotData, SpatialTransform, Vec2, Viewport } from '../types';
export const DEFAULT_SPATIAL: SpatialTransform = {
  operation: 'place',
  plane: 'xy',
  origin: [0, 0, 0],
  normal: [0, 0, 1],
  depth: 3,
  axis: 'x',
  angle: 360,
  solid: false,
  rule: 's*cos(y)',
};
function basis(options: SpatialTransform): [V3, V3] {
  if (options.plane === 'xy')
    return [
      [1, 0, 0],
      [0, 1, 0],
    ];
  if (options.plane === 'xz')
    return [
      [1, 0, 0],
      [0, 0, 1],
    ];
  if (options.plane === 'yz')
    return [
      [0, 1, 0],
      [0, 0, 1],
    ];
  const length = norm3(options.normal);
  if (length < 1e-9) throw new Error('Нормаль плоскости не может быть нулевой');
  const n = options.normal.map((v) => v / length) as V3,
    u = cross3(Math.abs(n[2]) < 0.9 ? [0, 0, 1] : [0, 1, 0], n),
    l = norm3(u);
  return [u.map((v) => v / l) as V3, cross3(n, u.map((v) => v / l) as V3)];
}
export function placePoint(p: Vec2, options: SpatialTransform): V3 {
  const [u, v] = basis(options);
  return options.origin.map((x, i) => x + p[0] * u[i] + p[1] * v[i]) as V3;
}
export function rotateAround(
  p: V3,
  axis: 'x' | 'y' | 'z',
  angle: number,
  origin: V3 = [0, 0, 0],
): V3 {
  const q = p.map((v, i) => v - origin[i]) as V3,
    c = Math.cos(angle),
    s = Math.sin(angle);
  const r: V3 =
    axis === 'x'
      ? [q[0], q[1] * c - q[2] * s, q[1] * s + q[2] * c]
      : axis === 'y'
        ? [q[0] * c + q[2] * s, q[1], -q[0] * s + q[2] * c]
        : [q[0] * c - q[1] * s, q[0] * s + q[1] * c, q[2]];
  return r.map((v, i) => v + origin[i]) as V3;
}
function simplePolygon(points: Vec2[]) {
  const n = points.length;
  for (let i = 0; i < n - 1; i++)
    for (let j = i + 2; j < n - 1; j++) {
      if (i === 0 && j === n - 2) continue;
      const a = points[i],
        b = points[i + 1],
        c = points[j],
        d = points[j + 1];
      const cross = (a: Vec2, b: Vec2, c: Vec2) =>
        (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      if (cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0) return false;
    }
  return true;
}
export function buildUnifiedMesh(
  object: MathObject,
  objects: MathObject[],
  scope: Record<string, number>,
  quality: string,
  env: MathEnvironment,
  view: Viewport = { x: 0, y: 0, scale: 66, ratio: 1 },
  sample?: (
    o: MathObject,
    v: Viewport,
    w: number,
    h: number,
    e: MathEnvironment,
    q: string,
  ) => PlotData,
): MeshData {
  try {
    if (isSpatial(object.expression) && !object.spatial) {
      const d = describe(object.expression);
      if (d.kind === 'param' && d.parts.length >= 5) {
        const f = d.parts.slice(0, 3).map((s) => safeCompile(s, false, env)),
          a = safeCompile(d.parts[3], false, env).value(),
          b = safeCompile(d.parts[4], false, env).value();
        if (!Number.isFinite(a) || !Number.isFinite(b) || b <= a)
          throw new Error('Проверьте границы пространственного параметра');
        const lines: number[][] = [];
        let line: number[] = [];
        for (let i = 0; i <= 800; i++) {
          const t = a + ((b - a) * i) / 800,
            p = f.map((fn) => fn.value({ t }));
          if (
            !p.every(Number.isFinite) ||
            (line.length && Math.hypot(...p.map((v, k) => v - line[line.length - 3 + k])) > 10)
          ) {
            if (line.length >= 6) lines.push(line);
            line = [];
            continue;
          }
          line.push(...p);
        }
        if (line.length >= 6) lines.push(line);
        return { id: object.id, positions: [], lines };
      }
      return buildMesh(object, scope, quality, env);
    }
    const options = { ...DEFAULT_SPATIAL, ...object.spatial },
      source = object.spatial?.sourceId
        ? objects.find((o) => o.id === object.spatial!.sourceId)
        : undefined;
    const expression = source?.expression || object.spatial?.sourceExpression || object.expression,
      o = {
        ...(source || object),
        id: object.id,
        spatial: undefined,
        expression,
        visible: true,
        dimension: '2d' as const,
      };
    const plot = sample
      ? sample(o, view, 900, 650, env, quality)
      : plotObject(o, view, 900, 650, env.variables, quality, true, env);
    if (plot.error) throw new Error(plot.error);
    if (plot.raster || plot.structure === 'field')
      throw new Error(
        'В 3D преобразуются кривые, точки и замкнутые контуры. Для фрактала оставьте 2D.',
      );
    if (plot.structure === 'definition')
      return { id: object.id, positions: [], notice: plot.notice };
    const positions: number[] = [],
      lines: number[][] = [],
      points: number[] = [];
    const add = (a: V3, b: V3, c: V3) => {
      if (positions.length > 1800000)
        throw new Error('Достигнут бюджет треугольников. Уменьшите качество или число контуров.');
      if ([...a, ...b, ...c].every(Number.isFinite)) positions.push(...a, ...b, ...c);
    };
    if (options.operation === 'place') {
      for (const segment of plot.segments)
        lines.push(segment.flatMap((p) => placePoint(p, options)));
      plot.points?.forEach((p) => points.push(...placePoint(p, options)));
      return { id: object.id, positions, lines, points };
    }
    if (options.operation === 'surface') {
      const restriction = splitRestriction(expression),
        d = describe(restriction.body),
        def = definition({ ...o, expression: restriction.body });
      if (d.kind !== 'explicit' && def?.args?.length !== 1)
        throw new Error('Правило поверхности поддерживает исходную функцию y=f(x)');
      const domain = [restriction.domain, o.domain]
          .filter(Boolean)
          .map((c) => `(${c})`)
          .join(' and '),
        condition = domain ? safeCompile(domain, false, env) : null;
      const f = safeCompile(d.kind === 'explicit' ? d.parts[0] : `${def!.name}(x)`, false, env),
        rule = safeCompile(options.rule || 's*cos(y)', false, env),
        n = quality === 'low' ? 28 : 56,
        min = view.x - 4,
        max = view.x + 4;
      const at = (i: number, j: number): V3 => {
        const x = min + ((max - min) * i) / n,
          y = (j / n - 0.5) * options.depth,
          s = f.value({ x });
        if (condition) {
          const valid = condition.value({ x, y: s });
          if (!Number.isFinite(valid) || valid === 0) return [NaN, NaN, NaN];
        }
        return [x, y, rule.value({ x, y, s })];
      };
      for (let j = 0; j < n; j++)
        for (let i = 0; i < n; i++) {
          const a = at(i, j),
            b = at(i + 1, j),
            c = at(i + 1, j + 1),
            d = at(i, j + 1);
          add(a, b, c);
          add(a, c, d);
        }
      return { id: object.id, positions };
    }
    if (options.solid && plot.segments.length > 1)
      throw new Error(
        'Объёмное заполнение поддерживает один простой контур. Для отверстий и нескольких ветвей используйте поверхность.',
      );
    if (options.solid && options.operation === 'revolve') {
      const [u, v] = basis(options),
        n = cross3(u, v),
        axis: V3 = options.axis === 'x' ? [1, 0, 0] : options.axis === 'y' ? [0, 1, 0] : [0, 0, 1];
      if (Math.abs(n.reduce((s, a, i) => s + a * axis[i], 0)) > 1e-7)
        throw new Error(
          'Для тела вращения ось должна лежать в плоскости исходной кривой. Отключите объём для произвольной поверхности.',
        );
      const perpendicular = cross3(axis, n),
        r = plot.segments
          .flat()
          .map((p) =>
            placePoint(p, options).reduce(
              (s, a, i) => s + (a - options.origin[i]) * perpendicular[i],
              0,
            ),
          );
      if (Math.min(...r) < -1e-6 && Math.max(...r) > 1e-6)
        throw new Error(
          'Контур пересекает ось вращения. Для корректного тела оставьте одну сторону оси ограничением области.',
        );
    }
    for (const raw of plot.segments) {
      if (raw.length < 2) continue;
      const stride = Math.max(1, Math.ceil(raw.length / 500)),
        curve = raw.filter((_p, i) => i % stride === 0);
      if (curve.at(-1) !== raw.at(-1)) curve.push(raw.at(-1)!);
      const closed =
        Math.hypot(curve[0][0] - curve.at(-1)![0], curve[0][1] - curve.at(-1)![1]) < 0.04;
      if (options.solid && closed && !simplePolygon(curve))
        throw new Error(
          'Контур самопересекается. Отключите объёмное заполнение или исправьте кривую.',
        );
      const embedded = curve.map((p) => placePoint(p, options));
      if (options.operation === 'extrude') {
        const normal =
            options.plane === 'xy'
              ? [0, 0, 1]
              : options.plane === 'xz'
                ? [0, -1, 0]
                : options.plane === 'yz'
                  ? [1, 0, 0]
                  : options.normal,
          l = Math.hypot(...normal);
        const shift = (p: V3) => p.map((v, i) => v + (normal[i] / l) * options.depth) as V3;
        for (let i = 1; i < embedded.length; i++) {
          const a = embedded[i - 1],
            b = embedded[i],
            c = shift(b),
            d = shift(a);
          add(a, b, c);
          add(a, c, d);
        }
        if (options.solid) {
          if (!closed) throw new Error('Для объёмного выдавливания нужен замкнутый контур');
          const contour = curve.slice(0, -1),
            triangles = ShapeUtils.triangulateShape(
              contour.map((p) => new Vector2(...p)),
              [],
            );
          for (const [a, b, c] of triangles) {
            add(embedded[c], embedded[b], embedded[a]);
            add(shift(embedded[a]), shift(embedded[b]), shift(embedded[c]));
          }
        }
      } else if (options.operation === 'revolve') {
        const steps = quality === 'low' ? 36 : 72,
          total = (Math.max(0, Math.min(360, options.angle)) * Math.PI) / 180;
        if (total === 0) {
          lines.push(embedded.flat());
          continue;
        }
        for (let j = 0; j < steps; j++) {
          const a = (j / steps) * total,
            b = ((j + 1) / steps) * total;
          for (let i = 1; i < embedded.length; i++) {
            const p = rotateAround(embedded[i - 1], options.axis, a, options.origin),
              q = rotateAround(embedded[i], options.axis, a, options.origin),
              r = rotateAround(embedded[i], options.axis, b, options.origin),
              s = rotateAround(embedded[i - 1], options.axis, b, options.origin);
            add(p, q, r);
            add(p, r, s);
          }
        }
        if (options.solid && !closed) {
          const axisIndex = options.axis === 'x' ? 0 : options.axis === 'y' ? 1 : 2;
          for (const end of [embedded[0], embedded.at(-1)!]) {
            const center = [...options.origin] as V3;
            center[axisIndex] = end[axisIndex];
            for (let j = 0; j < steps; j++)
              add(
                center,
                rotateAround(end, options.axis, (j / steps) * total, options.origin),
                rotateAround(end, options.axis, ((j + 1) / steps) * total, options.origin),
              );
          }
        }
        if (options.solid && total < Math.PI * 2 - 0.001) {
          const [u, v] = basis(options),
            axisIndex = options.axis === 'x' ? 0 : options.axis === 'y' ? 1 : 2;
          const project = (point: V3): Vec2 => {
            const q = [...options.origin] as V3;
            q[axisIndex] = point[axisIndex];
            return [
              u.reduce((s, a, i) => s + (q[i] - options.origin[i]) * a, 0),
              v.reduce((s, a, i) => s + (q[i] - options.origin[i]) * a, 0),
            ];
          };
          const face = closed
              ? curve.slice(0, -1)
              : [...curve, project(embedded.at(-1)!), project(embedded[0])],
            vertices = face.map((p) => placePoint(p, options)),
            triangles = ShapeUtils.triangulateShape(
              face.map((p) => new Vector2(...p)),
              [],
            );
          for (const [a, b, c] of triangles) {
            add(vertices[c], vertices[b], vertices[a]);
            add(
              rotateAround(vertices[a], options.axis, total, options.origin),
              rotateAround(vertices[b], options.axis, total, options.origin),
              rotateAround(vertices[c], options.axis, total, options.origin),
            );
          }
        }
      }
    }
    if (positions.length > 1800000)
      throw new Error('Слишком много треугольников. Снизьте детализацию.');
    return { id: object.id, positions, lines, points };
  } catch (error) {
    return {
      id: object.id,
      positions: [],
      error:
        error instanceof Error ? error.message : 'Не удалось построить пространственный объект',
    };
  }
}
