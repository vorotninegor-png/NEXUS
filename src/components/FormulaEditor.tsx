import { useEffect, useRef, useState } from 'react';
import { Check, Keyboard } from 'lucide-react';
import type { MathfieldElement } from 'mathlive';
import { normalize } from '../math/engine';
export function FormulaEditor({
  expression,
  onInsert,
}: {
  expression: string;
  onInsert: (text: string) => void;
}) {
  const host = useRef<HTMLDivElement>(null),
    field = useRef<MathfieldElement | null>(null),
    [value, setValue] = useState(expression),
    [error, setError] = useState('');
  useEffect(() => {
    let disposed = false;
    import('mathlive')
      .then(({ MathfieldElement, convertAsciiMathToLatex }) => {
        if (disposed) return;
        MathfieldElement.fontsDirectory = `${import.meta.env.BASE_URL}mathlive-fonts`;
        MathfieldElement.soundsDirectory = null;
        const mf = new MathfieldElement();
        mf.mathVirtualKeyboardPolicy = 'manual';
        mf.value = convertAsciiMathToLatex(expression);
        mf.addEventListener('input', () => setValue(normalize(mf.value)));
        host.current?.appendChild(mf);
        field.current = mf;
        mf.focus();
      })
      .catch(() =>
        setError('Не удалось загрузить визуальный редактор. Используйте текстовое поле ниже.'),
      );
    return () => {
      disposed = true;
      field.current?.remove();
    };
  }, []);
  return (
    <div className="formula-editor">
      <p className="muted">
        Визуальный редактор MathLive. Можно вставить LaTeX, набрать дробь, степень или корень.
      </p>
      <div ref={host} />
      {error && <p className="error-box">{error}</p>}
      <button onClick={() => field.current?.executeCommand('toggleVirtualKeyboard')}>
        <Keyboard size={17} />
        Математическая клавиатура
      </button>
      <label className="field">
        Выражение для построения
        <input value={value} onChange={(e) => setValue(e.target.value)} />
      </label>
      <button className="primary" disabled={!value.trim()} onClick={() => onInsert(value)}>
        <Check size={17} />
        Применить выражение
      </button>
    </div>
  );
}
