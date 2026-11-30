import { describe, it, expect } from 'vitest';
import {
  describe as classify,
  explicit,
  gauss,
  integrate,
  normalize,
  plotObject,
  roots,
  safeCompile,
  unknownParameters,
} from './engine';
import type { MathObject } from '../types';
const obj = (expression: string): MathObject => ({
  id: 'test',
  expression,
  name: 'test',
  color: '#ab8bfa',
  visible: true,
  width: 2,
  opacity: 1,
});
const view = { x: 0, y: 0, scale: 60, ratio: 1 };
describe('safe expression engine', () => {
  it('normalizes unicode and LaTeX fractions', () => {
    expect(normalize('y = x² − \\frac{1}{2}')).toBe('y = x^2 - ((1)/(2))');
    expect(safeCompile('\\sqrt{9}').value()).toBe(3);
  });
  it('calculates functions and parameters', () => {
    expect(explicit('y = a*x^2 + b*x + c', { a: 2, b: -3, c: 1 })(2)).toBe(3);
    expect(safeCompile('sin(pi/2)').value()).toBeCloseTo(1);
  });
  it('accepts familiar coefficients and changes only trigonometric arguments in degree mode', () => {
    expect(explicit('y=ax²+bx+c', { a: 2, b: 3, c: 1 })(2)).toBe(15);
    expect(explicit('y=x^2', {}, false)(2)).toBe(4);
    expect(explicit('y=sin(x)+x', {}, false)(90)).toBeCloseTo(91);
  });
  it('rejects programming statements and forbidden calls', () => {
    for (const e of [
      'a=2',
      'import("fs")',
      'x[1]',
      '[1,2]',
      'factorial(100000)',
      '2^100000',
      'constructor(1)',
    ])
      expect(() => safeCompile(e)).toThrow();
  });
  it('contains invalid/non-real results', () => {
    expect(Number.isNaN(safeCompile('1/x').value({ x: 0 }))).toBe(true);
    expect(Number.isNaN(safeCompile('sqrt(-1)').value())).toBe(true);
    expect(Number.isNaN(safeCompile('10^999').value())).toBe(true);
    expect(safeCompile('1e-100').value()).toBe(1e-100);
  });
  it('finds unknown coefficients', () =>
    expect(unknownParameters([obj('y = a*x^2 + b*x+c')])).toEqual(['a', 'b', 'c']));
  it('classifies actual supported objects', () => {
    expect(classify('(1,2)').kind).toBe('point');
    expect(classify('x^2+y^2=9').kind).toBe('implicit');
    expect(classify('y < x').kind).toBe('inequality');
    expect(classify('param(cos(t),sin(t),0,2pi)').kind).toBe('param');
  });
});
describe('numerical analysis', () => {
  it('integrates polynomials precisely', () =>
    expect(integrate((x) => x * x, 0, 3)).toBeCloseTo(9, 10));
  it('keeps integration orientation', () => expect(integrate((x) => x, 2, 0)).toBeCloseTo(-2, 10));
  it('rejects an integral through a sampled singularity', () =>
    expect(() => integrate((x) => 1 / x, -1, 1)).toThrow());
  it('calculates roots and intersections', () => {
    expect(roots((x) => x * x - 4, -3, 3)).toEqual(
      expect.arrayContaining([expect.closeTo(-2, 6), expect.closeTo(2, 6)]),
    );
    expect(roots((x) => x * x - x, -2, 2)).toEqual(
      expect.arrayContaining([expect.closeTo(0, 6), expect.closeTo(1, 6)]),
    );
  });
  it('does not report a pole as a root', () => expect(roots((x) => 1 / x, -2, 2)).toHaveLength(0));
  it('solves a linear system by pivoted Gauss-Jordan', () => {
    const r = gauss([
      [2, 1, 5],
      [1, 3, 5],
    ]);
    expect(r.matrix[0][2]).toBeCloseTo(2);
    expect(r.matrix[1][2]).toBeCloseTo(1);
    expect(r.steps.length).toBeGreaterThan(0);
  });
  it('detects an inconsistent system', () =>
    expect(
      gauss([
        [1, 1, 2],
        [2, 2, 5],
      ]).inconsistent,
    ).toBe(true));
  it('uses scaled pivots for small and large coefficients', () => {
    const tiny = gauss([
      [2e-15, 1e-15, 5e-15],
      [1e-15, 3e-15, 5e-15],
    ]);
    expect(tiny.matrix[0][2]).toBeCloseTo(2);
    expect(tiny.matrix[1][2]).toBeCloseTo(1);
    expect(
      gauss([
        [1e20, 0, 1e20],
        [0, 1, 2],
      ]).rank,
    ).toBe(2);
    expect(tiny.snapshots.length).toBe(tiny.steps.length + 1);
  });
});
describe('adaptive plotting', () => {
  it('never joins across 1/x discontinuity', () => {
    const result = plotObject(obj('y=1/x'), view, 800, 600, {});
    expect(result.error).toBeUndefined();
    expect(result.segments.length).toBeGreaterThanOrEqual(2);
    for (const seg of result.segments) {
      const xs = seg.map((p) => p[0]);
      expect(Math.min(...xs) < 0 && Math.max(...xs) > 0).toBe(false);
    }
  });
  it('samples a sine and responds to changed coefficients', () => {
    const a = plotObject(obj('y=a*sin(x)'), view, 800, 600, { a: 1 }),
      b = plotObject(obj('y=a*sin(x)'), view, 800, 600, { a: 2 });
    expect(a.segments.length).toBeGreaterThan(0);
    expect(Math.max(...b.segments.flat().map((p) => p[1]))).toBeCloseTo(2, 2);
  });
  it('builds an actual circle contour', () => {
    const p = plotObject(obj('x^2+y^2=9'), view, 800, 600, {});
    expect(p.segments.length).toBeGreaterThan(20);
    p.segments.flat().forEach(([x, y]) => expect(Math.abs(x * x + y * y - 9)).toBeLessThan(0.05));
  });
  it('fills inequalities and handles malformed input', () => {
    expect(plotObject(obj('y<x'), view, 800, 600, {}).fill?.length).toBeGreaterThan(0);
    expect(plotObject(obj('y=sin('), view, 800, 600, {}).error).toBeTruthy();
  });
  it('plots polar and parametric curves', () => {
    for (const expression of ['r=2*cos(3*theta)', 'param(cos(t),sin(t),0,2pi)'])
      expect(plotObject(obj(expression), view, 800, 600, {}).segments.length).toBeGreaterThan(0);
  });
  it('calculates point coordinates instead of fixtures', () => {
    expect(plotObject(obj('(a,2*a)'), view, 800, 600, { a: 3 }).points).toEqual([[3, 6]]);
  });
});
