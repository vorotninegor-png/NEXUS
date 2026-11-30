import { it, expect } from 'vitest';
import { buildUnifiedMesh, DEFAULT_SPATIAL, placePoint } from './spatial';
import { graphObject } from './universal';
import { prepareEnvironment } from './environment';
import type { MathObject } from '../types';
const o = (expression: string): MathObject => ({
  id: 'p',
  name: 'p',
  expression,
  color: '#ab8bfa',
  opacity: 1,
  width: 2,
  visible: true,
});
it('embeds the same parabola in XY without changing expression or ID', () => {
  const p = o('y=x^2'),
    env = prepareEnvironment([p], {}),
    mesh = buildUnifiedMesh(p, [p], {}, 'low', env, undefined, graphObject);
  expect(mesh.id).toBe(p.id);
  expect(mesh.lines?.length).toBeGreaterThan(0);
  for (const line of mesh.lines || [])
    for (let i = 0; i < line.length; i += 3) {
      expect(line[i + 2]).toBe(0);
      expect(line[i + 1]).toBeCloseTo(line[i] ** 2, 6);
    }
  expect(p.expression).toBe('y=x^2');
});
it('supports selected and arbitrary planes', () => {
  expect(placePoint([2, 3], { ...DEFAULT_SPATIAL, plane: 'xz' })).toEqual([2, 0, 3]);
  const p = placePoint([1, 2], { ...DEFAULT_SPATIAL, plane: 'custom', normal: [1, 1, 1] });
  expect(p.reduce((a, b) => a + b, 0)).toBeCloseTo(0);
});
it('extrudes and revolves compatible curves without deleting their source', () => {
  const source = o('x^2+y^2=4');
  for (const operation of ['extrude', 'revolve'] as const) {
    const derived = {
      ...o(source.expression),
      id: 'copy',
      spatial: {
        ...DEFAULT_SPATIAL,
        sourceId: source.id,
        sourceExpression: source.expression,
        operation,
        solid: operation === 'extrude',
      },
    };
    const all = [source, derived],
      mesh = buildUnifiedMesh(
        derived,
        all,
        {},
        'low',
        prepareEnvironment(all, {}),
        undefined,
        graphObject,
      );
    expect(mesh.error).toBeUndefined();
    expect(mesh.positions.length).toBeGreaterThan(100);
    expect(source.expression).toBe('x^2+y^2=4');
  }
});
it('creates a surface from the source function and a rule', () => {
  const source = o('y=x^2 {x>0}'),
    derived = {
      ...source,
      id: 'surface',
      spatial: {
        ...DEFAULT_SPATIAL,
        sourceId: 'p',
        operation: 'surface' as const,
        rule: 's+sin(y)',
      },
    };
  const all = [source, derived],
    mesh = buildUnifiedMesh(
      derived,
      all,
      {},
      'low',
      prepareEnvironment(all, {}),
      undefined,
      graphObject,
    );
  expect(mesh.error).toBeUndefined();
  for (let i = 0; i < mesh.positions.length; i += 3) {
    const [x, y, z] = mesh.positions.slice(i, i + 3);
    expect(x).toBeGreaterThan(0);
    expect(z).toBeCloseTo(x * x + Math.sin(y), 6);
  }
});
