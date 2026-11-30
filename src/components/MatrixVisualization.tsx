import { useEffect, useRef, useState } from 'react';
import { Play, Pause, RotateCcw } from 'lucide-react';
import { math } from '../math/engine';
export function MatrixVisualization({ matrix }: { matrix: number[][] }) {
  const canvas = useRef<HTMLCanvasElement>(null),
    [progress, setProgress] = useState(0),
    [playing, setPlaying] = useState(true);
  const n = matrix.length;
  if (![2, 3].includes(n) || matrix.some((r) => r.length !== n)) return null;
  useEffect(() => {
    if (!playing) return;
    let frame = 0,
      previous = performance.now();
    const tick = (now: number) => {
      const dt = (now - previous) / 3000;
      previous = now;
      setProgress((p) => {
        if (p + dt >= 1) {
          setPlaying(false);
          return 1;
        }
        return p + dt;
      });
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing]);
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const ctx = el.getContext('2d')!,
      w = 700,
      h = 360;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#131418';
    ctx.fillRect(0, 0, w, h);
    const transform = (v: number[]) =>
      v.map((_, i) =>
        v.reduce(
          (sum, x, j) => sum + ((i === j ? 1 - progress : 0) + matrix[i][j] * progress) * x,
          0,
        ),
      );
    const max = Math.max(3, ...matrix.flat().map(Math.abs)) * 2,
      scale = Math.min(65, 240 / max);
    const project = (v: number[]) =>
      n === 2
        ? [w / 2 + v[0] * scale, h / 2 - v[1] * scale]
        : [w / 2 + (v[0] - v[1]) * 0.82 * scale, h / 2 - (v[2] - (v[0] + v[1]) * 0.38) * scale];
    const line = (a: number[], b: number[], color: string, width = 1) => {
      const p = project(a),
        q = project(b);
      ctx.beginPath();
      ctx.moveTo(p[0], p[1]);
      ctx.lineTo(q[0], q[1]);
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.stroke();
    };
    for (let i = -4; i <= 4; i++) {
      if (n === 2) {
        line([i, -4], [i, 4], '#25252d');
        line([-4, i], [4, i], '#25252d');
        line(transform([i, -4]), transform([i, 4]), '#8972bc66');
        line(transform([-4, i]), transform([4, i]), '#8972bc66');
      } else {
        for (let j = -2; j <= 2; j++) {
          line(transform([-2, i / 2, j]), transform([2, i / 2, j]), '#554967');
          line(transform([i / 2, -2, j]), transform([i / 2, 2, j]), '#554967');
        }
      }
    }
    const colors = ['#b49afa', '#6bcdbb', '#f2b974'];
    const origin = Array(n).fill(0),
      unit = Array.from({ length: n }, (_, i) =>
        Array.from({ length: n }, (_, j) => Number(i === j)),
      );
    if (n === 2) {
      const points = [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ].map((v) => project(transform(v)));
      ctx.beginPath();
      ctx.moveTo(points[0][0], points[0][1]);
      points.slice(1).forEach((p) => ctx.lineTo(p[0], p[1]));
      ctx.closePath();
      ctx.fillStyle = '#ab8bfa30';
      ctx.fill();
      ctx.strokeStyle = '#b49afa';
      ctx.lineWidth = 2;
      ctx.stroke();
    } else {
      const vertices = Array.from({ length: 8 }, (_, i) => [i & 1, (i >> 1) & 1, (i >> 2) & 1]);
      for (let i = 0; i < 8; i++)
        for (let bit = 0; bit < 3; bit++) {
          const j = i ^ (1 << bit);
          if (i < j) line(transform(vertices[i]), transform(vertices[j]), '#d8c9ff', 2);
        }
    }
    unit.forEach((v, i) => {
      const t = transform(v);
      line(origin, t, colors[i], 3);
      const p = project(t);
      ctx.beginPath();
      ctx.arc(p[0], p[1], 4, 0, Math.PI * 2);
      ctx.fillStyle = colors[i];
      ctx.fill();
      ctx.font = '14px Segoe UI';
      ctx.fillText(
        `Ae${i + 1} = (${t.map((x) => Number(x.toFixed(2))).join('; ')})`,
        p[0] + 10,
        p[1] - 10,
      );
    });
  }, [matrix, progress, n]);
  return (
    <div className="matrix-visualization">
      <canvas
        ref={canvas}
        width="700"
        height="360"
        aria-label="Визуализация линейного преобразования"
      />
      <div className="action-row">
        <button
          onClick={() => {
            if (progress === 1) setProgress(0);
            setPlaying(!playing);
          }}
        >
          {playing ? <Pause size={15} /> : <Play size={15} />}
        </button>
        <button
          onClick={() => {
            setProgress(0);
            setPlaying(true);
          }}
        >
          <RotateCcw size={15} />
        </button>
        <input
          aria-label="Преобразование матрицы"
          type="range"
          min="0"
          max="1"
          step=".001"
          value={progress}
          onChange={(e) => {
            setProgress(Number(e.target.value));
            setPlaying(false);
          }}
        />
      </div>
      <p className="muted">
        A(t) = (1−t)I + tA. {n === 2 ? 'Площадь параллелограмма' : 'Объём параллелепипеда'} при t=1:
        |det A| = {Math.abs(Number(math.det(matrix))).toPrecision(6)}.{' '}
        {n === 3 ? 'Изометрическая проекция XYZ.' : ''}
      </p>
    </div>
  );
}
