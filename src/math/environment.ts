import { math, normalize, safeCompile, mathError, type MathEnvironment } from './engine';
import type { MathObject } from '../types';
export interface Definition {
  name: string;
  args: string[] | null;
  body: string;
  id: string;
}
export function definition(o: MathObject): Definition | null {
  if (o.kind) return null;
  const text = normalize(o.expression),
    m = text.match(/^([A-Za-z][A-Za-z0-9_]{0,31})(?:\(([^()]*)\))?\s*=(?!=)(.*)$/);
  if (!m || ['x', 'y', 'z', 'r'].includes(m[1])) return null;
  const args = m[2] === undefined ? null : m[2].split(',').map((a) => a.trim());
  if (
    args &&
    (!args.length ||
      args.length > 3 ||
      new Set(args).size !== args.length ||
      args.some((a) => !/^[A-Za-z][A-Za-z0-9_]*$/.test(a)))
  )
    return null;
  return { name: m[1], args, body: m[3], id: o.id };
}
export function prepareEnvironment(
  objects: MathObject[],
  parameters: Record<string, number>,
  milliseconds = 2200,
): MathEnvironment {
  const environment: MathEnvironment = {
    variables: { ...parameters },
    functions: {},
    errors: {},
    budget: { remaining: 2200000, deadline: performance.now() + milliseconds },
  };
  const defs = new Map<string, Definition>(),
    compiled = new Map<string, ReturnType<typeof safeCompile>>(),
    status = new Map<string, number>();
  for (const o of objects) {
    const d = definition(o);
    if (!d) continue;
    if (
      Object.hasOwn(math, d.name) ||
      d.name.startsWith('__') ||
      [
        'constructor',
        'prototype',
        'import',
        'evaluate',
        'parse',
        'createUnit',
        'diff',
        'integral',
        'sum',
        'prod',
      ].includes(d.name)
    ) {
      environment.errors[o.id] = 'Имя занято математической функцией или константой';
      continue;
    }
    if (defs.has(d.name)) {
      environment.errors[o.id] = `Имя ${d.name} определено несколько раз`;
      continue;
    }
    defs.set(d.name, d);
    if (d.args)
      environment.functions[d.name] = (...values) =>
        compiled.get(d.name)?.value(Object.fromEntries(d.args!.map((a, i) => [a, values[i]]))) ??
        NaN;
  }
  const resolve = (name: string) => {
    if (status.get(name) === 2) return;
    if (status.get(name) === 1) throw new Error(`Циклическое определение ${name}`);
    const d = defs.get(name);
    if (!d) return;
    status.set(name, 1);
    try {
      const node = math.parse(normalize(d.body));
      const dependencies = new Set<string>();
      node.traverse((n) => {
        if (n.type === 'SymbolNode') {
          const symbol = (n as unknown as { name: string }).name;
          if (defs.has(symbol) && !d.args?.includes(symbol)) dependencies.add(symbol);
        }
      });
      dependencies.forEach(resolve);
      const expression = safeCompile(d.body, false, environment);
      compiled.set(name, expression);
      if (!d.args) {
        const value = expression.value();
        if (!Number.isFinite(value)) throw new Error(`Не удалось вычислить переменную ${name}`);
        environment.variables[name] = value;
      }
      status.set(name, 2);
    } catch (error) {
      status.set(name, 2);
      environment.errors[d.id] =
        error instanceof Error && /[а-я]/i.test(error.message) ? error.message : mathError(error);
    }
  };
  defs.forEach((_d, name) => resolve(name));
  return environment;
}
