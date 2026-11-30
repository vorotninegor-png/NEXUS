import { useEffect, useRef, useState } from 'react';
import { Eraser, Undo2, Trash2, Check, ScanLine } from 'lucide-react';
import { recognize, type Stroke } from '../math/handwriting';
import { MathText } from './MathText';
export function Handwriting({ onInsert }: { onInsert: (text: string) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null),
    [strokes, setStrokes] = useState<Stroke[]>([]),
    [erase, setErase] = useState(false),
    [result, setResult] = useState<ReturnType<typeof recognize>>([]),
    [formula, setFormula] = useState(''),
    current = useRef<Stroke>([]),
    [drawing, setDrawing] = useState(false);
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const ctx = el.getContext('2d')!;
    ctx.clearRect(0, 0, el.width, el.height);
    ctx.strokeStyle = '#b49aff';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    [...strokes, ...(drawing ? [current.current] : [])].forEach((s) => {
      if (!s.length) return;
      ctx.beginPath();
      ctx.moveTo(s[0].x, s[0].y);
      s.slice(1).forEach((p) => ctx.lineTo(p.x, p.y));
      ctx.stroke();
    });
  }, [strokes, drawing]);
  return (
    <div className="ink-workspace">
      <div className="notice">
        <ScanLine size={19} />
        <p>
          Локальное распознавание отдельных символов: цифры, x, y, +, −, ×, /, = и скобки. Пишите{' '}
          <b>один символ</b>, выберите вариант и продолжайте. Дроби, интегралы и структура сложных
          формул пока не распознаются.
        </p>
      </div>
      <div className="ink-toolbar">
        <button className={erase ? 'active' : ''} onClick={() => setErase(!erase)}>
          <Eraser size={16} />
          Ластик
        </button>
        <button onClick={() => setStrokes((s) => s.slice(0, -1))}>
          <Undo2 size={16} />
          Отменить штрих
        </button>
        <button
          onClick={() => {
            setStrokes([]);
            setResult([]);
          }}
        >
          <Trash2 size={16} />
          Очистить
        </button>
      </div>
      <canvas
        ref={canvas}
        width={700}
        height={240}
        className="ink-canvas"
        aria-label="Поле рукописного ввода"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          const r = e.currentTarget.getBoundingClientRect(),
            p = {
              x: ((e.clientX - r.left) * 700) / r.width,
              y: ((e.clientY - r.top) * 240) / r.height,
            };
          if (erase) {
            setStrokes((s) =>
              s.filter((stroke) => !stroke.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 25)),
            );
            return;
          }
          current.current = [p];
          setDrawing(true);
        }}
        onPointerMove={(e) => {
          if (!drawing) return;
          const r = e.currentTarget.getBoundingClientRect();
          current.current.push({
            x: ((e.clientX - r.left) * 700) / r.width,
            y: ((e.clientY - r.top) * 240) / r.height,
          });
          const ctx = e.currentTarget.getContext('2d')!,
            s = current.current;
          if (s.length > 1) {
            ctx.beginPath();
            ctx.moveTo(s.at(-2)!.x, s.at(-2)!.y);
            ctx.lineTo(s.at(-1)!.x, s.at(-1)!.y);
            ctx.stroke();
          }
        }}
        onPointerUp={() => {
          if (drawing) {
            setStrokes((s) => [...s, current.current]);
            setDrawing(false);
          }
        }}
      />
      <div className="ink-results">
        <button
          className="primary"
          disabled={!strokes.length}
          onClick={() => setResult(recognize(strokes))}
        >
          <ScanLine size={16} />
          Распознать символ
        </button>
        {result.map((r, i) => (
          <button
            key={r.symbol}
            onClick={() => {
              setFormula((f) => f + r.symbol);
              setStrokes([]);
              setResult([]);
            }}
            className={i === 0 ? 'candidate best' : 'candidate'}
          >
            <MathText text={r.symbol} />
            <small>
              {r.confidence < 0.4
                ? 'низкое сходство'
                : r.confidence < 0.7
                  ? 'возможный вариант'
                  : 'близкий вариант'}
            </small>
          </button>
        ))}
      </div>
      <label className="field">
        Собранное выражение · можно исправить
        <input
          value={formula}
          onChange={(e) => setFormula(e.target.value)}
          placeholder="Например: y=x^2"
        />
      </label>
      <div className="ink-preview">
        <MathText text={formula || 'y = x^2'} />
        <button className="primary" disabled={!formula.trim()} onClick={() => onInsert(formula)}>
          <Check size={16} />
          Добавить на график
        </button>
      </div>
    </div>
  );
}
