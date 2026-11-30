import type { Vec2 } from '../types';
// One-way RMS distance from at most 512 observed points to the computed polyline.
export function approximationError(source: Vec2[], paths: Vec2[][]) {
  const edges = paths.flatMap((path) => path.slice(1).map((p, i) => [path[i], p] as [Vec2, Vec2]));
  if (!source.length || !edges.length) return null;
  const stride = Math.max(1, Math.ceil(source.length / 512)),
    samples = source.filter((_p, i) => i % stride === 0);
  let error = 0;
  for (const p of samples) {
    let nearest = Infinity;
    for (const [a, b] of edges) {
      const dx = b[0] - a[0],
        dy = b[1] - a[1],
        length = dx * dx + dy * dy,
        t = length
          ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / length))
          : 0;
      nearest = Math.min(nearest, (p[0] - a[0] - t * dx) ** 2 + (p[1] - a[1] - t * dy) ** 2);
    }
    error += nearest;
  }
  return Math.sqrt(error / samples.length);
}
