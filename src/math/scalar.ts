import { all, create } from 'mathjs';
import { safeCompile } from './engine';
const scalarMath = create(all, { number: 'number', predictable: false });
export function calculateScalar(expression: string, precision = 10) {
  const checked = safeCompile(expression);
  const result = scalarMath.parse(checked.node.toString()).compile().evaluate();
  const digits = Math.max(2, Math.min(14, precision));
  if (typeof result === 'number' && !Number.isFinite(result))
    throw new Error('Результат не является конечным числом');
  if (scalarMath.isComplex(result) && (!Number.isFinite(result.re) || !Number.isFinite(result.im)))
    throw new Error('Комплексный результат не является конечным');
  const value = scalarMath.format(result, { precision: digits });
  let fraction: string | undefined;
  if (typeof result === 'number') {
    try {
      fraction = scalarMath.fraction(result).toFraction();
    } catch {
      /* A fraction is not available for this scalar. */
    }
  }
  return {
    value,
    fraction,
    exact: false,
    explanation:
      'Численное вычисление с плавающей точкой. Дробь — рациональное представление численного результата, а не доказательство точности.',
  };
}
