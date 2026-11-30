import type { MathObject, MotionSettings, PlotData, TransitionMode, Vec2 } from '../types';
export const DEFAULT_MOTION: MotionSettings = {
  enabled: true,
  appearanceSpeed: 1,
  transformSpeed: 1,
  parameterSpeed: 1,
  easeIn: 1,
  easeOut: 1,
  transition: 'smart',
  preset: 'standard',
  order: 'simultaneous',
};
export const MOTION_PRESETS: Record<string, Partial<MotionSettings>> = {
  fast: { appearanceSpeed: 1.6, transformSpeed: 1.6, easeIn: 0.8, easeOut: 0.8 },
  standard: { appearanceSpeed: 1, transformSpeed: 1, easeIn: 1, easeOut: 1 },
  smooth: { appearanceSpeed: 0.75, transformSpeed: 0.8, easeIn: 1.25, easeOut: 1.25 },
  cinematic: { appearanceSpeed: 0.5, transformSpeed: 0.6, easeIn: 1.5, easeOut: 1.6 },
};
export const clamp01 = (t: number) => Math.max(0, Math.min(1, t));
// Exact critically damped motion: retargeting preserves both position and velocity.
export class MotionVector {
  value: number[];
  velocity: number[];
  target: number[];
  private last: number;
  private omega = 12;
  constructor(value: number[], now = 0) {
    this.value = [...value];
    this.velocity = value.map(() => 0);
    this.target = [...value];
    this.last = now;
  }
  retarget(target: number[], now: number, duration = 900) {
    this.sample(now);
    if (target.length !== this.value.length) {
      this.snap(target, now);
      return;
    }
    this.target = [...target];
    this.omega = 12 / Math.max(0.08, duration / 1000);
  }
  snap(target: number[], now: number) {
    this.value = [...target];
    this.target = [...target];
    this.velocity = target.map(() => 0);
    this.last = now;
  }
  shiftTime(delta: number) {
    this.last += delta;
  }
  sample(now: number) {
    const dt = Math.max(0, (now - this.last) / 1000),
      decay = Math.exp(-this.omega * dt);
    this.last = now;
    let active = false;
    for (let i = 0; i < this.value.length; i++) {
      const y = this.value[i] - this.target[i],
        v = this.velocity[i],
        b = v + this.omega * y;
      this.value[i] = this.target[i] + (y + b * dt) * decay;
      this.velocity[i] = (v - this.omega * b * dt) * decay;
      if (Math.abs(this.value[i] - this.target[i]) > 1e-5 || Math.abs(this.velocity[i]) > 1e-4)
        active = true;
    }
    if (!active) {
      this.value = [...this.target];
      this.velocity.fill(0);
    }
    return { value: this.value, active };
  }
}
export const smootherstep = (t: number) => {
  const p = clamp01(t);
  return p * p * p * (p * (p * 6 - 15) + 10);
};
export function easing(t: number, start = 1, end = 1) {
  const p = clamp01(t),
    a = Math.pow(p, Math.max(0.2, start)),
    b = Math.pow(1 - p, Math.max(0.2, end));
  return smootherstep(a / (a + b || 1));
}
export function cubicBezier(t: number, x1: number, y1: number, x2: number, y2: number) {
  const curve = (v: number, a: number, b: number) =>
    3 * (1 - v) ** 2 * v * a + 3 * (1 - v) * v * v * b + v ** 3;
  let lo = 0,
    hi = 1,
    u = t;
  for (let i = 0; i < 20; i++) {
    u = (lo + hi) / 2;
    if (curve(u, x1, x2) < t) lo = u;
    else hi = u;
  }
  return curve(u, y1, y2);
}
export function motionSettings(
  global?: Partial<MotionSettings>,
  object?: MathObject,
): MotionSettings {
  return {
    ...DEFAULT_MOTION,
    ...global,
    ...object?.animation,
    enabled: (global?.enabled ?? true) && (object?.animation?.enabled ?? true),
  };
}
export function arcLength(points: Vec2[]) {
  let total = 0;
  const lengths = [0];
  for (let i = 1; i < points.length; i++) {
    total += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
    lengths.push(total);
  }
  return { total, lengths };
}
export function resample(points: Vec2[], count = 180): Vec2[] {
  if (!points.length) return [];
  if (points.length === 1) return Array.from({ length: count }, () => [...points[0]] as Vec2);
  const { total, lengths } = arcLength(points);
  if (total < 1e-12) return Array.from({ length: count }, () => [...points[0]] as Vec2);
  let j = 1;
  return Array.from({ length: count }, (_, i) => {
    const target = (total * i) / (count - 1);
    while (j < lengths.length - 1 && lengths[j] < target) j++;
    const p = points[j - 1],
      q = points[j],
      f = (target - lengths[j - 1]) / (lengths[j] - lengths[j - 1] || 1);
    return [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f] as Vec2;
  });
}
export function trimArc(points: Vec2[], fraction: number): Vec2[] {
  if (!points.length || fraction <= 0) return [];
  if (fraction >= 1) return points;
  const { total, lengths } = arcLength(points),
    target = total * fraction;
  let i = 1;
  while (i < lengths.length && lengths[i] < target) i++;
  if (i >= points.length) return points;
  const a = points[i - 1],
    b = points[i],
    f = (target - lengths[i - 1]) / (lengths[i] - lengths[i - 1] || 1);
  return [...points.slice(0, i), [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]];
}
function anchorFor(p: PlotData): Vec2 {
  if (p.anchor?.every(Number.isFinite)) return p.anchor;
  const points = p.segments.flat();
  if (!points.length) return p.points?.[0] || [0, 0];
  const center: Vec2 = [
    points.reduce((s, v) => s + v[0], 0) / points.length,
    points.reduce((s, v) => s + v[1], 0) / points.length,
  ];
  return points.reduce(
    (best, v) =>
      Math.hypot(v[0] - center[0], v[1] - center[1]) <
      Math.hypot(best[0] - center[0], best[1] - center[1])
        ? v
        : best,
    points[0],
  );
}
function scalePlot(p: PlotData, f: number): PlotData {
  const anchor = anchorFor(p),
    map = (point: Vec2): Vec2 => [
      anchor[0] + (point[0] - anchor[0]) * f,
      anchor[1] + (point[1] - anchor[1]) * f,
    ];
  return {
    ...p,
    segments: p.segments.map((s) => s.map(map)),
    fill: p.fill?.map((s) => s.map(map)),
    points: p.points?.map(map),
  };
}
export function revealPlot(plot: PlotData, fraction: number, sequential = false): PlotData {
  const p = clamp01(fraction);
  if (p >= 1) return plot;
  if (p <= 0) return { ...plot, segments: [], points: [], fill: [], visualOpacity: 0 };
  const segments = plot.segments.map((s, i) => {
    const t = sequential ? clamp01(p * plot.segments.length - i) : p;
    if ((plot.structure === 'line' || plot.structure === 'parabola') && s.length > 3) {
      const anchor = anchorFor(plot);
      let k = 0;
      for (let j = 1; j < s.length; j++)
        if (
          Math.hypot(s[j][0] - anchor[0], s[j][1] - anchor[1]) <
          Math.hypot(s[k][0] - anchor[0], s[k][1] - anchor[1])
        )
          k = j;
      const left = trimArc(s.slice(0, k + 1).reverse(), t).reverse(),
        right = trimArc(s.slice(k), t);
      return [...left, ...right.slice(1)];
    }
    return trimArc(s, t);
  });
  return {
    ...plot,
    segments,
    points:
      plot.structure === 'point'
        ? plot.points
        : plot.points?.slice(0, Math.ceil((plot.points?.length || 0) * p)),
    fill: plot.fill?.slice(0, Math.ceil((plot.fill?.length || 0) * p)),
    visualOpacity: (plot.visualOpacity ?? 1) * (plot.raster || plot.structure === 'point' ? p : 1),
  };
}
function closed(s: Vec2[]) {
  return s.length > 4 && Math.hypot(s[0][0] - s.at(-1)![0], s[0][1] - s.at(-1)![1]) < 0.05;
}
export function chooseTransition(
  from: PlotData,
  to: PlotData,
  mode: TransitionMode = 'smart',
): TransitionMode {
  if (mode !== 'smart') return mode;
  if (from.raster || to.raster || from.structure === 'field' || to.structure === 'field')
    return 'crossfade';
  if (from.segments.length !== to.segments.length) return 'split';
  if (from.segments.some((s, i) => closed(s) !== closed(to.segments[i]))) return 'collapse';
  return from.segments.length > 0 ? 'morph' : 'crossfade';
}
function matchCurves(from: PlotData, to: PlotData) {
  const remaining = from.segments.map((s) => s);
  return to.segments.map((target) => {
    const center = (s: Vec2[]) => s[Math.floor(s.length / 2)] || [0, 0],
      c = center(target);
    let best = 0;
    remaining.forEach((s, i) => {
      const a = center(s),
        b = center(remaining[best]);
      if (Math.hypot(a[0] - c[0], a[1] - c[1]) < Math.hypot(b[0] - c[0], b[1] - c[1])) best = i;
    });
    const source = remaining.splice(best, 1)[0] || [anchorFor(from)],
      n = Math.min(512, Math.max(96, target.length, source.length)),
      a = resample(source, n),
      b = resample(target, n);
    if (closed(target) && closed(source)) {
      const size = n - 1;
      let offset = 0,
        reverse = false,
        error = Infinity;
      for (const rev of [false, true])
        for (let shift = 0; shift < size; shift += Math.max(1, Math.floor(size / 64))) {
          let score = 0;
          for (let i = 0; i < size; i += 8) {
            const j = (rev ? shift - i + size * 2 : i + shift) % size;
            score += (a[j][0] - b[i][0]) ** 2 + (a[j][1] - b[i][1]) ** 2;
          }
          if (score < error) {
            error = score;
            offset = shift;
            reverse = rev;
          }
        }
      const aligned = Array.from(
        { length: n },
        (_, i) => a[(reverse ? offset - i + size * 3 : i + offset) % size],
      );
      return { a: aligned, b };
    }
    const distance = (p: Vec2, q: Vec2) => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2;
    if (
      distance(a[0], b[0]) + distance(a.at(-1)!, b.at(-1)!) >
      distance(a.at(-1)!, b[0]) + distance(a[0], b.at(-1)!)
    )
      a.reverse();
    return { a, b };
  });
}
interface Track {
  from: PlotData[];
  target: PlotData;
  start: number;
  elapsed: number;
  duration: number;
  settings: MotionSettings;
  mode: TransitionMode | 'appear';
  pairs?: ReturnType<typeof matchCurves>;
  paused: boolean;
  retiring?: boolean;
  velocity?: Vec2[][];
}
export class GraphMotion {
  private tracks = new Map<string, Track>();
  retarget(
    targets: PlotData[],
    objects: MathObject[],
    global: Partial<MotionSettings> | undefined,
    now: number,
    reason: 'edit' | 'parameters' | 'view' = 'edit',
    reduced = false,
  ) {
    const ids = new Set(targets.map((p) => p.id));
    for (const [id, track] of this.tracks)
      if (!ids.has(id) && !track.retiring) {
        if (reason === 'view' || reduced) {
          this.tracks.delete(id);
          continue;
        }
        track.from = this.sampleTrack(track, now);
        track.elapsed = 0;
        track.start = now;
        track.duration = 650 / track.settings.transformSpeed;
        track.retiring = true;
      }
    targets.forEach((target) => {
      const object = objects.find((o) => o.id === target.id),
        settings = motionSettings(global, object),
        old = this.tracks.get(target.id);
      if (target.pending && old) return;
      if (old && old.target === target) {
        if (reduced) {
          old.duration = 0;
          old.elapsed = 0;
          old.from = [];
          return;
        }
        const was = old.settings;
        if (was.enabled && !settings.enabled) this.finishTrack(old, now);
        else if (old.duration) {
          const ratio =
            old.mode === 'appear'
              ? was.appearanceSpeed / settings.appearanceSpeed
              : was.transformSpeed / settings.transformSpeed;
          old.duration *= ratio;
          old.elapsed *= ratio;
        }
        old.settings = settings;
        return;
      }
      target.style = object;
      const current = old ? this.sampleTrack(old, now) : [];
      const previous = old ? this.sampleTrack(old, now - 8) : [];
      if (reason === 'view' || reduced || (!settings.enabled && !old)) {
        this.tracks.set(target.id, {
          from: [],
          target,
          start: now,
          elapsed: 0,
          duration: 0,
          settings,
          mode: 'appear',
          paused: false,
        });
        return;
      }
      const same = old?.target.expression === target.expression && reason !== 'parameters';
      if (same && old && JSON.stringify(old.target.segments) === JSON.stringify(target.segments)) {
        old.target = target;
        return;
      }
      const mode =
        current.length === 0
          ? 'appear'
          : current.length > 1
            ? 'crossfade'
            : chooseTransition(current[0], target, settings.transition);
      const duration = !settings.enabled
        ? 100
        : mode === 'appear'
          ? 950 / settings.appearanceSpeed
          : 650 / settings.transformSpeed;
      const track: Track = {
        from: current.filter((p) => (p.visualOpacity ?? 1) > 0.015).slice(-4),
        target,
        start: now,
        elapsed: 0,
        duration,
        settings,
        mode,
        paused: false,
      };
      if (
        mode === 'morph' &&
        track.from.length === 1 &&
        track.from[0].segments.length === target.segments.length
      ) {
        track.pairs = matchCurves(track.from[0], target);
        if (
          previous.length === 1 &&
          current.length === 1 &&
          previous[0].segments.length === current[0].segments.length &&
          old &&
          old.elapsed < old.duration
        ) {
          const prior = matchCurves(previous[0], current[0]);
          track.velocity = prior.map(({ a, b }, index) => {
            const v = b.map((p, i) => [(p[0] - a[i][0]) / 8, (p[1] - a[i][1]) / 8] as Vec2);
            const count = track.pairs![index].a.length;
            return Array.from(
              { length: count },
              (_, i) => v[Math.round((i * (v.length - 1)) / (count - 1))],
            );
          });
        }
      } else if (mode === 'morph') track.mode = 'crossfade';
      this.tracks.set(target.id, track);
    });
  }
  sample(now: number, speed = 1) {
    const plots: PlotData[] = [];
    let active = false;
    for (const [id, track] of this.tracks) {
      if (track.duration && track.elapsed < track.duration && !track.paused) {
        track.elapsed = Math.min(
          track.duration,
          track.elapsed + Math.max(0, now - track.start) * speed,
        );
        active ||= track.elapsed < track.duration;
      }
      track.start = now;
      if (track.retiring && track.elapsed >= track.duration) {
        this.tracks.delete(id);
        continue;
      }
      plots.push(...this.sampleTrack(track, now));
    }
    return { plots, active };
  }
  private sampleTrack(track: Track, now: number): PlotData[] {
    const raw = track.duration
        ? clamp01((track.elapsed + (track.paused ? 0 : now - track.start)) / track.duration)
        : 1,
      t = easing(raw, track.settings.easeIn, track.settings.easeOut),
      target = track.target;
    if (track.retiring)
      return track.from.map((p) => ({
        ...scalePlot(p, 1 - t),
        visualOpacity: (p.visualOpacity ?? 1) * (1 - t),
      }));
    if (t >= 1) return [target];
    if (track.mode === 'appear') return [revealPlot(target, t, track.settings.order === 'added')];
    const old = track.from.map((p) => ({ ...p, visualOpacity: (p.visualOpacity ?? 1) * (1 - t) }));
    if (track.mode === 'morph' && track.pairs)
      return [
        {
          ...target,
          segments: track.pairs.map(({ a, b }, branch) =>
            a.map((p, i) => {
              const v = track.velocity?.[branch]?.[i] || [0, 0],
                h = raw * (1 - raw) ** 3 * track.duration;
              return [
                p[0] + (b[i][0] - p[0]) * t + v[0] * h,
                p[1] + (b[i][1] - p[1]) * t + v[1] * h,
              ] as Vec2;
            }),
          ),
          fill: t > 0.5 ? target.fill : track.from[0].fill,
          visualOpacity: 1,
        },
      ];
    if (track.mode === 'trace')
      return [
        ...old.map((p) => revealPlot(p, 1 - t)),
        revealPlot({ ...target, visualOpacity: t }, t),
      ];
    if (track.mode === 'collapse')
      return t < 0.5
        ? track.from.map((p) => ({
            ...scalePlot(p, 1 - t * 2),
            visualOpacity: (p.visualOpacity ?? 1) * (1 - t * 2),
          }))
        : [{ ...scalePlot(target, (t - 0.5) * 2), visualOpacity: (t - 0.5) * 2 }];
    if (track.mode === 'split')
      return [
        ...old.map((p) => scalePlot(p, 1 - t)),
        { ...scalePlot(target, t), visualOpacity: t },
      ];
    return [...old, { ...target, visualOpacity: t }];
  }
  finish(now: number) {
    for (const track of this.tracks.values()) {
      this.finishTrack(track, now);
    }
  }
  private finishTrack(track: Track, now: number) {
    track.from = this.sampleTrack(track, now);
    track.elapsed = 0;
    track.start = now;
    track.duration = 100;
    track.mode = 'crossfade';
  }
  pause(now: number) {
    this.sample(now);
    for (const track of this.tracks.values()) track.paused = true;
  }
  resume(now: number) {
    for (const track of this.tracks.values()) {
      track.paused = false;
      track.start = now;
    }
  }
  get size() {
    return this.tracks.size;
  }
}
