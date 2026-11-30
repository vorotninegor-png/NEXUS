import { expect, it, describe as suite } from 'vitest';
import {
  computeGraphs,
  graphObject,
  splitRestriction,
  bezierPoint,
  splinePoint,
} from './universal';
import { safeCompile } from './engine';
import { prepareEnvironment } from './environment';
import type { MathObject } from '../types';
const object = (expression: string, id = expression): MathObject => ({
  id,
  name: id,
  expression,
  visible: true,
  color: '#ab8bfa',
  opacity: 1,
  width: 2,
});
const view = { x: 0, y: 0, scale: 50, ratio: 1 };
suite('Universal scalar expressions', () => {
  for (const [expression, value] of [
    ['√x', 2],
    ['|x|', 4],
    ['diff(x^3,x)', 48],
    ['sum(k*x,k,1,3)', 24],
    ['prod(k,k,1,4)', 24],
    ['integral(t*x,t,0,1)', 2],
    ['sum(sum(x*k*j,j,1,2),k,1,2)', 36],
  ] as const)
    it(expression, () => expect(safeCompile(expression).value({ x: 4 })).toBeCloseTo(value, 6));
  it('keeps security restrictions in nested operators', () => {
    expect(() => safeCompile('sum(import(1),k,1,3)')).toThrow();
    expect(() => safeCompile('sum(k,k,1,10000)').value()).toThrow();
  });
});
suite('Graph engine requested expressions', () => {
  for (const expression of [
    'y=x',
    'y=x²',
    'y=1/x',
    'y=sin(x)',
    'y=tan(x)',
    'y=ln(x)',
    'y=√x',
    'y=|x|',
    'x²+y²=25',
    'x²/9+y²/4=1',
    'x²-y²=1',
    'x=sin(y)',
    'param(cos(t),sin(t),0,2pi)',
    'y=x<0?-x:x^2',
    'y=sin(cos(exp(-x^2)))',
    'y=diff(sin(x),x)',
    'y=integral(t,t,0,x)',
    'y=sum(sin(k*x)/k,k,1,8)',
  ])
    it(expression, () => {
      const plot = computeGraphs([object(expression)], view, 800, 600, {});
      expect(plot[0].error).toBeUndefined();
      expect(plot[0].segments.length).toBeGreaterThan(0);
    });
  it('uses declared variables and functions with dependencies', () => {
    const objects = [object('gain=2'), object('wave(t)=gain*sin(t)'), object('y=wave(x)')];
    const result = computeGraphs(objects, view, 800, 600, {});
    expect(result[0].structure).toBe('definition');
    expect(result[2].error).toBeUndefined();
    expect(Math.max(...result[2].segments.flat().map((p) => p[1]))).toBeCloseTo(2, 2);
  });
  it('rejects cyclic definitions', () => {
    const env = prepareEnvironment([object('a=b+1'), object('b=a+1')], {});
    expect(Object.keys(env.errors).length).toBeGreaterThan(0);
  });
  it('clips domains without drawing false branches', () => {
    const plot = computeGraphs([object('y=x^2 {-2<x<2}')], view, 800, 600, {})[0];
    expect(plot.error).toBeUndefined();
    plot.segments.flat().forEach((p) => expect(Math.abs(p[0])).toBeLessThan(2.001));
    expect(splitRestriction('y=sin(x){x>0}').domain).toContain('x>0');
  });
  it('solves actual systems and draws intersection regions', () => {
    const p = computeGraphs([object('system(y=x^2,y=1)')], view, 800, 600, {})[0];
    expect(p.error).toBeUndefined();
    expect(p.points?.length).toBe(2);
    expect(
      computeGraphs([object('system(y>x,y<2)')], view, 800, 600, {})[0].fill?.length,
    ).toBeGreaterThan(0);
  });
  it('supports tables, Bezier, splines, fields and fractals', () => {
    for (const e of [
      'table((0,0),(1,2))',
      'bezier((0,0),(1,2),(2,0))',
      'spline((0,0),(1,2),(3,1))',
      'field(-y,x)',
      'mandelbrot(30)',
    ]) {
      const p = computeGraphs([object(e)], view, 320, 240, {})[0];
      expect(p.error, e).toBeUndefined();
      expect(p.segments.length + (p.points?.length || 0) + (p.raster ? 1 : 0), e).toBeGreaterThan(
        0,
      );
    }
  });
  it('interpolates editable control points mathematically', () => {
    expect(
      bezierPoint(
        [
          [0, 0],
          [1, 2],
          [2, 0],
        ],
        0.5,
      ),
    ).toEqual([1, 1]);
    expect(
      splinePoint(
        [
          [0, 0],
          [1, 2],
          [3, 1],
        ],
        1,
      ),
    ).toEqual([1, 2]);
  });
  it('returns helpful pending errors and preserves project IDs', () => {
    const o = object('y=sin(');
    const plot = graphObject(o, view, 800, 600, prepareEnvironment([o], {}));
    expect(plot.id).toBe(o.id);
    expect(plot.pending).toBe(true);
    expect(plot.error).toBeTruthy();
  });
  it('does not mistake an implicit pole for an independent curve', () => {
    const o = object('1/(x-.013)=0'),
      p = graphObject(o, view, 800, 600, prepareEnvironment([o], {}));
    expect(p.error).toBeUndefined();
    expect(p.segments).toHaveLength(0);
  });
  it('clips Bezier and table geometry by domain constraints', () => {
    const o = { ...object('bezier((-2,-2),(0,3),(2,-1))'), domain: 'x>0' },
      p = graphObject(o, view, 800, 600, prepareEnvironment([o], {}));
    expect(p.error).toBeUndefined();
    expect(p.segments.flat().every((p) => p[0] > -1e-4)).toBe(true);
    expect(p.segments.length).toBeGreaterThan(0);
  });
});
