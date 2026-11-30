import { expect, it } from 'vitest';
import { advanceParameter } from './animation';
import type { Parameter } from '../types';
const p: Parameter = { name: 'a', value: 0.99, min: 0, max: 1, step: 0.01, animate: true };
it('bounces, loops, stops and honors speed', () => {
  expect(advanceParameter(p, 0.16).direction).toBe(-1);
  expect(advanceParameter({ ...p, animationMode: 'loop' }, 0.16).parameter.value).toBeCloseTo(0.01);
  expect(advanceParameter({ ...p, animationMode: 'once' }, 0.16).parameter.animate).toBe(false);
  expect(advanceParameter({ ...p, value: 0, speed: 2 }, 1).parameter.value).toBe(0.25);
});
