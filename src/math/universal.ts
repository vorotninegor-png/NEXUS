import type { MathObject, PlotData, Vec2, Viewport, ObjectTransform } from '../types';
import {
  describe,
  normalize,
  plotObject,
  safeCompile,
  splitTop,
  mathError,
  roots,
  splitRestriction,
  isSpatial,
  type MathEnvironment,
} from './engine';
import { definition, prepareEnvironment } from './environment';
import { conic } from './geometry';
import { buildMesh } from './mesh';
import { buildUnifiedMesh } from './spatial';
import { sliceTriangles } from './section';
export { splitRestriction, isSpatial } from './engine';
export const GRAPH_LIMITS = {
  expression: 4000,
  points: 160000,
  objects: 2000,
  milliseconds: 2400,
  terms: 2000,
};
export function transformPoint(p: Vec2, t?: ObjectTransform): Vec2 {
  if (!t) return p;
  const c = Math.cos((t.rotation * Math.PI) / 180),
    s = Math.sin((t.rotation * Math.PI) / 180),
    x = p[0] * t.scaleX,
    y = p[1] * t.scaleY;
  return [t.x + x * c - y * s, t.y + x * s + y * c];
}
export function stitchSegments(input: Vec2[][], tolerance = 1e-5): Vec2[][] {
  const long: Vec2[][] = [],
    edges = input.filter((s) => s.length === 2 && s.every((p) => p.every(Number.isFinite)));
  input.filter((s) => s.length > 2).forEach((s) => long.push(s));
  const key = (p: Vec2) => `${Math.round(p[0] / tolerance)},${Math.round(p[1] / tolerance)}`,
    adj = new Map<string, number[]>(),
    used = new Uint8Array(edges.length);
  edges.forEach((s, i) =>
    s.forEach((p) => {
      const k = key(p);
      if (!adj.has(k)) adj.set(k, []);
      adj.get(k)!.push(i);
    }),
  );
  const extend = (points: Vec2[], front: boolean) => {
    for (let guard = 0; guard < edges.length; guard++) {
      const endpoint = front ? points[0] : points.at(-1)!,
        list = adj.get(key(endpoint));
      const next = list?.find((i) => !used[i]);
      if (next === undefined) break;
      used[next] = 1;
      const e = edges[next],
        p = key(e[0]) === key(endpoint) ? e[1] : e[0];
      if (front) points.unshift(p);
      else points.push(p);
    }
  };
  edges.forEach((s, i) => {
    if (used[i]) return;
    used[i] = 1;
    const points = [s[0], s[1]];
    extend(points, false);
    extend(points, true);
    long.push(points);
  });
  return long;
}
function pointsFromArgs(parts: string[], env: MathEnvironment) {
  return parts.map((p) => {
    const v = splitTop(p.trim().replace(/^\(|\)$/g, ''));
    if (v.length !== 2) throw new Error('Координаты: (x,y)');
    const point = v.map((x) => safeCompile(x, false, env).value()) as Vec2;
    if (!point.every(Number.isFinite))
      throw new Error('Координаты должны быть конечными действительными числами');
    return point;
  });
}
export function bezierPoint(points: Vec2[], t: number): Vec2 {
  let p = points.map((v) => [...v] as Vec2);
  while (p.length > 1)
    p = p
      .slice(0, -1)
      .map((v, i) => [v[0] + (p[i + 1][0] - v[0]) * t, v[1] + (p[i + 1][1] - v[1]) * t]);
  return p[0];
}
export function splinePoint(points: Vec2[], t: number): Vec2 {
  const closed =
    points.length > 3 &&
    Math.hypot(points[0][0] - points.at(-1)![0], points[0][1] - points.at(-1)![1]) < 1e-8;
  const index = Math.min(points.length - 2, Math.floor(t)),
    u = t - index,
    p0 = points[index === 0 && closed ? points.length - 2 : Math.max(0, index - 1)],
    p1 = points[index],
    p2 = points[index + 1],
    p3 = points[closed && index + 2 >= points.length ? 1 : Math.min(points.length - 1, index + 2)];
  return [0, 1].map(
    (k) =>
      0.5 *
      (2 * p1[k] +
        (-p0[k] + p2[k]) * u +
        (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * u * u +
        (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * u * u * u),
  ) as Vec2;
}
export function graphObject(
  object: MathObject,
  view: Viewport,
  width: number,
  height: number,
  env: MathEnvironment,
  quality = 'auto',
  radians = true,
): PlotData {
  const result: PlotData = { id: object.id, segments: [], expression: object.expression };
  if (!object.visible) return result;
  try {
    const { body, domain } = splitRestriction(object.expression);
    const o = {
      ...object,
      expression: body,
      domain:
        [domain, object.domain]
          .filter(Boolean)
          .map((d) => `(${d})`)
          .join(' and ') || undefined,
    };
    if (env.errors[o.id]) return { ...result, error: env.errors[o.id], pending: true };
    const def = definition(o);
    if (def) {
      if (!def.args)
        return {
          ...result,
          structure: 'definition',
          notice: `${def.name} = ${env.variables[def.name]}`,
        };
      if (def.args.length !== 1)
        return {
          ...result,
          structure: 'definition',
          notice: `Функция ${def.name}(${def.args.join(',')}) определена`,
        };
      o.expression = `y=${def.name}(x)`;
    }
    if (o.spatial && (o.display2d === 'projection' || o.display2d === 'section')) {
      const mesh = buildUnifiedMesh(o, [o], env.variables, 'low', env, view, graphObject);
      if (mesh.error) return { ...result, notice: mesh.error };
      if (o.display2d === 'section') {
        const cuts = sliceTriangles(mesh.positions, undefined, [0, 0, 1], 0),
          segments: Vec2[][] = [];
        for (let i = 0; i < cuts.length; i += 6)
          segments.push([
            [cuts[i], cuts[i + 1]],
            [cuts[i + 3], cuts[i + 4]],
          ]);
        return {
          ...result,
          segments: stitchSegments(segments),
          notice: 'Сечение пространственной копии плоскостью z=0',
        };
      }
      const segments: Vec2[][] = (mesh.lines || []).map((line) =>
        Array.from({ length: line.length / 3 }, (_, i) => [line[i * 3], line[i * 3 + 1]]),
      );
      for (let i = 0; i < mesh.positions.length; i += 9)
        segments.push([
          [mesh.positions[i], mesh.positions[i + 1]],
          [mesh.positions[i + 3], mesh.positions[i + 4]],
          [mesh.positions[i + 6], mesh.positions[i + 7]],
          [mesh.positions[i], mesh.positions[i + 1]],
        ]);
      return {
        ...result,
        segments,
        structure: 'field',
        notice: 'Ортогональная проекция пространственной копии на XY',
      };
    }
    if (o.spatial && o.display2d !== 'projection' && o.display2d !== 'section')
      return {
        ...result,
        notice: 'Пространственная копия сохранена. Исходный 2D-объект остаётся редактируемым.',
      };
    if (isSpatial(o.expression) && !o.spatial) {
      if (o.display2d === 'hidden' || !o.display2d)
        return {
          ...result,
          notice: 'Пространственный объект сохранён. Выберите проекцию или сечение для 2D.',
        };
      if (o.display2d === 'projection') {
        const mesh = buildMesh(o, env.variables, 'low', env);
        if (mesh.error) return { ...result, notice: mesh.error };
        const segments: Vec2[][] = [];
        for (let i = 0; i < mesh.positions.length; i += 9) {
          const a: Vec2 = [mesh.positions[i], mesh.positions[i + 1]],
            b: Vec2 = [mesh.positions[i + 3], mesh.positions[i + 4]],
            c: Vec2 = [mesh.positions[i + 6], mesh.positions[i + 7]];
          segments.push([a, b, c, a]);
        }
        return {
          ...result,
          segments,
          structure: 'field',
          notice: 'Сеточная ортогональная проекция на XY',
        };
      }
      const d = describe(o.expression);
      if (d.kind === 'point') {
        const xyz = d.parts.map((p) => safeCompile(p, false, env).value());
        return { ...result, points: [[xyz[0], xyz[1]]], structure: 'point' };
      }
      if (d.kind === 'surface' && o.display2d === 'section') o.expression = `${d.parts[0]}=0`;
      else if (d.kind === 'implicit' && o.display2d === 'section')
        o.expression = o.expression.replace(/\bz\b/g, '(0)');
      else return { ...result, notice: 'Для этой поверхности выберите сечение z=0 или режим 3D.' };
    }
    const text = normalize(o.expression),
      command = text.match(
        /^(table|bezier|spline|compound|field|mandelbrot|julia|system)\((.*)\)$/s,
      );
    if (command) {
      const name = command[1],
        parts = splitTop(command[2]);
      const finishCommand = (plot: PlotData) => finish(clipDomain(plot, o.domain, env), object);
      if (name === 'compound') {
        if (parts.length > 128 || parts.some((p) => /\bcompound\(/.test(p)))
          throw new Error('Составной контур: до 128 простых кривых без вложенных compound');
        const children = parts.map((expression) =>
          graphObject(
            { ...o, expression, transform: undefined, fill: false },
            view,
            width,
            height,
            env,
            quality,
            radians,
          ),
        );
        const error = children.find((p) => p.error)?.error;
        if (error) throw new Error(error);
        return finishCommand({
          ...result,
          segments: children.flatMap((p) => p.segments),
          closed: true,
          structure: 'closed',
        });
      }
      if (['table', 'bezier', 'spline'].includes(name)) {
        const points = pointsFromArgs(parts, env);
        if (points.length < 1 || points.length > 2000)
          throw new Error('Таблица поддерживает 1…2000 точек');
        if (name === 'table')
          return finishCommand({
            ...result,
            points,
            segments: object.fill && points.length > 2 ? [[...points, points[0]]] : [],
            structure: 'point',
          });
        if (points.length < 2 || (name === 'bezier' && points.length > 32))
          throw new Error('Безье: 2…32 опорные точки; сплайн: минимум 2');
        const n = Math.min(4000, Math.max(160, points.length * 60));
        const curve = Array.from({ length: n + 1 }, (_, i) =>
          name === 'bezier'
            ? bezierPoint(points, i / n)
            : splinePoint(points, ((points.length - 1) * i) / n),
        );
        const closed =
          Math.hypot(points[0][0] - points.at(-1)![0], points[0][1] - points.at(-1)![1]) < 1e-7;
        return finishCommand({
          ...result,
          segments: [curve],
          structure: closed ? 'closed' : 'curve',
          closed,
        });
      }
      if (name === 'field') {
        if (parts.length < 2) throw new Error('field(P(x,y),Q(x,y),шаг)');
        const fx = safeCompile(parts[0], !radians, env),
          fy = safeCompile(parts[1], !radians, env),
          step = parts[2] ? safeCompile(parts[2], false, env).value() : 1;
        if (!Number.isFinite(step) || step <= 0)
          throw new Error('Шаг поля должен быть положительным');
        const xmin = view.x - width / 2 / view.scale,
          xmax = view.x + width / 2 / view.scale,
          ymin = view.y - height / 2 / view.scale / view.ratio,
          ymax = view.y + height / 2 / view.scale / view.ratio,
          spacing = Math.max(step, (xmax - xmin) / 36, (ymax - ymin) / 36),
          segments: Vec2[][] = [];
        for (let y = Math.ceil(ymin / spacing) * spacing; y < ymax; y += spacing)
          for (let x = Math.ceil(xmin / spacing) * spacing; x < xmax; x += spacing) {
            const a = fx.value({ x, y }),
              b = fy.value({ x, y }),
              norm = Math.hypot(a, b);
            if (!Number.isFinite(norm) || norm < 1e-10) continue;
            const dx = (a / norm) * spacing * 0.65,
              dy = (b / norm) * spacing * 0.65,
              p: Vec2 = [x + dx, y + dy],
              theta = Math.atan2(dy, dx),
              h = spacing * 0.16;
            segments.push(
              [[x, y], p],
              [
                [p[0] - h * Math.cos(theta - 0.5), p[1] - h * Math.sin(theta - 0.5)],
                p,
                [p[0] - h * Math.cos(theta + 0.5), p[1] - h * Math.sin(theta + 0.5)],
              ],
            );
          }
        return finishCommand({ ...result, segments, structure: 'field' });
      }
      if (name === 'mandelbrot' || name === 'julia') {
        const w = Math.min(600, Math.ceil(width / (quality === 'low' ? 4 : 2))),
          h = Math.min(450, Math.ceil(height / (quality === 'low' ? 4 : 2))),
          pixels = new Uint8ClampedArray(w * h * 4),
          cr = parts[0] ? safeCompile(parts[0], false, env).value() : -0.8,
          ci = parts[1] ? safeCompile(parts[1], false, env).value() : 0.156,
          max = Math.min(
            400,
            Math.max(
              20,
              Math.round(
                parts[name === 'julia' ? 2 : 0]
                  ? safeCompile(parts[name === 'julia' ? 2 : 0], false, env).value()
                  : 100,
              ),
            ),
          );
        if (![max, cr, ci].every(Number.isFinite))
          throw new Error('Некорректные параметры фрактала');
        let operations = 0;
        for (let j = 0; j < h; j++)
          for (let i = 0; i < w; i++) {
            const x = view.x + ((i / w - 0.5) * width) / view.scale,
              y = view.y - ((j / h - 0.5) * height) / view.scale / view.ratio;
            let zr = name === 'julia' ? x : 0,
              zi = name === 'julia' ? y : 0,
              k = 0;
            for (; k < max && zr * zr + zi * zi < 4; k++) {
              const r = zr * zr - zi * zi + (name === 'julia' ? cr : x);
              zi = 2 * zr * zi + (name === 'julia' ? ci : y);
              zr = r;
              if (
                (++operations & 65535) === 0 &&
                env.budget &&
                performance.now() > env.budget.deadline
              )
                throw new Error('Фрактал превысил время расчёта. Снизьте детализацию.');
            }
            const q = (j * w + i) * 4,
              v = k === max ? 0 : Math.sqrt(k / max);
            pixels[q] = Math.round(18 + 180 * v);
            pixels[q + 1] = Math.round(16 + 140 * v);
            pixels[q + 2] = Math.round(30 + 220 * v);
            pixels[q + 3] = 255;
          }
        return { ...result, structure: 'fractal', raster: { width: w, height: h, pixels } };
      }
      if (name === 'system')
        return finish(systemPlot(parts, o, view, width, height, env, quality, radians), object);
    }
    const inverse = text.match(/^x\s*=([^=<>]*)$/);
    let plot: PlotData;
    if (inverse) {
      const swapped = plotObject(
        {
          ...o,
          expression: `y=${inverse[1].replace(/\by\b/g, 'x')}`,
          domain: o.domain
            ?.replace(/\bx\b/g, '__swap')
            .replace(/\by\b/g, 'x')
            .replace(/__swap/g, 'y'),
        },
        { x: view.y, y: view.x, scale: view.scale * view.ratio, ratio: 1 / view.ratio },
        height,
        width,
        env.variables,
        quality,
        radians,
        env,
      );
      plot = {
        ...swapped,
        segments: swapped.segments.map((s) => s.map(([x, y]) => [y, x])),
        points: swapped.points?.map(([x, y]) => [y, x]),
      };
    } else plot = plotObject(o, view, width, height, env.variables, quality, radians, env);
    if (plot.error) return { ...plot, pending: true, expression: object.expression };
    const d = describe(o.expression);
    if (['implicit', 'inequality'].includes(d.kind))
      plot.segments = stitchSegments(plot.segments, 1e-6);
    const info = conic(o.expression, env.variables);
    if (info?.ellipse && !o.domain && d.kind === 'implicit') {
      const { center, u, v } = info.ellipse,
        n = Math.min(
          1800,
          Math.max(48, Math.ceil(Math.max(Math.hypot(...u), Math.hypot(...v)) * view.scale * 2)),
        );
      plot.segments = [
        Array.from({ length: n + 1 }, (_, i) => {
          const t = (i / n) * 2 * Math.PI;
          return [
            center[0] + u[0] * Math.cos(t) + v[0] * Math.sin(t),
            center[1] + u[1] * Math.cos(t) + v[1] * Math.sin(t),
          ] as Vec2;
        }),
      ];
    }
    let structure: PlotData['structure'] =
      info?.name === 'Прямая'
        ? 'line'
        : info?.name === 'Парабола'
          ? 'parabola'
          : info?.name === 'Гипербола'
            ? 'branches'
            : /sin|cos/.test(text)
              ? 'periodic'
              : plot.points?.length && !plot.segments.length
                ? 'point'
                : 'curve';
    const closed =
      plot.segments.length > 0 &&
      plot.segments.every(
        (s) => s.length >= 4 && Math.hypot(s[0][0] - s.at(-1)![0], s[0][1] - s.at(-1)![1]) < 0.04,
      );
    if (closed) structure = 'closed';
    const anchor =
      info?.features.find((f) => f.key === 'vertex' || f.key === 'center')?.points?.[0] ??
      (structure === 'line'
        ? ([0, safeCompile(describe(o.expression).parts[0], !radians, env).value({ x: 0 })] as Vec2)
        : undefined);
    return finish(
      {
        ...plot,
        closed,
        structure,
        anchor,
        expression: object.expression,
        notice:
          !plot.segments.length && !plot.points?.length
            ? 'В этой области нет действительных видимых значений. Проверьте масштаб и ограничения.'
            : undefined,
      },
      object,
    );
  } catch (error) {
    return { ...result, error: mathError(error), pending: true };
  }
}
function finish(plot: PlotData, o: MathObject): PlotData {
  return {
    ...plot,
    id: o.id,
    expression: o.expression,
    segments: plot.segments.map((s) => s.map((p) => transformPoint(p, o.transform))),
    points: plot.points?.map((p) => transformPoint(p, o.transform)),
    fill: plot.fill?.map((s) => s.map((p) => transformPoint(p, o.transform))),
    anchor: plot.anchor ? transformPoint(plot.anchor, o.transform) : undefined,
  };
}
export function clipDomain(
  plot: PlotData,
  domain: string | undefined,
  env: MathEnvironment,
): PlotData {
  if (!domain) return plot;
  const condition = safeCompile(domain, false, env),
    valid = (p: Vec2) => {
      const v = condition.value({ x: p[0], y: p[1] });
      return Number.isFinite(v) && v !== 0;
    },
    segments: Vec2[][] = [];
  let cut = false;
  const boundary = (a: Vec2, b: Vec2) => {
    const av = valid(a);
    let lo = 0,
      hi = 1;
    for (let k = 0; k < 20; k++) {
      const t = (lo + hi) / 2,
        p: Vec2 = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      if (valid(p) === av) lo = t;
      else hi = t;
    }
    const t = (lo + hi) / 2;
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t] as Vec2;
  };
  for (const source of plot.segments) {
    let current: Vec2[] = [];
    const points =
      source.length === 2
        ? Array.from(
            { length: 33 },
            (_, i) =>
              [
                source[0][0] + ((source[1][0] - source[0][0]) * i) / 32,
                source[0][1] + ((source[1][1] - source[0][1]) * i) / 32,
              ] as Vec2,
          )
        : source;
    for (let i = 0; i < points.length; i++) {
      const p = points[i],
        v = valid(p);
      if (v) {
        if (!current.length && i > 0) current.push(boundary(points[i - 1], p));
        current.push(p);
      } else {
        cut = true;
        if (current.length) {
          current.push(boundary(points[i - 1], p));
          if (current.length > 1) segments.push(current);
          current = [];
        }
      }
    }
    if (current.length > 1) segments.push(current);
  }
  return { ...plot, segments, points: plot.points?.filter(valid), closed: plot.closed && !cut };
}
function systemPlot(
  parts: string[],
  o: MathObject,
  view: Viewport,
  width: number,
  height: number,
  env: MathEnvironment,
  quality: string,
  radians: boolean,
): PlotData {
  if (parts.length < 2 || parts.length > 6)
    throw new Error('Система: от 2 до 6 уравнений или неравенств');
  const equations = parts.map((p) => describe(p));
  if (equations.every((d) => d.kind === 'inequality')) {
    const condition = safeCompile(parts.map((p) => `(${p})`).join(' and '), false, env),
      fill: Vec2[][] = [],
      step = quality === 'low' ? 14 : 8;
    for (let py = 0; py < height; py += step)
      for (let px = 0; px < width; px += step) {
        const x = view.x + (px - width / 2) / view.scale,
          y = view.y - (py - height / 2) / view.scale / view.ratio;
        if (condition.value({ x, y }) !== 1) continue;
        const dx = step / view.scale,
          dy = step / view.scale / view.ratio;
        fill.push([
          [x, y],
          [x + dx, y],
          [x + dx, y - dy],
          [x, y - dy],
        ]);
      }
    return {
      id: o.id,
      segments: [],
      fill,
      structure: 'curve',
      notice: 'Пересечение областей решений системы',
    };
  }
  const plots = parts.map((p) =>
    graphObject({ ...o, expression: p }, view, width, height, env, quality, radians),
  );
  const functions = equations.map((d, i) =>
    safeCompile(
      d.kind === 'explicit'
        ? `(${d.parts[0]})-y`
        : d.kind === 'inverse'
          ? `x-(${d.parts[0]})`
          : d.kind === 'implicit'
            ? `(${d.parts[0]})-(${d.parts[1]})`
            : `(${parts[i].replace('=', '-')})`,
      false,
      env,
    ),
  );
  const points: Vec2[] = [];
  const xmin = view.x - width / 2 / view.scale,
    xmax = view.x + width / 2 / view.scale,
    ymin = view.y - height / 2 / view.scale / view.ratio,
    ymax = view.y + height / 2 / view.scale / view.ratio;
  for (let j = 0; j < 7; j++)
    for (let i = 0; i < 7; i++) {
      let x = xmin + ((xmax - xmin) * i) / 6,
        y = ymin + ((ymax - ymin) * j) / 6;
      for (let k = 0; k < 24; k++) {
        const a = functions[0].value({ x, y }),
          b = functions[1].value({ x, y }),
          h = 1e-5,
          ax =
            (functions[0].value({ x: x + h, y }) - functions[0].value({ x: x - h, y })) / (2 * h),
          ay =
            (functions[0].value({ x, y: y + h }) - functions[0].value({ x, y: y - h })) / (2 * h),
          bx =
            (functions[1].value({ x: x + h, y }) - functions[1].value({ x: x - h, y })) / (2 * h),
          by =
            (functions[1].value({ x, y: y + h }) - functions[1].value({ x, y: y - h })) / (2 * h),
          det = ax * by - ay * bx;
        if (!Number.isFinite(det) || Math.abs(det) < 1e-12) break;
        const dx = (a * by - b * ay) / det,
          dy = (ax * b - bx * a) / det;
        x -= dx;
        y -= dy;
        if (Math.hypot(dx, dy) < 1e-7) break;
      }
      if (
        x >= xmin &&
        x <= xmax &&
        y >= ymin &&
        y <= ymax &&
        functions.every((f) => Math.abs(f.value({ x, y })) < 1e-5) &&
        !points.some((p) => Math.hypot(p[0] - x, p[1] - y) < 1e-4)
      )
        points.push([x, y]);
    }
  return {
    id: o.id,
    segments: plots.flatMap((p) => p.segments),
    points,
    structure: 'branches',
    notice: `Численно найдено решений в видимой области: ${points.length}`,
  };
}
export function computeGraphs(
  objects: MathObject[],
  view: Viewport,
  width: number,
  height: number,
  parameters: Record<string, number>,
  quality = 'auto',
  radians = true,
  onProgress?: (done: number, total: number) => void,
) {
  const env = prepareEnvironment(objects, parameters);
  const plots: PlotData[] = [];
  let vertices = 0;
  for (let i = 0; i < objects.length; i++) {
    const plot = graphObject(objects[i], view, width, height, env, quality, radians);
    vertices += plot.segments.reduce((n, s) => n + s.length, 0);
    if (vertices > GRAPH_LIMITS.points) {
      plots.push({
        id: objects[i].id,
        segments: [],
        error:
          'Достигнут общий бюджет 160 000 вершин. Снизьте детализацию или скройте часть слоёв.',
      });
      break;
    }
    plots.push(plot);
    if (i % 8 === 0) onProgress?.(i + 1, objects.length);
  }
  return plots;
}
export function numericalIntersections(
  f: (x: number) => number,
  g: (x: number) => number,
  min: number,
  max: number,
) {
  return roots((x) => f(x) - g(x), min, max).map((x) => [x, f(x)] as Vec2);
}
