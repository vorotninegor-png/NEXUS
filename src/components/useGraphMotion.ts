import { useEffect, useRef, useState } from 'react';
import type { MathObject, MotionSettings, PlotData } from '../types';
import { GraphMotion, DEFAULT_MOTION, easing, revealPlot } from '../math/motion';
export function useGraphMotion(
  targets: PlotData[],
  objects: MathObject[],
  settings: MotionSettings | undefined,
  enabled: boolean,
  progress: number,
  presentation: boolean,
  reason: 'edit' | 'parameters' | 'view',
  paused = false,
  speed = 1,
) {
  const engine = useRef(new GraphMotion()),
    [state, setState] = useState<{ plots: PlotData[]; active: boolean }>({
      plots: [],
      active: false,
    }),
    lastEnabled = useRef(enabled),
    clock = useRef({ time: performance.now(), speed: 1 });
  const reduced =
    typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const objectMotion = JSON.stringify(objects.map((o) => [o.id, o.animation]));
  const speedRef = useRef(speed);
  speedRef.current = speed;
  useEffect(() => {
    const now = performance.now();
    engine.current.retarget(
      targets,
      objects,
      { ...DEFAULT_MOTION, ...settings, enabled: enabled && (settings?.enabled ?? true) },
      now,
      reason,
      reduced,
    );
    if (lastEnabled.current && !enabled) engine.current.finish(now);
    lastEnabled.current = enabled;
    if (paused) engine.current.pause(now);
    else engine.current.resume(now);
    setState(engine.current.sample(now, clock.current.speed));
    if (paused) return;
    let raf = 0;
    const tick = (now: number) => {
      const dt = Math.min(200, now - clock.current.time);
      clock.current.time = now;
      clock.current.speed += (speedRef.current - clock.current.speed) * (1 - Math.exp(-dt / 150));
      const state = engine.current.sample(now, clock.current.speed);
      setState(state);
      if (state.active) raf = requestAnimationFrame(tick);
    };
    clock.current.time = performance.now();
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [targets, settings, enabled, reason, paused, objectMotion, reduced]);
  const sampled = state.plots;
  const order = settings?.order ?? 'simultaneous',
    arranged = objects.filter((o) => o.visible).slice();
  if (order === 'layers') arranged.sort((a, b) => (a.layer ?? 0) - (b.layer ?? 0));
  if (order === 'custom') arranged.sort((a, b) => (a.artOrder ?? 0) - (b.artOrder ?? 0));
  if (['center', 'edges', 'left', 'top'].includes(order)) {
    const anchor = (o: MathObject) =>
      targets.find((p) => p.id === o.id)?.anchor ||
      targets.find((p) => p.id === o.id)?.segments[0]?.[0] || [0, 0];
    arranged.sort((a, b) => {
      const x = anchor(a),
        y = anchor(b);
      return order === 'left'
        ? x[0] - y[0]
        : order === 'top'
          ? y[1] - x[1]
          : (Math.hypot(...x) - Math.hypot(...y)) * (order === 'edges' ? -1 : 1);
    });
  }
  const sequential = presentation || order !== 'simultaneous';
  return {
    plots: sampled.map((p) => {
      const index = arranged.findIndex((o) => o.id === p.id),
        phase = sequential
          ? Math.max(0, Math.min(1, progress * arranged.length - index))
          : progress;
      return progress < 1 && !reduced
        ? revealPlot(p, easing(phase, settings?.easeIn, settings?.easeOut))
        : p;
    }),
    active: state.active && !paused,
  };
}
