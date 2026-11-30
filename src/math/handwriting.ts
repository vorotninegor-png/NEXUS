// Local point-cloud matching. Templates are authored here, not model predictions.
// One symbol per recognition; multi-stroke symbols are allowed. No network or weights.
export type InkPoint = { x: number; y: number };
export type Stroke = InkPoint[];
const paths: Record<string, number[][][]> = {
  '0': [
    [
      [0.5, 0],
      [0.15, 0.1],
      [0, 0.5],
      [0.15, 0.9],
      [0.5, 1],
      [0.85, 0.9],
      [1, 0.5],
      [0.85, 0.1],
      [0.5, 0],
    ],
  ],
  '1': [
    [
      [0.2, 0.25],
      [0.55, 0],
      [0.55, 1],
    ],
    [
      [0.2, 1],
      [0.85, 1],
    ],
  ],
  '2': [
    [
      [0, 0.2],
      [0.25, 0],
      [0.7, 0],
      [1, 0.2],
      [0.9, 0.4],
      [0, 1],
      [1, 1],
    ],
  ],
  '3': [
    [
      [0, 0],
      [1, 0],
      [0.5, 0.45],
      [0.9, 0.55],
      [1, 0.8],
      [0.7, 1],
      [0, 1],
    ],
  ],
  '4': [
    [
      [0.7, 1],
      [0.7, 0],
      [0, 0.7],
      [1, 0.7],
    ],
  ],
  '5': [
    [
      [1, 0],
      [0, 0],
      [0, 0.5],
      [0.65, 0.4],
      [1, 0.6],
      [1, 0.8],
      [0.7, 1],
      [0, 1],
    ],
  ],
  '6': [
    [
      [0.9, 0],
      [0.4, 0.05],
      [0.05, 0.5],
      [0, 0.8],
      [0.3, 1],
      [0.8, 1],
      [1, 0.8],
      [0.9, 0.55],
      [0.5, 0.45],
      [0, 0.65],
    ],
  ],
  '7': [
    [
      [0, 0],
      [1, 0],
      [0.3, 1],
    ],
  ],
  '8': [
    [
      [0.5, 0.5],
      [0.1, 0.3],
      [0.2, 0.05],
      [0.7, 0],
      [1, 0.2],
      [0.7, 0.45],
      [0.2, 0.6],
      [0, 0.8],
      [0.25, 1],
      [0.8, 1],
      [1, 0.75],
      [0.5, 0.5],
    ],
  ],
  '9': [
    [
      [1, 0.45],
      [0.65, 0.55],
      [0.2, 0.5],
      [0, 0.25],
      [0.2, 0],
      [0.8, 0],
      [1, 0.2],
      [0.9, 0.75],
      [0.6, 1],
      [0.15, 1],
    ],
  ],
  '+': [
    [
      [0, 0.5],
      [1, 0.5],
    ],
    [
      [0.5, 0],
      [0.5, 1],
    ],
  ],
  '-': [
    [
      [0, 0.5],
      [1, 0.5],
    ],
  ],
  '*': [
    [
      [0, 0],
      [1, 1],
    ],
    [
      [1, 0],
      [0, 1],
    ],
  ],
  '/': [
    [
      [0, 1],
      [1, 0],
    ],
  ],
  '=': [
    [
      [0, 0.3],
      [1, 0.3],
    ],
    [
      [0, 0.7],
      [1, 0.7],
    ],
  ],
  x: [
    [
      [0, 0],
      [1, 1],
    ],
    [
      [1, 0],
      [0, 1],
    ],
  ],
  y: [
    [
      [0, 0],
      [0.5, 0.5],
      [1, 0],
      [0.5, 0.5],
      [0.2, 1],
    ],
  ],
  '(': [
    [
      [1, 0],
      [0.3, 0.2],
      [0, 0.5],
      [0.3, 0.8],
      [1, 1],
    ],
  ],
  ')': [
    [
      [0, 0],
      [0.7, 0.2],
      [1, 0.5],
      [0.7, 0.8],
      [0, 1],
    ],
  ],
  '.': [
    [
      [0.5, 0.5],
      [0.52, 0.52],
    ],
  ],
};
function cloud(strokes: Stroke[], n = 64) {
  const points = strokes.flat();
  if (points.length < 2) return [];
  const minX = Math.min(...points.map((p) => p.x)),
    maxX = Math.max(...points.map((p) => p.x)),
    minY = Math.min(...points.map((p) => p.y)),
    maxY = Math.max(...points.map((p) => p.y)),
    scale = Math.max(maxX - minX, maxY - minY, 1e-4);
  const samples: InkPoint[] = [];
  const lengths = strokes.map((s) =>
    s.slice(1).reduce((n, p, i) => n + Math.hypot(p.x - s[i].x, p.y - s[i].y), 0),
  );
  const total = lengths.reduce((a, b) => a + b, 0);
  if (total < 0.001) return [];
  strokes.forEach((s, i) => {
    const count = Math.max(2, Math.round((n * lengths[i]) / total));
    for (let k = 0; k < count; k++) {
      const target = (lengths[i] * k) / (count - 1);
      let distance = 0;
      for (let j = 1; j < s.length; j++) {
        const len = Math.hypot(s[j].x - s[j - 1].x, s[j].y - s[j - 1].y);
        if (distance + len >= target || j === s.length - 1) {
          const t = len ? Math.max(0, Math.min(1, (target - distance) / len)) : 0;
          samples.push({
            x: (s[j - 1].x + t * (s[j].x - s[j - 1].x) - minX) / scale,
            y: (s[j - 1].y + t * (s[j].y - s[j - 1].y) - minY) / scale,
          });
          break;
        }
        distance += len;
      }
    }
  });
  const cx = samples.reduce((n, p) => n + p.x, 0) / samples.length,
    cy = samples.reduce((n, p) => n + p.y, 0) / samples.length;
  return samples.map((p) => ({ x: p.x - cx, y: p.y - cy }));
}
const templates = Object.entries(paths).map(([symbol, ps]) => ({
  symbol,
  cloud: cloud(ps.map((s) => s.map(([x, y]) => ({ x, y })))),
  strokes: ps.length,
}));
export function recognize(strokes: Stroke[]) {
  const sample = cloud(strokes);
  if (sample.length < 2) return [];
  const distance = (a: InkPoint[], b: InkPoint[]) =>
    a.reduce((sum, p) => sum + Math.min(...b.map((q) => Math.hypot(p.x - q.x, p.y - q.y))), 0) /
    a.length;
  return templates
    .map((t) => ({
      symbol: t.symbol,
      score:
        (distance(sample, t.cloud) + distance(t.cloud, sample)) / 2 +
        Math.abs(strokes.length - t.strokes) * 0.02,
    }))
    .sort((a, b) => a.score - b.score)
    .slice(0, 4)
    .map((t) => ({ ...t, confidence: Math.max(0, 1 - t.score * 3) }));
}
