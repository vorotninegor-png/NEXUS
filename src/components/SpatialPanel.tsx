import { useState } from 'react';
import { Box, Plus, Unlink } from 'lucide-react';
import type { MathObject, SpatialTransform, Vec3 } from '../types';
import { useStore, makeObject } from '../state/store';
import { DEFAULT_SPATIAL } from '../math/spatial';
import { isSpatial } from '../math/universal';
import { definition } from '../math/environment';
export function SpatialPanel({ object }: { object: MathObject }) {
  const state = useStore(),
    [draft, setDraft] = useState<SpatialTransform>({ ...DEFAULT_SPATIAL });
  const derived = !!object.spatial,
    value = object.spatial ?? draft,
    def = definition(object),
    eligible =
      !isSpatial(object.expression) && object.kind !== 'label' && (!def || def.args?.length === 1);
  const update = (patch: Partial<SpatialTransform>) => {
    const next = { ...value, ...patch };
    if (derived) state.updateObject(object.id, { spatial: next });
    else setDraft(next);
  };
  const vec = (key: 'origin' | 'normal', index: number, v: string) => {
    const values = [...value[key]] as Vec3;
    values[index] = Number(v);
    if (values.every(Number.isFinite)) update({ [key]: values });
  };
  return (
    <div className="spatial-panel">
      {(isSpatial(object.expression) || derived) && (
        <label className="field">
          В двумерном пространстве
          <select
            aria-label="Представление 3D в 2D"
            value={object.display2d ?? 'hidden'}
            onChange={(e) =>
              state.updateObject(object.id, {
                display2d: e.target.value as MathObject['display2d'],
              })
            }
          >
            <option value="hidden">Скрыть · сохранить объект</option>
            <option value="projection">Проекция на XY</option>
            <option value="section">Сечение z=0</option>
          </select>
        </label>
      )}
      {(eligible || derived) && (
        <details className="property-section" open={derived}>
          <summary>
            <Box size={14} />
            {derived ? 'Пространственное преобразование' : 'Преобразовать в 3D'}
          </summary>
          <p className="muted small">
            Исходное уравнение и его ID сохраняются. Операция создаёт отдельный редактируемый
            объект.
          </p>
          <label className="field">
            Способ
            <select
              aria-label="Способ преобразования 2D в 3D"
              value={value.operation}
              onChange={(e) =>
                update({ operation: e.target.value as SpatialTransform['operation'] })
              }
            >
              <option value="place">Разместить в плоскости</option>
              <option value="extrude">Выдавливание</option>
              <option value="revolve">Вращение</option>
              <option value="surface">Поверхность по правилу</option>
            </select>
          </label>
          <label className="field">
            Плоскость исходной кривой
            <select
              value={value.plane}
              onChange={(e) => update({ plane: e.target.value as SpatialTransform['plane'] })}
            >
              <option value="xy">XY</option>
              <option value="xz">XZ</option>
              <option value="yz">YZ</option>
              <option value="custom">Произвольная</option>
            </select>
          </label>
          {(
            ['origin', ...(value.plane === 'custom' ? ['normal'] : [])] as ('origin' | 'normal')[]
          ).map((key) => (
            <label className="field" key={key}>
              {key === 'origin' ? 'Начало плоскости' : 'Нормаль плоскости'}
              <span className="vector-fields">
                {value[key].map((n, i) => (
                  <input
                    key={i}
                    type="number"
                    aria-label={`${key === 'origin' ? 'Начало' : 'Нормаль'} ${'XYZ'[i]}`}
                    value={n}
                    step=".1"
                    onChange={(e) => vec(key, i, e.target.value)}
                  />
                ))}
              </span>
            </label>
          ))}
          {['extrude', 'surface'].includes(value.operation) && (
            <label className="field">
              {value.operation === 'surface' ? 'Диапазон Y' : 'Глубина'}
              <input
                aria-label="Глубина преобразования"
                type="number"
                min=".1"
                max="100"
                step=".1"
                value={value.depth}
                onChange={(e) =>
                  update({ depth: Math.max(0.1, Math.min(100, Number(e.target.value))) })
                }
              />
            </label>
          )}
          {value.operation === 'revolve' && (
            <>
              <label className="field">
                Ось вращения
                <select
                  aria-label="Ось вращения"
                  value={value.axis}
                  onChange={(e) => update({ axis: e.target.value as 'x' | 'y' | 'z' })}
                >
                  <option value="x">X</option>
                  <option value="y">Y</option>
                  <option value="z">Z</option>
                </select>
              </label>
              <label className="field range-field">
                <span>
                  Угол вращения<b>{value.angle}°</b>
                </span>
                <input
                  aria-label="Угол вращения"
                  type="range"
                  min="0"
                  max="360"
                  value={value.angle}
                  onChange={(e) => update({ angle: Number(e.target.value) })}
                />
              </label>
            </>
          )}
          {value.operation === 'surface' && (
            <label className="field">
              Правило z(x,y,s)
              <input
                aria-label="Правило поверхности"
                value={value.rule || ''}
                onChange={(e) => update({ rule: e.target.value })}
              />
              <small>s — значение исходной функции f(x)</small>
            </label>
          )}
          {['extrude', 'revolve'].includes(value.operation) && (
            <button className="property-toggle" onClick={() => update({ solid: !value.solid })}>
              <span>Замкнуть объём, если контур корректен</span>
              <span className={`switch ${value.solid ? 'on' : ''}`} />
            </button>
          )}
          {!derived ? (
            <button
              className="subtle-button full"
              disabled={state.project.objects.length >= 2000}
              onClick={() => {
                const expression = def?.args ? `y=${def.name}(x)` : object.expression,
                  newObject = {
                    ...makeObject(expression, state.project.objects.length, `${object.name} · 3D`),
                    color: object.color,
                    opacity: object.opacity,
                    domain: object.domain,
                    spatial: { ...value, sourceId: object.id, sourceExpression: expression },
                    dimension: '3d' as const,
                    display2d: 'hidden' as const,
                  };
                state.change((p) => ({ ...p, objects: [...p.objects, newObject], mode: '3d' }));
                state.select(newObject.id);
              }}
            >
              <Plus size={15} />
              Создать пространственную копию
            </button>
          ) : (
            object.spatial?.sourceId && (
              <button
                className="subtle-button full"
                onClick={() =>
                  state.updateObject(object.id, {
                    spatial: { ...object.spatial!, sourceId: undefined },
                  })
                }
              >
                <Unlink size={14} />
                Отвязать от исходного объекта
              </button>
            )
          )}
        </details>
      )}
    </div>
  );
}
