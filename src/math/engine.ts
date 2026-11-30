import { all, create, type MathNode } from 'mathjs';
import type { MathObject, PlotData, Vec2, Viewport } from '../types';
export const math = create(all, { number: 'number', predictable: true });
export function mathError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  if (/[а-яё]/i.test(message)) return message;
  if (/unexpected end|value expected/i.test(message))
    return 'Выражение не закончено. Проверьте скобки и знаки операций.';
  if (/parenthesis|parentheses|closing/i.test(message))
    return 'Проверьте парные скобки в выражении.';
  if (/undefined symbol/i.test(message))
    return 'Не определена переменная. Создайте ползунок параметра или задайте её значение.';
  if (/square matrix|must be square/i.test(message))
    return 'Для этой операции нужна квадратная матрица.';
  if (/dimension|size mismatch|length/i.test(message))
    return 'Размеры матриц или векторов не согласованы для этой операции.';
  if (/inverse|singular|determinant is zero/i.test(message))
    return 'Матрица необратима: определитель равен нулю или вычисление численно неустойчиво.';
  if (/unexpected|syntax|operator|symbol|token/i.test(message))
    return 'Не удалось разобрать запись. Проверьте формулу и знаки операций.';
  return 'Не удалось выполнить вычисление. Проверьте запись, область определения и поддержку выбранной операции.';
}
const allowedFunctions = new Set([
  'sin',
  'cos',
  'tan',
  'asin',
  'acos',
  'atan',
  'atan2',
  'sinh',
  'cosh',
  'tanh',
  'sqrt',
  'cbrt',
  'abs',
  'exp',
  'log',
  'log10',
  'log2',
  'floor',
  'ceil',
  'round',
  'sign',
  'min',
  'max',
  'mod',
  'sec',
  'csc',
  'cot',
  'if',
]);
const allowedNodes = new Set([
  'OperatorNode',
  'FunctionNode',
  'SymbolNode',
  'ConstantNode',
  'ParenthesisNode',
  'ConditionalNode',
]);
export function normalize(text: string): string {
  let s = text
    .trim()
    .replace(/\$|\\left|\\right|\\,/g, '')
    .replace(/[−–]/g, '-')
    .replace(/[·×]/g, '*')
    .replace(/÷/g, '/')
    .replace(/π|\\pi/g, 'pi')
    .replace(/θ|\\theta/g, 'theta')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3')
    .replace(/∞|\\infty/g, 'Infinity')
    .replace(/\\cdot|\\times/g, '*');
  for (let i = 0; i < 6; i++)
    s = s
      .replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, '(($1)/($2))')
      .replace(/\\sqrt\{([^{}]*)\}/g, 'sqrt($1)')
      .replace(/\^\{([^{}]*)\}/g, '^($1)');
  return s
    .replace(/\\(sin|cos|tan|log|ln|exp|sinh|cosh|tanh)/g, '$1')
    .replace(/\bln\b/g, 'log')
    .replace(/\{/g, '(')
    .replace(/\}/g, ')')
    .replace(/\b([a-d])([xyz])\b/g, '$1*$2')
    .replace(/\b(sin|cos|tan|log|exp|sqrt)\s+([a-z])\b/g, '$1($2)');
}
export function safeCompile(text: string, degrees = false) {
  const s = normalize(text);
  if (s.length > 600) throw new Error('Выражение слишком длинное (максимум 600 символов)');
  const node = math.parse(s);
  let count = 0;
  node.traverse((n: MathNode) => {
    if (++count > 180 || !allowedNodes.has(n.type))
      throw new Error('Этот тип записи не поддерживается');
    if (n.type === 'FunctionNode' && !allowedFunctions.has((n as unknown as { name: string }).name))
      throw new Error('Неизвестная функция');
    if (
      n.type === 'SymbolNode' &&
      [
        'import',
        'createUnit',
        'evaluate',
        'parse',
        'simplify',
        'derivative',
        'resolve',
        'constructor',
        '__proto__',
      ].includes((n as unknown as { name: string }).name)
    )
      throw new Error('Недопустимое имя');
    if (
      n.type === 'OperatorNode' &&
      ![
        '+',
        '-',
        '*',
        '/',
        '^',
        '%',
        '<',
        '>',
        '<=',
        '>=',
        '==',
        '!=',
        'and',
        'or',
        'not',
      ].includes((n as unknown as { op: string }).op)
    )
      throw new Error('Операция не поддерживается');
    if (n.type === 'OperatorNode' && (n as unknown as { op: string }).op === '^') {
      const right = (n as unknown as { args: MathNode[] }).args[1];
      if (right?.type === 'ConstantNode' && Math.abs(Number(right.toString())) > 1000)
        throw new Error('Слишком большая степень');
    }
  });
  const angular = degrees
    ? node.transform((n) => {
        if (n.type !== 'FunctionNode') return n;
        const f = n as unknown as { name: string; args: MathNode[] };
        if (['sin', 'cos', 'tan', 'sec', 'csc', 'cot'].includes(f.name))
          return math.parse(`${f.name}((${f.args[0].toString()})*pi/180)`);
        if (['asin', 'acos', 'atan'].includes(f.name))
          return math.parse(`(${n.toString()})*180/pi`);
        return n;
      })
    : node;
  const compiled = angular.compile();
  return {
    node,
    value: (scope: Record<string, number> = {}) => {
      try {
        const v = compiled.evaluate(scope);
        return typeof v === 'number' && Number.isFinite(v) ? v : NaN;
      } catch {
        return NaN;
      }
    },
  };
}
export function splitTop(text: string): string[] {
  let depth = 0,
    start = 0;
  const out: string[] = [];
  for (let i = 0; i < text.length; i++) {
    if ('(['.includes(text[i])) depth++;
    if (')]'.includes(text[i])) depth--;
    if (text[i] === ',' && depth === 0) {
      out.push(text.slice(start, i));
      start = i + 1;
    }
  }
  out.push(text.slice(start));
  return out;
}
export function describe(text: string) {
  const s = normalize(text);
  const point = s.match(/^\((.*)\)$/);
  if (point && splitTop(point[1]).length >= 2) return { kind: 'point', parts: splitTop(point[1]) };
  if (/^param\(/.test(s)) return { kind: 'param', parts: splitTop(s.slice(6, -1)) };
  if (/^(vector|segment|polygon)\(/.test(s))
    return { kind: s.split('(')[0], parts: splitTop(s.slice(s.indexOf('(') + 1, -1)) };
  if (/^r\s*=/.test(s)) return { kind: 'polar', parts: [s.split('=').slice(1).join('=')] };
  if (/^(y|f\(x\))\s*=/.test(s)) return { kind: 'explicit', parts: [s.slice(s.indexOf('=') + 1)] };
  if (/^z\s*=/.test(s)) return { kind: 'surface', parts: [s.slice(s.indexOf('=') + 1)] };
  const relation = s.match(/(<=|>=|<|>|=)/);
  if (relation) {
    const i = relation.index!;
    return {
      kind: relation[0] === '=' ? 'implicit' : 'inequality',
      parts: [s.slice(0, i), s.slice(i + relation[0].length), relation[0]],
    };
  }
  return { kind: 'explicit', parts: [s] };
}
export function unknownParameters(objects: MathObject[]): string[] {
  const set = new Set<string>();
  objects.forEach((o) => {
    if (o.kind) return;
    try {
      describe(o.expression)
        .parts.slice(0, 2)
        .forEach((s) => {
          if (['=', '<', '>'].includes(s)) return;
          math.parse(normalize(s)).traverse((n) => {
            if (n.type === 'SymbolNode') {
              const name = (n as unknown as { name: string }).name;
              if (
                ![
                  'x',
                  'y',
                  'z',
                  't',
                  'u',
                  'v',
                  'theta',
                  'pi',
                  'e',
                  'i',
                  'Infinity',
                  'true',
                  'false',
                ].includes(name) &&
                !allowedFunctions.has(name) &&
                /^[a-z]$/.test(name)
              )
                set.add(name);
            }
          });
        });
    } catch {
      /* partial input */
    }
  });
  return [...set];
}
export function explicit(text: string, scope: Record<string, number> = {}, radians = true) {
  const d = describe(text);
  if (d.kind !== 'explicit') throw new Error('Для анализа выберите функцию y = f(x)');
  const fn = safeCompile(d.parts[0], !radians);
  return (x: number) => fn.value({ ...scope, x });
}
export function plotObject(
  o: MathObject,
  view: Viewport,
  width: number,
  height: number,
  scope: Record<string, number>,
  quality = 'auto',
  radians = true,
): PlotData {
  const out: PlotData = { id: o.id, segments: [] };
  if (!o.visible) return out;
  if (o.kind === 'ink') return { ...out, segments: o.strokes || [] };
  if (o.kind === 'label') return out;
  try {
    const { kind, parts } = describe(o.expression);
    const sx = view.scale,
      sy = sx * view.ratio;
    const xmin = view.x - width / 2 / sx,
      xmax = view.x + width / 2 / sx,
      ymin = view.y - height / 2 / sy,
      ymax = view.y + height / 2 / sy;
    if (kind === 'point') {
      out.points = [[safeCompile(parts[0]).value(scope), safeCompile(parts[1]).value(scope)]];
      return out;
    }
    if (['vector', 'segment', 'polygon'].includes(kind)) {
      const points = parts.map((p) => {
        const pair = splitTop(p.trim().replace(/^\(|\)$/g, ''));
        return [safeCompile(pair[0]).value(scope), safeCompile(pair[1]).value(scope)] as Vec2;
      });
      if (kind === 'polygon') points.push(points[0]);
      out.segments = [points];
      out.points = points;
      return out;
    }
    if (kind === 'surface') return { ...out, error: 'Переключитесь в 3D для z = f(x,y)' };
    if (kind === 'implicit' || kind === 'inequality') {
      const fn = safeCompile(`(${parts[0]})-(${parts[1]})`).value;
      const cell = quality === 'low' ? 13 : 7;
      const nx = Math.min(240, Math.ceil(width / cell)),
        ny = Math.min(160, Math.ceil(height / cell));
      const values = Array.from({ length: ny + 1 }, (_, j) =>
        Array.from({ length: nx + 1 }, (_, i) =>
          fn({ ...scope, x: xmin + ((xmax - xmin) * i) / nx, y: ymin + ((ymax - ymin) * j) / ny }),
        ),
      );
      out.fill = [];
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < nx; i++) {
          const x = xmin + ((xmax - xmin) * i) / nx,
            y = ymin + ((ymax - ymin) * j) / ny,
            dx = (xmax - xmin) / nx,
            dy = (ymax - ymin) / ny;
          const ps: Vec2[] = [
            [x, y],
            [x + dx, y],
            [x + dx, y + dy],
            [x, y + dy],
          ];
          const vs = [values[j][i], values[j][i + 1], values[j + 1][i + 1], values[j + 1][i]];
          const edges: Vec2[] = [];
          for (let k = 0; k < 4; k++) {
            const l = (k + 1) % 4;
            if (Number.isFinite(vs[k]) && Number.isFinite(vs[l]) && vs[k] >= 0 !== vs[l] >= 0) {
              const t = vs[k] / (vs[k] - vs[l]);
              edges.push([
                ps[k][0] + t * (ps[l][0] - ps[k][0]),
                ps[k][1] + t * (ps[l][1] - ps[k][1]),
              ]);
            }
          }
          if (edges.length === 2) out.segments.push(edges);
          else if (edges.length === 4) {
            out.segments.push(edges.slice(0, 2), edges.slice(2));
          }
          if (kind === 'inequality') {
            const v = fn({ ...scope, x: x + dx / 2, y: y + dy / 2 });
            if (Number.isFinite(v) && (/[<]/.test(parts[2]) ? v < 0 : v > 0)) out.fill.push(ps);
          }
        }
      return out;
    }
    let fn: (t: number) => Vec2,
      min = xmin,
      max = xmax;
    if (kind === 'param') {
      if (parts.length < 2) throw new Error('Используйте param(cos(t), sin(t), 0, 2pi)');
      const fx = safeCompile(parts[0]),
        fy = safeCompile(parts[1]);
      min = parts[2] ? safeCompile(parts[2]).value(scope) : 0;
      max = parts[3] ? safeCompile(parts[3]).value(scope) : 2 * Math.PI;
      fn = (t) => [fx.value({ ...scope, t }), fy.value({ ...scope, t })];
    } else if (kind === 'polar') {
      const fr = safeCompile(parts[0]);
      min = 0;
      max = 2 * Math.PI;
      fn = (t) => {
        const r = fr.value({ ...scope, theta: t, t });
        return [r * Math.cos(t), r * Math.sin(t)];
      };
    } else {
      const f = explicit(o.expression, scope, radians);
      fn = (x) => [x, f(x)];
    }
    if (!Number.isFinite(min) || !Number.isFinite(max) || max <= min)
      throw new Error('Проверьте границы параметра');
    const pixels = (a: Vec2, b: Vec2) => Math.hypot((a[0] - b[0]) * sx, (a[1] - b[1]) * sy);
    let segment: Vec2[] = [];
    const flush = () => {
      if (segment.length > 1) out.segments.push(segment);
      segment = [];
    };
    const valid = (p: Vec2) =>
      p.every(Number.isFinite) &&
      Math.abs((p[1] - view.y) * sy) < height * 8 &&
      Math.abs((p[0] - view.x) * sx) < width * 8;
    const append = (a: number, b: number, pa: Vec2, pb: Vec2, depth: number) => {
      const m = (a + b) / 2,
        pm = fn(m),
        err = pixels(pm, [(pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2]);
      if (
        depth < 8 &&
        (!valid(pa) || !valid(pb) || !valid(pm) || err > 0.65 || pixels(pa, pb) > 35)
      ) {
        append(a, m, pa, pm, depth + 1);
        append(m, b, pm, pb, depth + 1);
        return;
      }
      if (!valid(pa) || !valid(pb) || !valid(pm) || err > 8 || pixels(pa, pb) > height * 0.6) {
        flush();
        return;
      }
      if (!segment.length) segment.push(pa);
      segment.push(pb);
    };
    const count = quality === 'low' ? 80 : 180;
    for (let i = 0; i < count; i++) {
      const a = min + ((max - min) * i) / count,
        b = min + ((max - min) * (i + 1)) / count;
      append(a, b, fn(a), fn(b), 0);
    }
    flush();
    // Detect unknown symbols before presenting an empty, misleading plot.
    if (!out.segments.length && kind === 'explicit') {
      const parsed = safeCompile(parts[0]);
      let missing = '';
      parsed.node.traverse((n) => {
        if (n.type === 'SymbolNode') {
          const name = (n as unknown as { name: string }).name;
          if (!['x', 'pi', 'e'].includes(name) && !allowedFunctions.has(name) && !(name in scope))
            missing = name;
        }
      });
      if (missing) throw new Error(`Задайте параметр ${missing}`);
    }
    return out;
  } catch (e) {
    return { ...out, error: mathError(e) };
  }
}
export function roots(fn: (x: number) => number, a: number, b: number, n = 600): number[] {
  const result: number[] = [];
  let prev = fn(a);
  for (let i = 1; i <= n; i++) {
    const x = a + ((b - a) * i) / n,
      px = a + ((b - a) * (i - 1)) / n,
      y = fn(x);
    if (Number.isFinite(y) && Math.abs(y) < 1e-8) result.push(x);
    else if (Number.isFinite(prev) && Number.isFinite(y) && prev * y < 0) {
      let l = px,
        r = x,
        fl = prev;
      for (let k = 0; k < 45; k++) {
        const m = (l + r) / 2,
          fm = fn(m);
        if (fl * fm <= 0) r = m;
        else {
          l = m;
          fl = fm;
        }
      }
      const root = (l + r) / 2;
      if (Math.abs(fn(root)) < 1e-5) result.push(root);
    }
    prev = y;
  }
  return result.filter((v, i, arr) => i === 0 || Math.abs(v - arr[i - 1]) > 1e-5);
}
export function integrate(fn: (x: number) => number, a: number, b: number, n = 2048) {
  if (!Number.isFinite(a) || !Number.isFinite(b)) throw new Error('Укажите конечные границы');
  if (a === b) return 0;
  n += n % 2;
  let total = fn(a) + fn(b);
  for (let i = 1; i < n; i++) total += (i % 2 ? 4 : 2) * fn(a + ((b - a) * i) / n);
  if (!Number.isFinite(total))
    throw new Error('Интеграл не вычислен: разрыв или выход из области определения');
  return (total * (b - a)) / n / 3;
}
export function gauss(input: number[][]) {
  const a = input.map((r) => [...r]),
    scales = a.map((r) => Math.max(...r.slice(0, -1).map(Math.abs), Number.MIN_VALUE)),
    steps: string[] = [],
    snapshots: number[][][] = [a.map((r) => [...r])];
  const record = (text: string) => {
    steps.push(text);
    snapshots.push(a.map((r) => [...r]));
  };
  let row = 0;
  const eps = Number.EPSILON * 32;
  for (let col = 0; col < a[0].length - 1 && row < a.length; col++) {
    let p = row;
    for (let j = row + 1; j < a.length; j++)
      if (Math.abs(a[j][col]) / scales[j] > Math.abs(a[p][col]) / scales[p]) p = j;
    if (Math.abs(a[p][col]) <= eps * scales[p]) continue;
    if (p !== row) {
      [a[p], a[row]] = [a[row], a[p]];
      [scales[p], scales[row]] = [scales[row], scales[p]];
      record(`R${row + 1} ↔ R${p + 1}`);
    }
    const v = a[row][col];
    a[row] = a[row].map((x) => x / v);
    scales[row] /= Math.abs(v);
    record(`R${row + 1} ÷ ${v.toPrecision(5)}`);
    for (let j = 0; j < a.length; j++)
      if (j !== row && Math.abs(a[j][col]) > eps * scales[j]) {
        const factor = a[j][col];
        a[j] = a[j].map((x, k) => x - factor * a[row][k]);
        record(`R${j + 1} − (${factor.toPrecision(5)})R${row + 1}`);
      }
    row++;
  }
  return {
    matrix: a,
    steps,
    snapshots,
    rank: row,
    inconsistent: a.some(
      (r, i) =>
        r.slice(0, -1).every((x) => Math.abs(x) <= eps * scales[i]) &&
        Math.abs(r.at(-1)!) > eps * scales[i],
    ),
  };
}
