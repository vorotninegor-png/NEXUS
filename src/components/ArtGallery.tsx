import { useEffect, useState } from 'react';
import { ART_CATALOG, createArt, type ArtProject } from '../math/art-library';
import type { MathObject, PlotData } from '../types';
export function ArtPreview({
  plots,
  objects,
  width = 200,
  height = 168,
  scale = 24,
}: {
  plots: PlotData[];
  objects: MathObject[];
  width?: number;
  height?: number;
  scale?: number;
}) {
  return (
    <svg viewBox={`0 0 ${width} ${height}`} aria-hidden="true" className="art-preview">
      {[...plots]
        .sort(
          (a, b) =>
            (objects.find((o) => o.id === a.id)?.layer ?? 0) -
            (objects.find((o) => o.id === b.id)?.layer ?? 0),
        )
        .map((p) => {
          const o = objects.find((o) => o.id === p.id);
          return (
            <g
              key={p.id}
              fill={o?.fill && p.closed ? o.color : 'none'}
              fillOpacity=".75"
              stroke={o?.color || '#ab8bfa'}
              strokeWidth="1.5"
            >
              <path
                fillRule="evenodd"
                d={p.segments
                  .filter((s) => s.length > 1)
                  .map(
                    (s) =>
                      `M${s.map((v) => `${width / 2 + v[0] * scale},${height / 2 - v[1] * scale}`).join('L')}${p.closed ? 'Z' : ''}`,
                  )
                  .join(' ')}
              />
            </g>
          );
        })}
    </svg>
  );
}
export function ArtGallery({
  onApply,
  onDraw,
}: {
  onApply: (art: ArtProject, replace: boolean) => void;
  onDraw: () => void;
}) {
  const [drawings, setDrawings] = useState<
      { id: string; objects: MathObject[]; plots: PlotData[] }[]
    >([]),
    [replace, setReplace] = useState(false),
    [error, setError] = useState('');
  useEffect(() => {
    const w = new Worker(new URL('../math/art.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e) => {
      if (e.data.drawings) setDrawings(e.data.drawings);
      if (e.data.error) setError(e.data.error);
    };
    w.postMessage({ type: 'gallery', request: 1 });
    return () => w.terminate();
  }, []);
  return (
    <div className="art-gallery">
      <div className="art-intro">
        <div>
          <span className="eyebrow">NEXUS ART</span>
          <p>
            Каждая линия — редактируемое уравнение. Выберите рисунок или превратите свой штрих в
            математическую кривую.
          </p>
        </div>
        <button className="primary-button" onClick={onDraw}>
          Нарисовать / импортировать
        </button>
      </div>
      <label className="toggle-row">
        <span>
          Заменить текущие объекты <small>Изменение можно отменить</small>
        </span>
        <button
          className={`switch ${replace ? 'on' : ''}`}
          role="switch"
          aria-label="Заменить объекты рисунком"
          aria-checked={replace}
          onClick={() => setReplace(!replace)}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      <div className="art-gallery-grid">
        {ART_CATALOG.map((item, i) => {
          const d = drawings.find((d) => d.id === item.id);
          return (
            <button
              className="art-card"
              key={item.id}
              onClick={() => onApply(createArt(item.id), replace)}
            >
              {d ? (
                <ArtPreview plots={d.plots} objects={d.objects} />
              ) : (
                <div className="art-loading">Вычисление кривых…</div>
              )}
              <span className="art-card-title">
                {item.name}
                <small>{String(i + 1).padStart(2, '0')}</small>
              </span>
              <span className="art-card-description">{item.description}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
