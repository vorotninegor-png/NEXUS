import { expect, it } from 'vitest';
import { runAnalysis, type AnalysisRequest } from './analysis';
const request = (type: string, patch: Partial<AnalysisRequest> = {}) => ({
  type,
  expression: 'y=x^2',
  scope: {},
  a: 0,
  b: 3,
  order: 1,
  ...patch,
});
it('differentiates, integrates and expands from actual symbolic expressions', () => {
  expect(runAnalysis(request('derivative'))).toMatchObject({ expression: '2 * x', exact: true });
  expect(runAnalysis(request('integral'))).toMatchObject({ value: 9, exact: false });
  expect(runAnalysis(request('antiderivative'))).toMatchObject({ exact: true });
  expect(runAnalysis(request('taylor', { expression: 'y=exp(x)', a: 0, order: 3 }))).toMatchObject({
    exact: false,
  });
});
it('differentiates nested user functions and their declared constants', () => {
  const objects = ['a=3', 'f(t)=a*t^2', 'g(u)=f(u)+sin(u)'].map((expression, i) => ({
    id: String(i),
    name: 'Функция',
    expression,
    color: '#ab8bfa',
    visible: true,
    opacity: 1,
    width: 2,
  }));
  const result = runAnalysis(request('derivative', { expression: 'y=g(x)', objects })) as {
    expression: string;
  };
  expect(result.expression).toContain('6');
  const integral = runAnalysis(
    request('integral', { expression: 'y=f(x)', a: 0, b: 1, objects }),
  ) as { value: number };
  expect(integral.value).toBeCloseTo(1, 8);
});
it('computes symbolic and numerical limits', () => {
  expect(runAnalysis(request('limit', { expression: 'y=sin(x)/x' }))).toMatchObject({
    exact: true,
  });
  expect(runAnalysis(request('numericLimit', { expression: 'y=sin(x)/x' }))).toMatchObject({
    value: expect.closeTo(1, 6),
  });
  expect(() => runAnalysis(request('numericLimit', { expression: 'y=1/x' }))).toThrow();
});
it('computes geometric area between functions and revolution volume', () => {
  expect(
    runAnalysis(request('areaBetween', { expression: 'y=x', secondExpression: 'y=0', a: 0, b: 2 })),
  ).toMatchObject({ value: expect.closeTo(2, 7) });
  expect(runAnalysis(request('volume', { expression: 'y=1', a: 2, b: 0 }))).toMatchObject({
    value: expect.closeTo(2 * Math.PI, 7),
  });
});
it('returns actual Cramer calculations and Gaussian intermediate matrices', () => {
  expect(
    runAnalysis(
      request('matrix', {
        operation: 'cramer',
        matrixA: [
          [2, 1, 5],
          [1, 3, 5],
        ],
        matrixB: [],
      }),
    ),
  ).toMatchObject({ value: [2, 1] });
  const r = runAnalysis(
    request('matrix', {
      operation: 'gauss',
      matrixA: [
        [2, 1, 5],
        [1, 3, 5],
      ],
      matrixB: [],
    }),
  ) as { snapshots: number[][][] };
  expect(r.snapshots[0]).toEqual([
    [2, 1, 5],
    [1, 3, 5],
  ]);
  expect(r.snapshots.at(-1)?.[0][2]).toBeCloseTo(2);
});
