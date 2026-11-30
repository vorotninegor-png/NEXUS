import { it, expect } from 'vitest';
import {
  smootherstep,
  easing,
  cubicBezier,
  GraphMotion,
  revealPlot,
  chooseTransition,
  DEFAULT_MOTION,
} from './motion';
import type { PlotData, MathObject } from '../types';
const plot = (segments: PlotData['segments'], expression = 'y=x'): PlotData => ({
  id: 'p',
  segments,
  expression,
  structure: 'curve',
});
const object: MathObject = {
  id: 'p',
  name: 'p',
  expression: 'y=x',
  visible: true,
  color: '#ab8bfa',
  opacity: 1,
  width: 2,
};
it('eases smoothly with zero endpoint velocity', () => {
  expect(smootherstep(0)).toBe(0);
  expect(smootherstep(1)).toBe(1);
  expect(easing(0.001)).toBeLessThan(0.00001);
  expect(cubicBezier(0.5, 0.42, 0, 0.58, 1)).toBeCloseTo(0.5, 4);
});
it('draws by arc length instead of vertex count', () => {
  const p = plot([
    [
      [0, 0],
      [1, 0],
      [10, 0],
    ],
  ]);
  expect(revealPlot(p, 0.5).segments[0].at(-1)?.[0]).toBeCloseTo(5);
});
it('selects morph or branch split automatically', () => {
  expect(
    chooseTransition(
      plot([
        [
          [0, 0],
          [1, 1],
        ],
      ]),
      plot([
        [
          [0, 0],
          [1, 2],
        ],
      ]),
    ),
  ).toBe('morph');
  expect(
    chooseTransition(
      plot([
        [
          [0, 0],
          [1, 1],
        ],
      ]),
      plot([
        [
          [-1, -1],
          [-2, -0.5],
        ],
        [
          [1, 1],
          [2, 0.5],
        ],
      ]),
    ),
  ).toBe('split');
});
it('retargets from the actual current geometry without a jump', () => {
  const motion = new GraphMotion();
  motion.retarget(
    [
      plot([
        [
          [0, 0],
          [2, 2],
        ],
      ]),
    ],
    [object],
    DEFAULT_MOTION,
    0,
    'view',
  );
  motion.retarget(
    [
      plot(
        [
          [
            [0, 0],
            [2, 4],
          ],
        ],
        'y=x^2',
      ),
    ],
    [object],
    DEFAULT_MOTION,
    100,
  );
  const a = motion.sample(350).plots[0].segments[0].at(-1)![1];
  motion.retarget(
    [
      plot(
        [
          [
            [0, 0],
            [2, 8],
          ],
        ],
        'y=x^3',
      ),
    ],
    [object],
    DEFAULT_MOTION,
    350,
  );
  const b = motion.sample(350).plots[0].segments[0].at(-1)![1];
  expect(a).toBeCloseTo(b, 8);
  expect(motion.sample(1200).plots[0].segments[0].at(-1)![1]).toBe(8);
});
it('pauses in real time and supports reduced motion', () => {
  const m = new GraphMotion(),
    p = plot([
      [
        [0, 0],
        [2, 2],
      ],
    ]);
  m.retarget([p], [object], DEFAULT_MOTION, 0);
  m.sample(200);
  m.pause(200);
  const paused = m.sample(800).plots[0];
  expect(paused.segments[0].at(-1)![0]).toBeLessThan(2);
  m.resume(800);
  expect(m.sample(1800).plots[0].segments[0].at(-1)![0]).toBe(2);
  const noMotion = new GraphMotion();
  noMotion.retarget([p], [object], DEFAULT_MOTION, 0, 'edit', true);
  expect(noMotion.sample(0).plots[0]).toBe(p);
});
it('preserves visual progress while changing speed and finishes disabled transitions', () => {
  const m = new GraphMotion(),
    p = plot([
      [
        [0, 0],
        [2, 2],
      ],
    ]);
  m.retarget([p], [object], DEFAULT_MOTION, 0);
  const before = m.sample(300).plots[0].segments[0].at(-1)![0];
  m.retarget([p], [object], { ...DEFAULT_MOTION, appearanceSpeed: 3 }, 300);
  expect(m.sample(300).plots[0].segments[0].at(-1)![0]).toBeCloseTo(before, 7);
  m.retarget([p], [object], { ...DEFAULT_MOTION, enabled: false }, 310);
  expect(m.sample(500).active).toBe(false);
  expect(m.sample(500).plots[0].segments).toEqual(p.segments);
});
it('morph retargeting retains current endpoint velocity', () => {
  const m = new GraphMotion(),
    a = plot([
      [
        [0, 0],
        [2, 2],
      ],
    ]),
    b = plot(
      [
        [
          [0, 0],
          [2, 5],
        ],
      ],
      'y=x^2',
    ),
    c = plot(
      [
        [
          [0, 0],
          [2, 8],
        ],
      ],
      'y=x^3',
    );
  m.retarget([a], [object], DEFAULT_MOTION, 0, 'view');
  m.retarget([b], [object], DEFAULT_MOTION, 100);
  const y0 = m.sample(340).plots[0].segments[0].at(-1)![1],
    y1 = m.sample(350).plots[0].segments[0].at(-1)![1];
  m.retarget([c], [object], DEFAULT_MOTION, 350);
  const y2 = m.sample(351).plots[0].segments[0].at(-1)![1];
  expect(((y2 - y1) / (y1 - y0)) * 10).toBeCloseTo(1, 1);
});
for (const transition of ['morph', 'collapse', 'split', 'trace', 'crossfade'] as const)
  it(`finishes ${transition} with finite geometry`, () => {
    const m = new GraphMotion(),
      a = plot([
        [
          [0, 0],
          [2, 2],
        ],
      ]),
      b = plot(
        [
          [
            [0, 0],
            [2, 5],
          ],
        ],
        'y=x^2',
      );
    m.retarget([a], [object], DEFAULT_MOTION, 0, 'view');
    m.retarget([b], [object], { ...DEFAULT_MOTION, transition }, 100);
    for (let t = 100; t < 900; t += 17)
      expect(
        m
          .sample(t)
          .plots.flatMap((p) => p.segments.flat().flat())
          .every(Number.isFinite),
      ).toBe(true);
    expect(m.sample(1000).plots[0].segments).toEqual(b.segments);
  });
it('retires removed Art layers instead of abruptly deleting them', () => {
  const m = new GraphMotion(),
    a = plot([
      [
        [0, 0],
        [2, 2],
      ],
    ]);
  m.retarget([a], [object], DEFAULT_MOTION, 0, 'view');
  m.retarget([], [], DEFAULT_MOTION, 100);
  expect(m.sample(200).plots[0].visualOpacity).toBeGreaterThan(0);
  expect(m.sample(1000).plots).toHaveLength(0);
});
