import { useMemo } from 'react';
import { Crosshair } from 'lucide-react';
import { conic, type GeometryFeature } from '../math/geometry';
export function GeometryProperties({
  expression,
  scope,
  selected,
  onHighlight,
}: {
  expression: string;
  scope: Record<string, number>;
  selected: string | undefined;
  onHighlight: (f: GeometryFeature | null) => void;
}) {
  const info = useMemo(() => conic(expression, scope), [expression, JSON.stringify(scope)]);
  if (!info) return null;
  return (
    <div className="property-section geometry-properties">
      <div className="section-title">{info.name}</div>
      {info.features.map((f) => (
        <button
          key={f.key}
          className={selected === f.key ? 'geometry-feature active' : 'geometry-feature'}
          onClick={() => onHighlight(selected === f.key ? null : f)}
        >
          <span>
            {f.label}
            {(f.points || f.lines) && <Crosshair size={12} />}
          </span>
          <b>{f.value}</b>
        </button>
      ))}
      <p className="muted small">Выберите характеристику, чтобы подсветить её на плоскости.</p>
    </div>
  );
}
