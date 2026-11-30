import { expect, it } from 'vitest';
import {
  conic,
  distancePointLine,
  distancePointPlane,
  angle3,
  linePlane,
  planePlane,
} from './geometry';
it('recognizes shifted circles, ellipses and hyperbolas', () => {
  expect(conic('(x-2)^2+(y+1)^2=9')?.name).toBe('Окружность');
  expect(
    Math.abs(conic('x^2/9+y^2/4=1')!.features.find((f) => f.key === 'foci')!.points![0][0]),
  ).toBeCloseTo(Math.sqrt(5));
  expect(conic('x^2/9-y^2/4=1')?.name).toBe('Гипербола');
});
it('finds a parabola focus and rejects nonquadratic expressions', () => {
  const p = conic('y=x^2');
  expect(p?.name).toBe('Парабола');
  expect(p?.features.find((f) => f.key === 'focus')?.points?.[0][1]).toBeCloseTo(0.25);
  expect(conic('y=sin(x)')).toBeNull();
});
it('calculates 3D distances and angles', () => {
  expect(distancePointLine([1, 1, 0], [0, 0, 0], [1, 0, 0])).toBe(1);
  expect(distancePointPlane([0, 0, 3], [0, 0, 1], -1)).toBe(2);
  expect(angle3([1, 0, 0], [0, 1, 0])).toBe(90);
  expect(() => angle3([0, 0, 0], [1, 0, 0])).toThrow();
});
it('computes actual line-plane and plane-plane intersections', () => {
  expect(linePlane([0, 0, 0], [1, 2, 3], [0, 0, 1], -6)).toEqual([2, 4, 6]);
  const pp = planePlane([1, 0, 0], -2, [0, 1, 0], -3);
  expect(pp.point[0]).toBeCloseTo(2);
  expect(pp.point[1]).toBeCloseTo(3);
  expect(pp.point[2]).toBeCloseTo(0);
  expect(pp.direction).toEqual([0, 0, 1]);
});
