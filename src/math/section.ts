import type { V3 } from './geometry';
export function sliceTriangles(
  positions: ArrayLike<number>,
  indices: ArrayLike<number> | undefined,
  normal: V3,
  offset: number,
): number[] {
  const out: number[] = [];
  const count = indices?.length ?? positions.length / 3;
  for (let i = 0; i + 2 < count; i += 3) {
    const vertices = [0, 1, 2].map((k) => {
      const j = (indices ? indices[i + k] : i + k) * 3;
      return [positions[j], positions[j + 1], positions[j + 2]] as V3;
    });
    const cuts: V3[] = [];
    for (let k = 0; k < 3; k++) {
      const p = vertices[k],
        q = vertices[(k + 1) % 3],
        dp = p[0] * normal[0] + p[1] * normal[1] + p[2] * normal[2] - offset,
        dq = q[0] * normal[0] + q[1] * normal[1] + q[2] * normal[2] - offset;
      if (Math.abs(dp) < 1e-10) cuts.push(p);
      if (dp * dq < 0) {
        const t = dp / (dp - dq);
        cuts.push(p.map((v, j) => v + t * (q[j] - v)) as V3);
      }
    }
    const distinct = cuts.filter(
      (p, i) =>
        !cuts.slice(0, i).some((q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 1e-9),
    );
    if (distinct.length === 2) out.push(...distinct[0], ...distinct[1]);
    else if (distinct.length === 3)
      out.push(
        ...distinct[0],
        ...distinct[1],
        ...distinct[1],
        ...distinct[2],
        ...distinct[2],
        ...distinct[0],
      );
  }
  return out;
}
