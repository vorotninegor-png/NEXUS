import { math, normalize, safeCompile, mathError, type MathEnvironment } from './engine';
import type { MathObject } from '../types';
import type { MathNode, FunctionNode, SymbolNode } from 'mathjs';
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
export function expandUserExpression(
  expression: string,
  objects: MathObject[],
  parameters: Record<string, number> = {},
) {
  const env = prepareEnvironment(objects, parameters),
    defs = new Map(
      objects.flatMap((o) => {
        const d = definition(o);
        return d ? [[d.name, d] as const] : [];
      }),
    );
  let visited = 0;
  const visit = (
    node: MathNode,
    bindings: Record<string, MathNode>,
    stack: string[],
    locals: Set<string>,
  ): MathNode => {
    if (++visited > 6000 || stack.length > 12)
      throw new Error('Слишком большое или рекурсивное раскрытие пользовательской функции');
    if (node.type === 'SymbolNode') {
      const name = (node as SymbolNode).name;
      if (bindings[name]) return bindings[name].cloneDeep();
      if (!locals.has(name) && Object.hasOwn(env.variables, name))
        return new math.ConstantNode(env.variables[name]);
      return node;
    }
    if (node.type === 'FunctionNode') {
      const fn = node as FunctionNode,
        name = fn.fn.name as string,
        d = defs.get(name);
      if (d?.args) {
        if (env.errors[d.id]) throw new Error(env.errors[d.id]);
        if (stack.includes(name)) throw new Error('Циклическая пользовательская функция');
        if (d.args.length !== fn.args.length)
          throw new Error(`Функции ${name} требуется ${d.args.length} аргументов`);
        const args = fn.args.map((a) => visit(a, bindings, stack, locals)),
          next = Object.fromEntries(d.args.map((a, i) => [a, args[i]]));
        return visit(math.parse(d.body), next, [...stack, name], new Set([...locals, ...d.args]));
      }
      if (['diff', 'integral', 'sum', 'prod'].includes(name) && fn.args[1]?.type === 'SymbolNode') {
        const bound = (fn.args[1] as SymbolNode).name,
          next = new Set([...locals, bound]),
          bodyBindings = { ...bindings };
        delete bodyBindings[bound];
        return new math.FunctionNode(
          name,
          fn.args.map((a, i) =>
            i === 1
              ? a
              : visit(a, i === 0 ? bodyBindings : bindings, stack, i === 0 ? next : locals),
          ),
        );
      }
    }
    return node.map((child) => visit(child, bindings, stack, locals));
  };
  const expanded = visit(
    math.parse(normalize(expression)),
    {},
    [],
    new Set(['x', 'y', 'z']),
  ).toString();
  safeCompile(expanded);
  return expanded;
}
