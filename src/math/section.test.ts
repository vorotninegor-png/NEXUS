import { expect, it } from 'vitest';
import { sliceTriangles } from './section';
it('cuts triangles with horizontal and rotated planes', () => {
  const tri = [-1, -1, -1, 1, -1, 1, 0, 1, 1];
  for (const [normal, d] of [
    [[0, 0, 1], 0],
    [[1, 0, 1], 0.2],
  ] as [[number, number, number], number][]) {
    const out = sliceTriangles(tri, undefined, normal, d);
    expect(out).toHaveLength(6);
    for (let i = 0; i < out.length; i += 3)
      expect(normal[0] * out[i] + normal[1] * out[i + 1] + normal[2] * out[i + 2]).toBeCloseTo(
        d,
        8,
      );
  }
});
