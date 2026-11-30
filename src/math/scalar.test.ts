import { expect, it } from 'vitest';
import { calculateScalar } from './scalar';
it('calculates actual complex and fractional values', () => {
  expect(calculateScalar('(2+3i)*(1-i)').value).toBe('5 + i');
  expect(calculateScalar('sqrt(-1)').value).toBe('i');
  expect(calculateScalar('3/4').fraction).toBe('3/4');
  expect(() => calculateScalar('1/0')).toThrow();
});
