import { it, expect } from 'vitest';
import { recognize } from './handwriting';
it('matches actual strokes of a plus sign', () => {
  const result = recognize([
    [
      { x: 0, y: 50 },
      { x: 100, y: 50 },
    ],
    [
      { x: 50, y: 0 },
      { x: 50, y: 100 },
    ],
  ]);
  expect(result[0].symbol).toBe('+');
});
it('matches a minus and declines empty strokes', () => {
  expect(
    recognize([
      [
        { x: 10, y: 20 },
        { x: 100, y: 20 },
      ],
    ])[0].symbol,
  ).toBe('-');
  expect(recognize([])).toEqual([]);
});
