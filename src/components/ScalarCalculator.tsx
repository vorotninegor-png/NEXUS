import { useState } from 'react';
import { Calculator } from 'lucide-react';
import { useCompute } from './Analysis';
import { MathText } from './MathText';
import { useStore } from '../state/store';
export function ScalarCalculator() {
  const [expression, setExpression] = useState('(2+3i)*(1-i)'),
    [precision, setPrecision] = useState(10);
  const { busy, result, error, run, cancel } = useCompute();
  return (
    <div className="scalar-calculator">
      <p className="muted">
        Числа, тригонометрия и комплексная арифметика. Мнимая единица: i. Все результаты этого
        инструмента численные.
      </p>
      <label className="field">
        Выражение
        <input
          aria-label="Вычисляемое выражение"
          value={expression}
          spellCheck={false}
          onChange={(e) => setExpression(e.target.value)}
        />
      </label>
      <div className="scalar-preview">
        <MathText text={expression} />
      </div>
      <label className="field">
        Значащие цифры
        <input
          type="number"
          min="2"
          max="14"
          value={precision}
          onChange={(e) => setPrecision(Math.min(14, Math.max(2, Number(e.target.value))))}
        />
      </label>
      <button
        className="primary"
        disabled={busy}
        onClick={() => run({ type: 'calculator', expression, precision })}
      >
        <Calculator size={17} />
        {busy ? 'Вычисляем…' : 'Вычислить'}
      </button>
      {busy && <button onClick={cancel}>Отменить</button>}
      {error && <div className="error-box">{error}</div>}
      {result && (
        <div className="calculation-result">
          <span className="badge">Численный результат</span>
          <div className="scalar-result">{String(result.value)}</div>
          {result.fraction && <p>Дробное представление: {result.fraction}</p>}
          <p>{result.explanation}</p>
        </div>
      )}
      <button
        className="subtle-button full"
        onClick={() => useStore.getState().add(`y=${expression}`)}
      >
        Построить как y=f(x) · только действительные значения
      </button>
    </div>
  );
}
