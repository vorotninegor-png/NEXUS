import type { MathObject, MotionSettings, Project } from '../types';
const finite = (value: unknown, min: number, max: number) =>
  typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
const vector = (v: unknown) =>
  Array.isArray(v) && v.length === 3 && v.every((n) => finite(n, -1e8, 1e8));
export function validateMotion(raw: Partial<MotionSettings> | undefined) {
  if (raw === undefined) return;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw))
    throw new Error('Некорректные настройки движения');
  for (const key of ['appearanceSpeed', 'transformSpeed', 'parameterSpeed'] as const)
    if (raw[key] !== undefined && !finite(raw[key], 0.1, 5))
      throw new Error('Скорость движения: от 0,1× до 5×');
  for (const key of ['easeIn', 'easeOut'] as const)
    if (raw[key] !== undefined && !finite(raw[key], 0.2, 2))
      throw new Error('Некорректная плавность');
  if (raw.enabled !== undefined && typeof raw.enabled !== 'boolean')
    throw new Error('Некорректный переключатель анимации');
  const enums = {
    transition: ['smart', 'morph', 'collapse', 'split', 'trace', 'crossfade'],
    preset: ['fast', 'standard', 'smooth', 'cinematic', 'custom'],
    order: ['simultaneous', 'layers', 'added', 'center', 'edges', 'left', 'top', 'custom'],
  };
  for (const key of ['transition', 'preset', 'order'] as const)
    if (raw[key] !== undefined && !enums[key].includes(raw[key]!))
      throw new Error('Неизвестный режим движения');
}
export function validateObjectOptions(o: MathObject) {
  validateMotion(o.animation);
  if (o.domain !== undefined && (typeof o.domain !== 'string' || o.domain.length > 4000))
    throw new Error('Некорректное ограничение области');
  if (o.gradient !== undefined && !/^#[\da-f]{6}$/i.test(o.gradient))
    throw new Error('Некорректный цвет градиента');
  if (o.fill !== undefined && typeof o.fill !== 'boolean') throw new Error('Некорректная заливка');
  if (
    o.transform &&
    !['x', 'y', 'scaleX', 'scaleY', 'rotation'].every((k) =>
      finite(o.transform![k as keyof typeof o.transform], -10000, 10000),
    )
  )
    throw new Error('Некорректное преобразование рисунка');
  for (const n of [o.layer, o.artOrder])
    if (n !== undefined && !finite(n, -100000, 100000))
      throw new Error('Некорректный порядок слоёв');
  if (o.display2d && !['projection', 'section', 'hidden'].includes(o.display2d))
    throw new Error('Некорректный вид проекции');
  if (o.spatial) {
    const s = o.spatial;
    if (
      !['place', 'extrude', 'revolve', 'surface'].includes(s.operation) ||
      !['xy', 'xz', 'yz', 'custom'].includes(s.plane) ||
      !['x', 'y', 'z'].includes(s.axis) ||
      !vector(s.origin) ||
      !vector(s.normal) ||
      Math.hypot(...s.normal) < 1e-8 ||
      !finite(s.depth, -100, 100) ||
      !finite(s.angle, 0, 360) ||
      (s.rule !== undefined && (typeof s.rule !== 'string' || s.rule.length > 4000)) ||
      (s.sourceExpression !== undefined &&
        (typeof s.sourceExpression !== 'string' || s.sourceExpression.length > 24000)) ||
      (s.sourceId !== undefined && (typeof s.sourceId !== 'string' || s.sourceId.length > 128))
    )
      throw new Error('Некорректное пространственное преобразование');
  }
}
export function validateProjectOptions(p: Project) {
  if (p.workspace && !['graph', 'art'].includes(p.workspace))
    throw new Error('Неизвестная рабочая область');
  if (
    p.camera &&
    (!vector(p.camera.position) ||
      !vector(p.camera.target) ||
      !['perspective', 'orthographic'].includes(p.camera.projection) ||
      !finite(p.camera.zoom, 0.001, 1000))
  )
    throw new Error('Некорректное положение камеры');
  if (new Set(p.objects.map((o) => o.id)).size !== p.objects.length)
    throw new Error('ID математических объектов должны быть уникальны');
  validateMotion(p.settings?.motion);
  p.objects.forEach(validateObjectOptions);
}
