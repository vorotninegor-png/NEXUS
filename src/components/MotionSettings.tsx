import type { MotionSettings as Options } from '../types';
import { DEFAULT_MOTION, MOTION_PRESETS } from '../math/motion';
export function MotionSettings({
  value,
  onChange,
  individual = false,
}: {
  value?: Partial<Options>;
  onChange: (settings: Partial<Options>) => void;
  individual?: boolean;
}) {
  const settings = { ...DEFAULT_MOTION, ...value };
  const update = (patch: Partial<Options>) =>
    onChange({ ...value, ...patch, preset: patch.preset ?? 'custom' });
  return (
    <div className="motion-settings">
      <button className="property-toggle" onClick={() => update({ enabled: !settings.enabled })}>
        <span>{individual ? 'Анимация объекта' : 'Анимации пространства'}</span>
        <span className={`switch ${settings.enabled ? 'on' : ''}`} />
      </button>
      <label className="field">
        Предустановка
        <select
          aria-label={individual ? 'Предустановка объекта' : 'Предустановка анимации'}
          value={settings.preset}
          onChange={(e) =>
            update({
              preset: e.target.value as Options['preset'],
              ...MOTION_PRESETS[e.target.value],
            })
          }
        >
          {[
            ['fast', 'Быстрая'],
            ['standard', 'Стандартная'],
            ['smooth', 'Плавная'],
            ['cinematic', 'Кинематографичная'],
            ['custom', 'Пользовательская'],
          ].map(([v, t]) => (
            <option key={v} value={v}>
              {t}
            </option>
          ))}
        </select>
      </label>
      {(
        [
          ['appearanceSpeed', 'Скорость построения'],
          ['transformSpeed', 'Скорость трансформации'],
          ['parameterSpeed', 'Скорость коэффициентов'],
        ] as const
      ).map(([key, title]) => (
        <label className="field range-field" key={key}>
          <span>
            {title}
            <b>{settings[key].toFixed(1)}×</b>
          </span>
          <input
            aria-label={`${individual ? 'Объект: ' : ''}${title}`}
            type="range"
            min=".1"
            max="5"
            step=".1"
            value={settings[key]}
            onChange={(e) => update({ [key]: Number(e.target.value) })}
          />
        </label>
      ))}
      <label className="field">
        Трансформация
        <select
          aria-label={individual ? 'Переход объекта' : 'Тип трансформации'}
          value={settings.transition}
          onChange={(e) => update({ transition: e.target.value as Options['transition'] })}
        >
          {[
            ['smart', 'Smart · автоматически'],
            ['morph', 'Morph · геометрия'],
            ['collapse', 'Collapse & Expand'],
            ['split', 'Split & Merge'],
            ['trace', 'Trace · прорисовка'],
            ['crossfade', 'Crossfade · прозрачность'],
          ].map(([v, t]) => (
            <option key={v} value={v}>
              {t}
            </option>
          ))}
        </select>
      </label>
      <details className="motion-advanced">
        <summary>Дополнительная плавность и порядок</summary>
        {(
          [
            ['easeIn', 'Плавность начала'],
            ['easeOut', 'Плавность завершения'],
          ] as const
        ).map(([key, title]) => (
          <label className="field range-field" key={key}>
            <span>
              {title}
              <b>{settings[key].toFixed(1)}</b>
            </span>
            <input
              aria-label={title}
              type="range"
              min=".2"
              max="2"
              step=".1"
              value={settings[key]}
              onChange={(e) => update({ [key]: Number(e.target.value) })}
            />
          </label>
        ))}
        <label className="field">
          Порядок построения
          <select
            value={settings.order}
            onChange={(e) => update({ order: e.target.value as Options['order'] })}
          >
            {[
              ['simultaneous', 'Одновременно'],
              ['added', 'В порядке добавления'],
              ['layers', 'По слоям'],
              ['center', 'От центра'],
              ['edges', 'От краёв'],
              ['left', 'Слева направо'],
              ['top', 'Сверху вниз'],
              ['custom', 'Пользовательский порядок'],
            ].map(([v, t]) => (
              <option key={v} value={v}>
                {t}
              </option>
            ))}
          </select>
        </label>
      </details>
      <p className="muted small">
        Smart учитывает замкнутость и независимые ветви. Промежуточная геометрия — визуальный
        эффект. Системное уменьшение движения учитывается автоматически.
      </p>
    </div>
  );
}
