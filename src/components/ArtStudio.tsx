import { useEffect, useRef, useState } from 'react';
import { Eraser, Undo2, Trash2, Upload, PenLine } from 'lucide-react';
import type { FittedCurve, FitOptions } from '../math/fit';
import type { ImageOptions } from '../math/image-contours';
import type { MathObject, PlotData, Vec2 } from '../types';
import { decodeLocalImage } from '../lib/local-image';
import { ArtPreview } from './ArtGallery';
const DEFAULT_OPTIONS: FitOptions & ImageOptions = {
  detail: 60,
  method: 'auto',
  threshold: 180,
  noise: 1,
  mode: 'balanced',
  colors: false,
  fill: false,
};
export function ArtStudio({ onAccept }: { onAccept: (curves: FittedCurve[]) => void }) {
  const [mode, setMode] = useState<'draw' | 'image'>('draw'),
    [strokes, setStrokes] = useState<Vec2[][]>([]),
    [eraser, setEraser] = useState(false),
    [options, setOptions] = useState(DEFAULT_OPTIONS),
    [image, setImage] = useState<Awaited<ReturnType<typeof decodeLocalImage>> | null>(null),
    [curves, setCurves] = useState<FittedCurve[]>([]),
    [plots, setPlots] = useState<PlotData[]>([]),
    [previewScale, setPreviewScale] = useState(90),
    [busy, setBusy] = useState(false),
    [progress, setProgress] = useState(0),
    [error, setError] = useState(''),
    [warning, setWarning] = useState(''),
    [stale, setStale] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null),
    file = useRef<HTMLInputElement>(null),
    worker = useRef<Worker | null>(null),
    request = useRef(0),
    guard = useRef<ReturnType<typeof setTimeout> | null>(null),
    draft = useRef<Vec2[] | null>(null),
    live = useRef(strokes);
  live.current = strokes;
  const invalidate = () => {
    setStale(true);
    setError('');
  };
  const stop = () => {
    worker.current?.terminate();
    worker.current = null;
    if (guard.current) clearTimeout(guard.current);
    ++request.current;
    setBusy(false);
  };
  useEffect(
    () => () => {
      worker.current?.terminate();
      if (guard.current) clearTimeout(guard.current);
    },
    [],
  );
  function run(preview = false) {
    stop();
    const w = new Worker(new URL('../math/art.worker.ts', import.meta.url), { type: 'module' }),
      id = ++request.current;
    worker.current = w;
    setBusy(true);
    setProgress(0);
    setError('');
    setWarning('');
    w.onmessage = (e) => {
      const d = e.data;
      if (d.request !== id) return;
      if (d.phase === 'progress') {
        setProgress(d.total ? d.done / d.total : 0);
        return;
      }
      if (guard.current) clearTimeout(guard.current);
      setBusy(false);
      if (d.error) {
        setError(d.error);
        return;
      }
      setCurves(d.curves);
      setPlots(d.plots);
      setPreviewScale(d.previewScale || 90);
      setWarning(d.warning || '');
      setStale(false);
      if (!d.curves.length)
        setError('Контуры не найдены. Измените порог или нарисуйте более длинный штрих.');
    };
    w.onerror = () => {
      setBusy(false);
      setError('Не удалось запустить локальный обработчик. Перезагрузите приложение.');
    };
    guard.current = setTimeout(() => {
      stop();
      setError('Расчёт остановлен через 15 секунд. Уменьшите детализацию.');
    }, 15000);
    w.postMessage({
      request: id,
      type: preview ? 'preview' : mode === 'draw' ? 'strokes' : 'image',
      curves,
      strokes,
      options,
      ...(image ? { pixels: image.pixels, width: image.width, height: image.height } : {}),
    });
  }
  function paint() {
    const c = canvas.current;
    if (!c) return;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, 700, 440);
    ctx.fillStyle = '#131418';
    ctx.fillRect(0, 0, 700, 440);
    ctx.strokeStyle = '#27262f';
    ctx.lineWidth = 1;
    for (let x = 35; x < 700; x += 45) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 440);
      ctx.stroke();
    }
    for (let y = 40; y < 440; y += 45) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(700, y);
      ctx.stroke();
    }
    ctx.strokeStyle = '#c4acf9';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const stroke of [...live.current, ...(draft.current ? [draft.current] : [])]) {
      if (!stroke.length) continue;
      ctx.beginPath();
      ctx.moveTo(350 + stroke[0][0] * 90, 220 - stroke[0][1] * 90);
      for (const p of stroke.slice(1)) ctx.lineTo(350 + p[0] * 90, 220 - p[1] * 90);
      ctx.stroke();
    }
  }
  useEffect(paint, [strokes, mode]);
  function point(e: React.PointerEvent): Vec2 {
    const r = e.currentTarget.getBoundingClientRect();
    return [
      (((e.clientX - r.left) / r.width) * 700 - 350) / 90,
      (220 - ((e.clientY - r.top) / r.height) * 440) / 90,
    ];
  }
  function erase(p: Vec2) {
    setStrokes((s) =>
      s.filter((stroke) => !stroke.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.16)),
    );
    invalidate();
  }
  const previewObjects: MathObject[] = curves.map((c, i) => ({
    id: String(i),
    expression: c.expression,
    name: c.name,
    visible: true,
    color: c.color || '#ab8bfa',
    opacity: 1,
    width: 2,
    fill: c.fill,
  }));
  const failed = plots.some((p) => p.error);
  return (
    <div className="art-studio">
      <div className="art-tabs">
        <button
          className={mode === 'draw' ? 'active' : ''}
          onClick={() => {
            stop();
            setMode('draw');
            invalidate();
          }}
        >
          <PenLine size={16} /> Свободный рисунок
        </button>
        <button
          className={mode === 'image' ? 'active' : ''}
          onClick={() => {
            stop();
            setMode('image');
            invalidate();
          }}
        >
          <Upload size={16} /> Изображение
        </button>
      </div>
      <p className="field-note">
        Это аппроксимация контуров, а не распознавание формул. Исходные уравнения произвольного
        рисунка восстановить точно нельзя. Всё вычисляется на этом устройстве.
      </p>
      <div className="art-studio-grid">
        <div className="art-source">
          <div className="art-canvas-label">
            {mode === 'draw' ? 'ИСХОДНЫЕ ШТРИХИ' : 'ЛОКАЛЬНОЕ ИЗОБРАЖЕНИЕ'}
          </div>
          {mode === 'draw' ? (
            <canvas
              ref={canvas}
              width="700"
              height="440"
              data-testid="art-drawing"
              aria-label="Холст свободного рисунка"
              style={{ touchAction: 'none' }}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                if (eraser) erase(point(e));
                else draft.current = [point(e)];
                paint();
              }}
              onPointerMove={(e) => {
                if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
                const p = point(e);
                if (eraser) erase(p);
                else if (draft.current && draft.current.length < 4096) {
                  const last = draft.current.at(-1)!;
                  if (Math.hypot(last[0] - p[0], last[1] - p[1]) > 0.004) draft.current.push(p);
                  paint();
                }
              }}
              onPointerUp={(e) => {
                if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
                e.currentTarget.releasePointerCapture(e.pointerId);
                if (draft.current && draft.current.length > 1) {
                  const completed = draft.current;
                  setStrokes((s) => (s.length < 100 ? [...s, completed] : s));
                  invalidate();
                }
                draft.current = null;
                paint();
              }}
              onPointerCancel={() => {
                draft.current = null;
                paint();
              }}
            />
          ) : (
            <div className="art-image-source">
              {image ? (
                <img src={image.preview} alt="Импортированное локальное изображение" />
              ) : (
                <p>PNG, JPEG или WebP · до 12 МБ</p>
              )}
              <button className="subtle-button" onClick={() => file.current?.click()}>
                <Upload size={16} />
                Выбрать изображение
              </button>
            </div>
          )}
          {mode === 'draw' && (
            <div className="art-actions">
              <button
                className={`subtle-button ${eraser ? 'active' : ''}`}
                aria-pressed={eraser}
                onClick={() => setEraser(!eraser)}
              >
                <Eraser size={15} />
                Ластик штрихов
              </button>
              <button
                className="subtle-button"
                disabled={!strokes.length}
                onClick={() => {
                  setStrokes((s) => s.slice(0, -1));
                  invalidate();
                }}
              >
                <Undo2 size={15} />
                Отменить штрих
              </button>
              <button
                className="subtle-button"
                disabled={!strokes.length}
                onClick={() => {
                  setStrokes([]);
                  invalidate();
                }}
              >
                <Trash2 size={15} />
                Очистить
              </button>
            </div>
          )}
        </div>
        <div className="art-result">
          <div className="art-canvas-label">МАТЕМАТИЧЕСКОЕ ПРИБЛИЖЕНИЕ</div>
          <ArtPreview
            plots={plots}
            objects={previewObjects}
            width={700}
            height={440}
            scale={previewScale}
          />
          <div className="art-metrics">
            <span>{curves.length} кривых</span>
            <span>
              Отклонение RMS:{' '}
              {curves.length
                ? (curves.reduce((s, c) => s + c.error, 0) / curves.length).toPrecision(3)
                : '—'}{' '}
              ед.
            </span>
          </div>
        </div>
      </div>
      <div className="art-options">
        <label className="field-label">
          Точность и детали <b>{options.detail}%</b>
          <input
            type="range"
            min="1"
            max="100"
            aria-label="Точность распознавания рисунка"
            value={options.detail}
            onChange={(e) => {
              setOptions({ ...options, detail: Number(e.target.value) });
              invalidate();
            }}
          />
        </label>
        {mode === 'draw' ? (
          <label className="field-label">
            Метод
            <select
              aria-label="Метод аппроксимации"
              value={options.method}
              onChange={(e) => {
                setOptions({ ...options, method: e.target.value as FitOptions['method'] });
                invalidate();
              }}
            >
              <option value="auto">Авто · прямая, окружность, эллипс, контур</option>
              <option value="bezier">Кусочные кривые Безье</option>
              <option value="spline">Интерполирующий сплайн</option>
              <option value="fourier">Ряд Фурье · замкнутые контуры</option>
            </select>
          </label>
        ) : (
          <>
            <label className="field-label">
              Детализация
              <select
                aria-label="Детализация изображения"
                value={options.mode}
                onChange={(e) => {
                  setOptions({ ...options, mode: e.target.value as ImageOptions['mode'] });
                  invalidate();
                }}
              >
                <option value="simple">Простые контуры · до 160 px</option>
                <option value="balanced">Сбалансированный · до 256 px</option>
                <option value="maximum">Максимальная · до 512 px</option>
              </select>
            </label>
            <label className="field-label">
              Порог: {options.threshold}
              <input
                type="range"
                aria-label="Порог выделения контуров"
                min="10"
                max="250"
                value={options.threshold}
                onChange={(e) => {
                  setOptions({ ...options, threshold: Number(e.target.value) });
                  invalidate();
                }}
              />
            </label>
            <label className="field-label">
              Удаление шума
              <select
                aria-label="Удаление шума изображения"
                value={options.noise}
                onChange={(e) => {
                  setOptions({ ...options, noise: Number(e.target.value) });
                  invalidate();
                }}
              >
                <option value="0">Без фильтра</option>
                <option value="1">Медианный фильтр</option>
                <option value="2">Усиленный фильтр</option>
              </select>
            </label>
            {(['colors', 'fill'] as const).map((key) => (
              <label key={key} className="toggle-row">
                <span>{key === 'colors' ? 'Цветовые области' : 'Залить области'}</span>
                <button
                  className={`switch ${options[key] ? 'on' : ''}`}
                  role="switch"
                  aria-label={key === 'colors' ? 'Цветовые области' : 'Залить области'}
                  aria-checked={options[key]}
                  onClick={() => {
                    setOptions({ ...options, [key]: !options[key] });
                    invalidate();
                  }}
                />
              </label>
            ))}
          </>
        )}
      </div>
      {busy && (
        <div className="art-progress" role="status">
          <progress max="1" value={progress} />
          <span>Вычисление контуров… {Math.round(progress * 100)}%</span>
          <button className="subtle-button" onClick={stop}>
            Отменить расчёт
          </button>
        </div>
      )}
      {warning && <p className="field-note">{warning}</p>}
      {error && (
        <p className="art-error" role="alert">
          {error}
        </p>
      )}
      {failed && (
        <p className="art-error" role="alert">
          {plots
            .filter((p) => p.error)
            .map((p) => p.error)
            .join('; ')}
        </p>
      )}
      {curves.length > 0 && (
        <details className="art-equations">
          <summary>Уравнения и исправление результата · {curves.length}</summary>
          {curves.map((c, i) => (
            <label key={i} className="field-label">
              {i + 1}. {c.name}
              <textarea
                aria-label={`Уравнение контура ${i + 1}`}
                value={c.expression}
                maxLength={24000}
                onChange={(e) => {
                  setCurves((list) =>
                    list.map((v, j) => (j === i ? { ...v, expression: e.target.value } : v)),
                  );
                  invalidate();
                }}
              />
            </label>
          ))}
          <button className="subtle-button" disabled={busy} onClick={() => run(true)}>
            Обновить предпросмотр уравнений
          </button>
        </details>
      )}
      <div className="art-footer">
        <button
          className="subtle-button"
          disabled={busy || (mode === 'draw' ? !strokes.length : !image)}
          onClick={() => run()}
        >
          Преобразовать в уравнения
        </button>
        <button
          className="primary-button"
          disabled={busy || !curves.length || failed || stale}
          onClick={() => onAccept(curves)}
        >
          Добавить {curves.length || ''} кривых в проект
        </button>
      </div>
      <input
        type="file"
        hidden
        ref={file}
        aria-label="Импорт изображения в Art"
        accept="image/png,image/jpeg,image/webp"
        onChange={async (e) => {
          const selected = e.target.files?.[0];
          e.target.value = '';
          if (!selected) return;
          try {
            setImage(await decodeLocalImage(selected));
            invalidate();
          } catch (error) {
            setError((error as Error).message);
          }
        }}
      />
    </div>
  );
}
