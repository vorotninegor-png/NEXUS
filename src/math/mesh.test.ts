import { expect, it } from 'vitest';
import { buildMesh } from './mesh';
import type { MathObject } from '../types';
const o = (expression: string): MathObject => ({
  id: 'mesh',
  name: 'test',
  expression,
  color: '#ab8bfa',
  opacity: 1,
  width: 2,
  visible: true,
});
it('builds explicit surfaces from evaluated coordinates', () => {
  const m = buildMesh(o('z=x+2*y'), {}, 'low');
  expect(m.error).toBeUndefined();
  expect(m.positions.length).toBeGreaterThan(100);
  for (let i = 0; i < m.positions.length; i += 3)
    expect(m.positions[i + 2]).toBeCloseTo(m.positions[i] + 2 * m.positions[i + 1]);
});
it('builds the sphere isosurface with bounded discretization error', () => {
  const m = buildMesh(o('x^2+y^2+z^2=9'), {}, 'low');
  expect(m.error).toBeUndefined();
  for (let i = 0; i < m.positions.length; i += 3) {
    const [x, y, z] = m.positions.slice(i, i + 3);
    expect(Math.abs(x * x + y * y + z * z - 9)).toBeLessThan(0.23);
  }
});
it('builds a real surface of revolution', () => {
  const m = buildMesh(o('revolve(2,0,3)'), {}, 'low');
  expect(m.error).toBeUndefined();
  for (let i = 0; i < m.positions.length; i += 3) {
    const [x, y, z] = m.positions.slice(i, i + 3);
    expect(Math.hypot(x, y)).toBeCloseTo(2);
    expect(z).toBeGreaterThanOrEqual(0);
    expect(z).toBeLessThanOrEqual(3);
  }
});
it('respects parameter-surface bounds and rejects invalid expressions', () => {
  expect(buildMesh(o('surface(u,v,u*v,-1,1,-2,2)'), {}, 'low').error).toBeUndefined();
  expect(buildMesh(o('z=import(2)'), {}, 'low').error).toBeTruthy();
});
