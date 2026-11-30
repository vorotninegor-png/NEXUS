import type { Parameter } from '../types';
export function advanceParameter(p: Parameter, dt: number, direction = 1) {
  const range = p.max - p.min;
  if (!(range > 0) || !Number.isFinite(dt)) return { parameter: p, direction };
  let value = p.value + (direction * dt * (p.speed ?? 1) * range) / 8,
    animate = p.animate;
  const mode = p.animationMode ?? 'bounce';
  if (mode === 'loop') {
    value = p.min + ((((value - p.min) % range) + range) % range);
    direction = 1;
  } else if (mode === 'once') {
    value = Math.max(p.min, Math.min(p.max, value));
    if (value === p.max || value === p.min) animate = false;
  } else {
    if (value > p.max) {
      value = p.max - (value - p.max);
      direction = -1;
    }
    if (value < p.min) {
      value = p.min + (p.min - value);
      direction = 1;
    }
    value = Math.max(p.min, Math.min(p.max, value));
  }
  return { parameter: { ...p, value, animate }, direction };
}
