import { useState } from 'react';
import { Calculator, Plus } from 'lucide-react';
import {
  angle3,
  cross3,
  distancePointLine,
  distancePointPlane,
  dot3,
  linePlane,
  norm3,
  planePlane,
  sub3,
  type V3,
} from '../math/geometry';
import { useStore } from '../state/store';
const vector = (text: string): V3 => {
  const a = text
    .trim()
    .split(/[\s,;]+/)
    .map(Number);
  if (a.length !== 3 || !a.every(Number.isFinite))
    throw new Error('Для вектора нужны три конечных числа: x, y, z');
  return a as V3;
};
const fmt = (x: number) => Number(x.toPrecision(9));
export function GeometryWorkbench() {
  const [op, setOp] = useState('distance'),
    [p, setP] = useState('1, 2, 3'),
    [a, setA] = useState('0, 0, 0'),
    [v, setV] = useState('1, 0, 0'),
    [n, setN] = useState('0, 0, 1'),
    [d, setD] = useState(-1),
    [n2, setN2] = useState('0, 1, 0'),
    [d2, setD2] = useState(-2),
    [error, setError] = useState(''),
    [result, setResult] = useState<{
      value: string;
      explanation: string;
      expression?: string;
    } | null>(null);
  const compute = () => {
    try {
      setError('');
      const P = vector(p),
        A = vector(a),
        V = vector(v),
        N = vector(n),
        N2 = vector(n2);
      let value = '',
        explanation = '',
        expression: string | undefined;
      const pair = (p: V3) => `(${p.map(fmt).join('; ')})`;
      switch (op) {
        case 'distance':
          value = String(fmt(norm3(sub3(P, A))));
          explanation = 'd(P,A) = √((Px−Ax)²+(Py−Ay)²+(Pz−Az)²).';
          break;
        case 'pointLine':
          value = String(fmt(distancePointLine(P, A, V)));
          explanation = 'd(P,l) = |(P−A) × v| / |v|, l=A+tv.';
          break;
        case 'pointPlane':
          value = String(fmt(distancePointPlane(P, N, d)));
          explanation = 'd(P,π) = |n·P+d| / |n|.';
          break;
        case 'vectorAngle':
          value = `${fmt(angle3(P, V))}°`;
          explanation = 'cos α = (P·v)/(|P| |v|).';
          break;
        case 'lineAngle': {
          const angle = angle3(P, V);
          value = `${fmt(Math.min(angle, 180 - angle))}°`;
          explanation = 'Меньший угол между направлениями P и v.';
          break;
        }
        case 'planeAngle': {
          const angle = angle3(N, N2);
          value = `${fmt(Math.min(angle, 180 - angle))}°`;
          explanation = 'Меньший угол между нормалями плоскостей.';
          break;
        }
        case 'linePlane': {
          const q = linePlane(A, V, N, d);
          value = pair(q);
          expression = `(${q.map(fmt).join(',')})`;
          explanation = 'Подстановка A+tv в n·x+d=0 даёт t=−(n·A+d)/(n·v).';
          break;
        }
        case 'planePlane': {
          const r = planePlane(N, d, N2, d2);
          value = `r(t) = ${pair(r.point)} + t ${pair(r.direction)}`;
          expression = `param(${r.point.map((x, i) => `(${fmt(x)})+t*(${fmt(r.direction[i])})`).join(',')},-5,5)`;
          explanation =
            'Направление — векторное произведение нормалей. Начальная точка вычислена из двух уравнений плоскостей.';
          break;
        }
        case 'projectionPlane': {
          if (norm3(N) < 1e-12) throw new Error('Нормаль не может быть нулевой');
          const t = (dot3(N, P) + d) / dot3(N, N),
            q = P.map((x, i) => x - t * N[i]) as V3;
          value = pair(q);
          expression = `(${q.map(fmt).join(',')})`;
          explanation = 'Ортогональная проекция Q=P−n(n·P+d)/|n|².';
          break;
        }
        case 'projectionLine': {
          if (norm3(V) < 1e-12) throw new Error('Направление не может быть нулевым');
          const t = dot3(sub3(P, A), V) / dot3(V, V),
            q = A.map((x, i) => x + t * V[i]) as V3;
          value = pair(q);
          expression = `(${q.map(fmt).join(',')})`;
          explanation = 'Q=A+v((P−A)·v)/|v|².';
          break;
        }
        case 'triangle':
          value = String(fmt(norm3(cross3(sub3(P, A), sub3(V, A))) / 2));
          explanation = 'Площадь треугольника A,P,v = |(P−A)×(v−A)|/2.';
          break;
        case 'mixed':
          value = String(fmt(dot3(P, cross3(V, N))));
          explanation = 'Смешанное произведение P·(v×n). Модуль равен объёму параллелепипеда.';
          break;
      }
      setResult({ value, explanation, expression });
    } catch (e) {
      setResult(null);
      setError((e as Error).message);
    }
  };
  const usesP = [
      'distance',
      'pointLine',
      'pointPlane',
      'vectorAngle',
      'lineAngle',
      'projectionPlane',
      'projectionLine',
      'triangle',
      'mixed',
    ].includes(op),
    usesA = ['distance', 'pointLine', 'linePlane', 'projectionLine', 'triangle'].includes(op),
    usesV = [
      'pointLine',
      'vectorAngle',
      'lineAngle',
      'linePlane',
      'projectionLine',
      'triangle',
      'mixed',
    ].includes(op),
    usesN = [
      'pointPlane',
      'planeAngle',
      'linePlane',
      'planePlane',
      'projectionPlane',
      'mixed',
    ].includes(op),
    usesN2 = ['planeAngle', 'planePlane'].includes(op);
  return (
    <div className="geometry-workbench">
      <p className="muted">
        XYZ, вертикальная ось Z. Прямая: A+tv. Плоскость: n·(x,y,z)+d=0. Результаты вычисляются
        численно.
      </p>
      <label className="field">
        Инструмент
        <select
          value={op}
          onChange={(e) => {
            setOp(e.target.value);
            setResult(null);
          }}
        >
          {[
            ['distance', 'Расстояние между точками'],
            ['pointLine', 'Расстояние от точки до прямой'],
            ['pointPlane', 'Расстояние от точки до плоскости'],
            ['vectorAngle', 'Угол между векторами'],
            ['lineAngle', 'Угол между прямыми'],
            ['planeAngle', 'Угол между плоскостями'],
            ['linePlane', 'Пересечение прямой и плоскости'],
            ['planePlane', 'Пересечение плоскостей'],
            ['projectionPlane', 'Проекция точки на плоскость'],
            ['projectionLine', 'Проекция точки на прямую'],
            ['triangle', 'Площадь треугольника'],
            ['mixed', 'Смешанное произведение / объём'],
          ].map(([v, label]) => (
            <option key={v} value={v}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <div className="geometry-inputs">
        {usesP && (
          <label className="field">
            Точка / вектор P<input value={p} onChange={(e) => setP(e.target.value)} />
          </label>
        )}
        {usesA && (
          <label className="field">
            Точка A<input value={a} onChange={(e) => setA(e.target.value)} />
          </label>
        )}
        {usesV && (
          <label className="field">
            Направление v / точка v<input value={v} onChange={(e) => setV(e.target.value)} />
          </label>
        )}
        {usesN && (
          <label className="field">
            Нормаль n<input value={n} onChange={(e) => setN(e.target.value)} />
          </label>
        )}
        {usesN && op !== 'mixed' && (
          <label className="field">
            Коэффициент d
            <input type="number" value={d} onChange={(e) => setD(Number(e.target.value))} />
          </label>
        )}
        {usesN2 && (
          <>
            <label className="field">
              Нормаль n₂
              <input value={n2} onChange={(e) => setN2(e.target.value)} />
            </label>
            <label className="field">
              Коэффициент d₂
              <input type="number" value={d2} onChange={(e) => setD2(Number(e.target.value))} />
            </label>
          </>
        )}
      </div>
      <button className="primary" onClick={compute}>
        <Calculator size={17} />
        Вычислить
      </button>
      {error && <div className="error-box">{error}</div>}
      {result && (
        <div className="calculation-result">
          <span className="badge">Приближённый результат</span>
          <div className="geometry-result">{result.value}</div>
          <p>{result.explanation}</p>
          {result.expression && (
            <button
              className="subtle-button"
              onClick={() => {
                useStore.getState().mode('3d');
                useStore.getState().add(result.expression);
              }}
            >
              <Plus size={16} />
              Добавить результат в 3D
            </button>
          )}
        </div>
      )}
    </div>
  );
}
