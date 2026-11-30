import { useEffect, useRef, useState } from 'react';
import { Calculator, Plus, Square, StopCircle } from 'lucide-react';
import { useStore } from '../state/store';
import { MathText } from './MathText';
import { MatrixVisualization } from './MatrixVisualization';
import type { AnalysisOverlay } from './Plot2D';
interface Result {
  fraction?: string;
  tex?: string;
  expression?: string;
  exact?: boolean;
  value?: unknown;
  explanation?: string;
  error?: number;
  roots?: number[];
  derivative?: string;
  extrema?: { x: number; y: number; type: string }[];
  inflections?: number[];
  steps?: string[];
  snapshots?: number[][][];
  intervals?: { a: number; b: number; type: string }[];
  samples?: { h: number; left: number; right: number }[];
}
export function useCompute() {
  const worker = useRef<Worker | null>(null),
    timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [busy, setBusy] = useState(false),
    [result, setResult] = useState<Result | null>(null),
    [error, setError] = useState('');
  const cancel = () => {
    worker.current?.terminate();
    if (timer.current) clearTimeout(timer.current);
    setBusy(false);
  };
  useEffect(() => () => cancel(), []);
  const run = (data: unknown) => {
    cancel();
    setBusy(true);
    setError('');
    setResult(null);
    const w = new Worker(new URL('../math/analysis.worker.ts', import.meta.url), {
      type: 'module',
    });
    worker.current = w;
    w.onmessage = (e) => {
      cancel();
      if (e.data.ok) setResult(e.data.result);
      else setError(e.data.error);
    };
    w.onerror = () => {
      cancel();
      setError('Ошибка вычислительного модуля');
    };
    w.postMessage(data);
    timer.current = setTimeout(() => {
      cancel();
      setError('Превышено 10 секунд. Упростите выражение.');
    }, 10000);
  };
  return { busy, result, error, run, cancel };
}
export function Analysis({
  setOverlay,
  onPlay,
}: {
  setOverlay: (o: AnalysisOverlay | null) => void;
  onPlay: () => void;
}) {
  const project = useStore((s) => s.project),
    selected = useStore((s) => s.selected),
    object = project.objects.find((o) => o.id === selected);
  const [operation, setOperation] = useState('derivative'),
    [secondExpression, setSecondExpression] = useState('y=cos(x)'),
    [a, setA] = useState(-2),
    [b, setB] = useState(2),
    [order, setOrder] = useState(1),
    [detail, setDetail] = useState(true);
  const { busy, result, error, run, cancel } = useCompute();
  return (
    <div className="analysis-workspace">
      <div className="selected-formula">
        <span className="eyebrow">ВЫБРАННАЯ ФУНКЦИЯ</span>
        {object ? (
          <MathText text={object.expression} />
        ) : (
          <p>Сначала выберите функцию в списке выражений.</p>
        )}
      </div>
      <div className="operation-grid">
        {[
          ['derivative', 'f′', 'Производная'],
          ['integral', '∫', 'Интеграл'],
          ['antiderivative', '∫f', 'Первообразная'],
          ['limit', 'lim', 'Предел'],
          ['numericLimit', '≈lim', 'Численный предел'],
          ['areaBetween', 'S', 'Между графиками'],
          ['study', 'ƒ', 'Исследование'],
          ['taylor', 'Σ', 'Ряд Тейлора'],
          ['volume', 'V', 'Тело вращения'],
        ].map(([id, icon, label]) => (
          <button
            key={id}
            className={operation === id ? 'operation active' : 'operation'}
            onClick={() => {
              setOperation(id);
              setOverlay(null);
            }}
          >
            <strong>{icon}</strong>
            <span>{label}</span>
          </button>
        ))}
      </div>
      <div className="field-row">
        <label className="field">
          {['taylor', 'limit', 'numericLimit'].includes(operation) ? 'Точка x₀' : 'От a'}
          <input type="number" value={a} onChange={(e) => setA(Number(e.target.value))} />
        </label>
        {!['taylor', 'limit', 'numericLimit', 'antiderivative', 'derivative'].includes(
          operation,
        ) && (
          <label className="field">
            До b<input type="number" value={b} onChange={(e) => setB(Number(e.target.value))} />
          </label>
        )}
        {['derivative', 'taylor'].includes(operation) && (
          <label className="field">
            Порядок
            <input
              type="number"
              min="1"
              max={operation === 'derivative' ? 6 : 8}
              value={order}
              onChange={(e) =>
                setOrder(
                  Math.min(operation === 'derivative' ? 6 : 8, Math.max(1, Number(e.target.value))),
                )
              }
            />
          </label>
        )}
      </div>
      {operation === 'areaBetween' && (
        <label className="field">
          Вторая функция
          <input value={secondExpression} onChange={(e) => setSecondExpression(e.target.value)} />
        </label>
      )}
      <div className="action-row">
        <button
          className="primary"
          disabled={!object || busy}
          onClick={() =>
            run({
              type: operation,
              expression: object?.expression,
              scope: Object.fromEntries(project.parameters.map((p) => [p.name, p.value])),
              objects: project.objects,
              a,
              b,
              order,
              secondExpression,
            })
          }
        >
          <Calculator size={17} />
          {busy ? 'Вычисляем…' : 'Вычислить'}
        </button>
        {busy && (
          <button onClick={cancel}>
            <StopCircle size={17} />
            Остановить
          </button>
        )}
        <label className="check">
          <input type="checkbox" checked={detail} onChange={(e) => setDetail(e.target.checked)} />
          Подробно
        </label>
      </div>
      {error && <div className="error-box">{error}</div>}
      {result && (
        <div className="calculation-result">
          <span className="badge">
            {result.exact ? 'Точный результат' : 'Приближённый результат'}
          </span>
          {result.tex && (
            <div className="result-math">
              <MathText text={result.tex} tex />
            </div>
          )}
          {result.derivative && (
            <div className="result-math">
              <MathText text={`f'(x)=${result.derivative}`} tex />
            </div>
          )}
          {result.roots && (
            <p>
              Корни:{' '}
              {result.roots.length
                ? result.roots.map((v) => v.toFixed(5)).join('; ')
                : 'не найдены в интервале'}
            </p>
          )}
          {result.extrema?.map((p, i) => (
            <p key={i}>
              {p.type}: ({p.x.toFixed(5)}; {p.y.toFixed(5)})
            </p>
          ))}
          {result.inflections && (
            <p>
              Кандидаты в точки перегиба:{' '}
              {result.inflections.map((v) => v.toFixed(5)).join('; ') || 'не найдены'}
            </p>
          )}
          {detail &&
            result.intervals?.map((v, i) => (
              <p key={i}>
                {v.type}: ({v.a.toFixed(4)}; {v.b.toFixed(4)})
              </p>
            ))}
          {detail && result.samples && (
            <table className="limit-table">
              <thead>
                <tr>
                  <th>h</th>
                  <th>f(a−h)</th>
                  <th>f(a+h)</th>
                </tr>
              </thead>
              <tbody>
                {result.samples.map((s) => (
                  <tr key={s.h}>
                    <td>{s.h.toExponential(0)}</td>
                    <td>{s.left.toPrecision(7)}</td>
                    <td>{s.right.toPrecision(7)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {detail && <p className="explanation">{result.explanation}</p>}
          {result.error !== undefined && (
            <p className="muted">Оценка погрешности: {result.error.toExponential(2)}</p>
          )}
          <div className="action-row">
            {operation === 'derivative' && (
              <button
                onClick={() => {
                  setOverlay({ kind: 'normal', a, b });
                  onPlay();
                }}
              >
                Движущаяся нормаль
              </button>
            )}
            {result.expression && (
              <button onClick={() => useStore.getState().add(`y = ${result.expression}`)}>
                <Plus size={16} />
                Добавить график
              </button>
            )}
            {['integral', 'derivative', 'areaBetween'].includes(operation) && (
              <button
                onClick={() => {
                  setOverlay({
                    kind:
                      operation === 'integral'
                        ? 'integral'
                        : operation === 'areaBetween'
                          ? 'between'
                          : 'tangent',
                    a,
                    b,
                    expression: secondExpression,
                  });
                  onPlay();
                }}
              >
                <Square size={16} />
                Показать на графике
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
const matrixParse = (text: string) => {
  const rows = text
    .trim()
    .split(/\n|;/)
    .filter(Boolean)
    .map((s) =>
      s
        .trim()
        .split(/[\s,]+/)
        .map(Number),
    );
  if (rows.some((r) => r.some((n) => !Number.isFinite(n))))
    throw new Error('Введите числа, разделяя столбцы пробелами, строки переносами');
  return rows;
};
export function LinearAlgebra() {
  const [a, setA] = useState('2 1\n1 3'),
    [b, setB] = useState('1 0\n0 1'),
    [op, setOp] = useState('det'),
    [localError, setLocalError] = useState(''),
    [visualMatrix, setVisualMatrix] = useState<number[][] | null>(null);
  const { busy, result, error, run, cancel } = useCompute();
  return (
    <div className="analysis-workspace">
      <p className="muted">
        Столбцы разделяйте пробелами, строки — переносом. Для метода Гаусса введите расширенную
        матрицу [A | b].
      </p>
      <div className="field-row">
        <label className="field">
          Матрица A
          <textarea
            className="matrix-input"
            value={a}
            onChange={(e) => setA(e.target.value)}
            rows={5}
          />
        </label>
        <label className="field">
          Матрица B / вектор B
          <textarea
            className="matrix-input"
            value={b}
            onChange={(e) => setB(e.target.value)}
            rows={5}
          />
        </label>
      </div>
      <label className="field">
        Операция
        <select value={op} onChange={(e) => setOp(e.target.value)}>
          {[
            ['det', 'Определитель'],
            ['inverse', 'Обратная матрица'],
            ['transpose', 'Транспонирование'],
            ['rank', 'Ранг'],
            ['gauss', 'Метод Гаусса — Жордана'],
            ['cramer', 'Метод Крамера'],
            ['add', 'A + B'],
            ['multiply', 'A × B'],
            ['eigen', 'Собственные числа и векторы'],
            ['dot', 'Скалярное произведение'],
            ['cross', 'Векторное произведение'],
          ].map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
      </label>
      <button
        className="primary"
        disabled={busy}
        onClick={() => {
          try {
            setLocalError('');
            run({
              type: 'matrix',
              operation: op,
              matrixA: matrixParse(a),
              matrixB: matrixParse(b),
            });
          } catch (e) {
            setLocalError((e as Error).message);
          }
        }}
      >
        <Calculator size={17} />
        {busy ? 'Вычисляем…' : 'Вычислить'}
      </button>
      <button
        className="subtle-button"
        onClick={() => {
          try {
            const m = matrixParse(a);
            if (![2, 3].includes(m.length) || m.some((r) => r.length !== m.length))
              throw new Error('Для визуализации введите квадратную матрицу 2×2 или 3×3');
            setVisualMatrix(m);
            setLocalError('');
          } catch (e) {
            setLocalError((e as Error).message);
          }
        }}
      >
        Визуализировать A
      </button>
      {visualMatrix && <MatrixVisualization matrix={visualMatrix} />}{' '}
      {busy && <button onClick={cancel}>Отменить</button>}
      {(error || localError) && <div className="error-box">{error || localError}</div>}
      {result && (
        <div className="calculation-result">
          <span className="badge">Численный результат</span>
          <pre className="matrix-result">
            {JSON.stringify(
              result.value,
              (_k, v) => (typeof v === 'number' ? Number(v.toPrecision(9)) : v),
              2,
            )}
          </pre>
          {result.steps && (
            <div className="calculation-steps">
              {result.steps.map((s, i) => (
                <div key={i}>
                  <p>
                    {i + 1}. {s}
                  </p>
                  {result.snapshots?.[i + 1] && (
                    <details>
                      <summary>Матрица после шага</summary>
                      <pre className="matrix-result">
                        {result.snapshots[i + 1]
                          .map((r) => r.map((v) => Number(v.toPrecision(7))).join('  '))
                          .join('\n')}
                      </pre>
                    </details>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
