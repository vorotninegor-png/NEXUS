import nerdamer from 'nerdamer/all';
import { calculateScalar } from './scalar';
import { describe, explicit, gauss, integrate, math, roots, safeCompile } from './engine';
import { definition, expandUserExpression, prepareEnvironment } from './environment';
import type { MathObject } from '../types';
export interface AnalysisRequest {
  type: string;
  expression: string;
  scope: Record<string, number>;
  a: number;
  b: number;
  order: number;
  matrixA?: number[][];
  matrixB?: number[][];
  operation?: string;
  precision?: number;
  secondExpression?: string;
  objects?: MathObject[];
}
export function runAnalysis(d: AnalysisRequest) {
  let result: unknown;
  if (d.type === 'calculator') return calculateScalar(d.expression, d.precision);
  if (d.type === 'matrix') {
    const a = d.matrixA!,
      b = d.matrixB!;
    if (
      !Array.isArray(a) ||
      !a.length ||
      a.length > 6 ||
      a[0].length > 7 ||
      a.some((r) => r.length !== a[0].length || r.some((v) => !Number.isFinite(v)))
    )
      throw new Error('Матрица: от 1 до 6 строк, до 7 столбцов. Только конечные числа.');
    const op = d.operation;
    let value: unknown,
      steps: string[] = [];
    if (op === 'gauss') {
      const r = gauss(a);
      value = r.matrix;
      steps = r.steps;
      steps.push(
        r.inconsistent
          ? 'Система несовместна'
          : r.rank < a[0].length - 1
            ? 'Свободные переменные: бесконечно много решений'
            : 'Последний столбец содержит решение',
      );
    } else if (op === 'cramer') {
      const size = a.length;
      if (a[0].length !== size + 1)
        throw new Error('Для Крамера нужна расширенная квадратная система [A | b]');
      const coefficients = a.map((r) => r.slice(0, -1)),
        rhs = a.map((r) => r.at(-1)!);
      const determinant = Number(math.det(coefficients));
      if (Math.abs(determinant) < 1e-12)
        throw new Error('Определитель равен нулю: метод Крамера неприменим');
      const solution: number[] = [];
      steps.push(`det A = ${determinant}`);
      for (let col = 0; col < size; col++) {
        const replacement = coefficients.map((r, i) => r.map((x, j) => (j === col ? rhs[i] : x)));
        const det = Number(math.det(replacement));
        solution.push(det / determinant);
        steps.push(
          `det A${col + 1} = ${det}; x${col + 1} = ${det} / ${determinant} = ${det / determinant}`,
        );
      }
      value = solution;
    } else if (op === 'det') value = math.det(a);
    else if (op === 'inverse') value = math.inv(a);
    else if (op === 'transpose') value = math.transpose(a);
    else if (op === 'rank') value = gauss(a.map((r) => [...r, 0])).rank;
    else if (op === 'eigen') {
      const r = math.eigs(a);
      value = { values: r.values, eigenvectors: r.eigenvectors };
    } else if (op === 'add') value = math.add(a, b);
    else if (op === 'multiply') value = math.multiply(a, b);
    else if (op === 'dot') value = math.dot(a.flat(), b.flat());
    else if (op === 'cross') value = math.cross(a.flat(), b.flat());
    else throw new Error('Неизвестная операция');
    result = {
      value,
      steps,
      exact: false,
      snapshots: op === 'gauss' ? gauss(a).snapshots : undefined,
    };
  } else {
    const defined = d.objects?.find((o) => o.expression === d.expression),
      def = defined ? definition(defined) : null;
    const parts = describe(def?.args?.length === 1 ? `y=${def.name}(x)` : d.expression);
    if (parts.kind !== 'explicit') throw new Error('Выберите явную функцию y = f(x)');
    const body = d.objects
      ? expandUserExpression(parts.parts[0], d.objects, d.scope)
      : parts.parts[0];
    safeCompile(body);
    const f = explicit(`y=${body}`, d.scope);
    const substituted = Object.entries(d.scope).reduce(
      (s, [k, v]) => s.replace(new RegExp(`\\b${k}\\b`, 'g'), `(${v})`),
      body,
    );
    if (d.type === 'derivative') {
      let node = math.parse(body);
      for (let i = 0; i < Math.min(6, Math.max(1, d.order)); i++) node = math.derivative(node, 'x');
      result = {
        tex: node.toTex(),
        expression: node.toString(),
        exact: true,
        explanation: `Символьное дифференцирование по x, порядок ${d.order}. Использованы правила суммы, произведения и цепочки. Производная вычислена из дерева выражения.`,
      };
    } else if (d.type === 'integral') {
      const coarse = integrate(f, d.a, d.b, 1024),
        value = integrate(f, d.a, d.b, 2048);
      if (Math.abs(value - coarse) > 1e-5 * (1 + Math.abs(value)))
        throw new Error(
          'Метод не сошёлся: возможен разрыв или недостаточная точность. Измените границы.',
        );
      result = {
        value,
        error: Math.abs(value - coarse) / 15,
        exact: false,
        tex: `\\int_{${d.a}}^{${d.b}} f(x)\\,dx \\approx ${Number(value.toPrecision(9))}`,
        explanation:
          'Составная формула Симпсона, 2048 разбиений. Сравнение с 1024 разбиениями даёт оценку численной погрешности. Для разрывных функций метод может быть неприменим.',
      };
    } else if (d.type === 'areaBetween') {
      if (!d.secondExpression) throw new Error('Выберите вторую явную функцию');
      const g = explicit(
          d.secondExpression,
          d.scope,
          true,
          d.objects ? prepareEnvironment(d.objects, d.scope) : undefined,
        ),
        value = Math.abs(integrate((x) => Math.abs(f(x) - g(x)), d.a, d.b, 4096));
      result = {
        value,
        exact: false,
        tex: `S=\\int_{${d.a}}^{${d.b}}|f(x)-g(x)|\\,dx\\approx ${Number(value.toPrecision(9))}`,
        explanation:
          'Геометрическая площадь между двумя явными функциями. Интегрируется модуль разности, составная формула Симпсона, 4096 разбиений. Нужны конечные непрерывные функции.',
      };
    } else if (d.type === 'numericLimit') {
      const samples = Array.from({ length: 7 }, (_, i) => {
        const h = 10 ** (-i - 1);
        return { h, left: f(d.a - h), right: f(d.a + h) };
      });
      const last = samples.at(-1)!,
        previous = samples.at(-2)!;
      const value = (last.left + last.right) / 2,
        tol = 1e-4 * (1 + Math.abs(value));
      if (
        !Number.isFinite(value) ||
        Math.abs(last.left - last.right) > tol ||
        Math.abs(last.left - previous.left) > tol ||
        Math.abs(last.right - previous.right) > tol
      )
        throw new Error(
          'Двусторонний конечный предел численно не подтверждён. Возможны разрыв, расходимость или численная неустойчивость.',
        );
      result = {
        value,
        exact: false,
        tex: `\\lim_{x\\to ${d.a}} f(x)\\approx ${Number(value.toPrecision(8))}`,
        explanation:
          'Сравнены значения слева и справа на расстояниях 10⁻¹…10⁻⁷. Проверка сходимости численная и не доказывает существование предела.',
        samples,
      };
    } else if (d.type === 'antiderivative') {
      const value = nerdamer(`integrate(${substituted},x)`);
      if (/integrate|integral/.test(value.toString()))
        throw new Error('Символьная первообразная для этого выражения не найдена');
      result = {
        tex: value.toTeX() + ' + C',
        exact: true,
        explanation:
          'Символьная первообразная рассчитана Nerdamer. Произвольная константа C отражает семейство первообразных.',
      };
    } else if (d.type === 'limit') {
      const value = nerdamer(`limit(${substituted},x,${d.a})`);
      if (/limit/.test(value.toString())) throw new Error('Символьный предел не найден');
      result = {
        tex: `\\lim_{x\\to ${d.a}} f(x) = ${value.toTeX()}`,
        exact: true,
        explanation:
          'Символьный предел рассчитан Nerdamer. Односторонние пределы отдельным инструментом пока не поддерживаются.',
      };
    } else if (d.type === 'study') {
      const d1 = math.derivative(body, 'x'),
        d2 = math.derivative(d1, 'x'),
        df = safeCompile(d1.toString()),
        ddf = safeCompile(d2.toString());
      const critical = roots((x) => df.value({ ...d.scope, x }), d.a, d.b);
      result = {
        exact: false,
        derivative: d1.toTex(),
        roots: roots(f, d.a, d.b),
        intervals: [d.a, ...critical, d.b].slice(0, -1).map((left, i) => {
          const right = [...critical, d.b][i],
            sign = df.value({ ...d.scope, x: (left + right) / 2 });
          return {
            a: left,
            b: right,
            type: Math.abs(sign) < 1e-10 ? 'постоянна' : sign > 0 ? 'возрастает' : 'убывает',
          };
        }),
        extrema: critical.map((x) => ({
          x,
          y: f(x),
          type:
            ddf.value({ ...d.scope, x }) > 0
              ? 'минимум'
              : ddf.value({ ...d.scope, x }) < 0
                ? 'максимум'
                : 'стационарная точка',
        })),
        inflections: roots((x) => ddf.value({ ...d.scope, x }), d.a, d.b),
        explanation: `Численный поиск со сменой знака на [${d.a}; ${d.b}]. Может пропускать кратные корни и тесно расположенные точки. Тип экстремума проверен второй производной.`,
      };
    } else if (d.type === 'taylor') {
      const terms: string[] = [];
      let node = math.parse(body),
        factorial = 1;
      for (let i = 0; i <= Math.min(8, d.order); i++) {
        if (i) factorial *= i;
        const coefficient = safeCompile(node.toString()).value({ ...d.scope, x: d.a }) / factorial;
        if (!Number.isFinite(coefficient))
          throw new Error('Производная не определена в центре разложения');
        terms.push(`(${coefficient})*(x-(${d.a}))^${i}`);
        node = math.derivative(node, 'x');
      }
      const expr = terms.join('+');
      result = {
        expression: expr,
        tex: math.parse(expr).toTex(),
        exact: false,
        explanation: `Полином Тейлора порядка ${d.order} в точке ${d.a}. Производные символьные; коэффициенты рассчитаны в арифметике с плавающей точкой.`,
      };
    } else if (d.type === 'volume') {
      const value = Math.abs(integrate((x) => Math.PI * f(x) ** 2, d.a, d.b));
      result = {
        value,
        exact: false,
        tex: `V=\\pi\\int_{${d.a}}^{${d.b}} f(x)^2\\,dx\\approx ${Number(value.toPrecision(9))}`,
        explanation:
          'Объём вращения вокруг оси X, метод дисков. Численная формула Симпсона; предполагается конечная непрерывная функция.',
      };
    } else throw new Error('Неизвестный анализ');
  }
  return result;
}
