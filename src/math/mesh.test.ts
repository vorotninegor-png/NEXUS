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
for (const expression of ['z=x^2+y^2', 'x^2+y^2+z^2=25', 'z=sin(x)cos(y)'])
  it(`required spatial expression: ${expression}`, () => {
    const mesh = buildMesh(o(expression), {}, 'low');
    expect(mesh.error).toBeUndefined();
    expect(mesh.positions.length).toBeGreaterThan(100);
    expect(mesh.positions.every(Number.isFinite)).toBe(true);
  });
it('respects 3D domain restrictions and rejects false implicit poles', () => {
  const mesh = buildMesh({ ...o('z=x+y {x>0 and y<0}'), domain: 'z<1' }, {}, 'low');
  expect(mesh.error).toBeUndefined();
  for (let i = 0; i < mesh.positions.length; i += 3) {
    expect(mesh.positions[i]).toBeGreaterThanOrEqual(0);
    expect(mesh.positions[i + 1]).toBeLessThanOrEqual(0);
    expect(mesh.positions[i + 2]).toBeLessThanOrEqual(1.001);
  }
  const pole = buildMesh(o('1/(x-.013)=0'), {}, 'low');
  expect(pole.positions.length).toBe(0);
});
