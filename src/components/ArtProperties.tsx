import type { MathObject } from '../types';
import { useStore } from '../state/store';
export function ArtProperties({ object: o }: { object: MathObject }) {
  const update = (patch: Partial<MathObject>) => useStore.getState().updateObject(o.id, patch),
    t = o.transform || { x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0 };
  return (
    <details className="advanced-properties">
      <summary>Рисунок, слои и преобразования</summary>
      <div className="advanced-content">
        <label className="field-label">
          Область построения
          <input
            aria-label="Ограничение области"
            value={o.domain || ''}
            placeholder="x > -2 and x < 2"
            onChange={(e) => update({ domain: e.target.value })}
          />
        </label>
        <label className="toggle-row">
          <span>Заливка замкнутого контура</span>
          <button
            className={`switch ${o.fill ? 'on' : ''}`}
            role="switch"
            aria-checked={!!o.fill}
            aria-label="Заливка контура"
            onClick={() => update({ fill: !o.fill })}
          />
        </label>
        <label className="toggle-row">
          <span>Градиент заливки</span>
          <button
            className={`switch ${o.gradient ? 'on' : ''}`}
            role="switch"
            aria-checked={!!o.gradient}
            aria-label="Градиент заливки"
            onClick={() => update({ gradient: o.gradient ? undefined : '#ee87b2' })}
          />
        </label>
        {o.gradient && (
          <label className="field-label">
            Второй цвет
            <input
              type="color"
              aria-label="Второй цвет градиента"
              value={o.gradient}
              onChange={(e) => update({ gradient: e.target.value })}
            />
          </label>
        )}
        <div className="art-number-grid">
          {(['x', 'y', 'scaleX', 'scaleY', 'rotation'] as const).map((key, i) => (
            <label className="field-label" key={key}>
              {['Сдвиг X', 'Сдвиг Y', 'Масштаб X', 'Масштаб Y', 'Поворот °'][i]}
              <input
                type="number"
                aria-label={['Сдвиг X', 'Сдвиг Y', 'Масштаб X', 'Масштаб Y', 'Поворот °'][i]}
                step={key === 'rotation' ? 5 : 0.1}
                value={t[key]}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  if (Number.isFinite(n))
                    update({ transform: { ...t, [key]: Math.max(-10000, Math.min(10000, n)) } });
                }}
              />
            </label>
          ))}
        </div>
        <div className="art-actions">
          <button
            className="subtle-button"
            onClick={() => update({ transform: { ...t, scaleX: -t.scaleX } })}
          >
            Отразить X
          </button>
          <button
            className="subtle-button"
            onClick={() => update({ transform: { ...t, scaleY: -t.scaleY } })}
          >
            Отразить Y
          </button>
          <button className="subtle-button" onClick={() => update({ transform: undefined })}>
            Сбросить
          </button>
        </div>
        <div className="art-number-grid">
          <label className="field-label">
            Слой
            <input
              type="number"
              aria-label="Слой объекта"
              value={o.layer ?? 0}
              step="1"
              onChange={(e) => update({ layer: Number(e.target.value) })}
            />
          </label>
          <label className="field-label">
            Порядок построения
            <input
              type="number"
              aria-label="Порядок построения объекта"
              value={o.artOrder ?? 0}
              step="1"
              onChange={(e) => update({ artOrder: Number(e.target.value) })}
            />
          </label>
        </div>
        <p className="field-note">
          Преобразования меняют размещение рисунка. Исходное уравнение остаётся доступно для
          редактирования.
        </p>
      </div>
    </details>
  );
}
