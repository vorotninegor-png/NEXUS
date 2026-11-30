import { useEffect, useRef, useState } from 'react';
import { useStore, makeObject } from '../state/store';
import { describe, explicit, roots, safeCompile, splitTop } from '../math/engine';
import { useGraphWorker } from './useGraphWorker';
import { useGraphMotion } from './useGraphMotion';
import { prepareEnvironment } from '../math/environment';
import type { Vec2, Viewport } from '../types';
import type { GeometryFeature } from '../math/geometry';
export interface AnalysisOverlay {
  kind: 'integral' | 'tangent' | 'area' | 'between' | 'normal';
  a: number;
  b: number;
  expression?: string;
}
export function Plot2D({
  progress = 1,
  overlay,
  onErrors,
  tool = 'move',
  svgRef,
  presentation = false,
  highlight,
  active = true,
}: {
  progress?: number;
  active?: boolean;
  highlight?: GeometryFeature | null;
  presentation?: boolean;
  overlay?: AnalysisOverlay | null;
  onErrors: (errors: Record<string, string>) => void;
  tool?: string;
  svgRef: React.RefObject<string>;
}) {
  const canvas = useRef<HTMLCanvasElement>(null),
    host = useRef<HTMLDivElement>(null),
    rasterCache = useRef(new Map<Uint8ClampedArray, HTMLCanvasElement>());
  const [size, setSize] = useState({ w: 800, h: 600 }),
    [pointer, setPointer] = useState<Vec2 | null>(null),
    [measurement, setMeasurement] = useState<Vec2[]>([]);
  const project = useStore((s) => s.project),
    selected = useStore((s) => s.selected);
  const { viewport: view, settings } = project;
  const scope = Object.fromEntries(project.parameters.map((p) => [p.name, p.value]));
  const inkStroke = useRef<Vec2[]>([]),
    [labelDraft, setLabelDraft] = useState<{ position: Vec2; text: string } | null>(null);
  const pointers = useRef(new Map<number, Vec2>()),
    drag = useRef<{
      start: Vec2;
      view: Viewport;
      pointId?: string;
      distance?: number;
      center?: Vec2;
    } | null>(null);
  useEffect(() => {
    const ob = new ResizeObserver((entries) => {
      const b = entries[0].contentRect;
      setSize({ w: b.width, h: b.height });
    });
    if (host.current) ob.observe(host.current);
    return () => ob.disconnect();
  }, []);
  const [transitionPaused, setTransitionPaused] = useState(false);
  const calculation = useGraphWorker(project, size.w, size.h, onErrors, active);
  const visual = useGraphMotion(
    calculation.plots,
    project.objects,
    settings.motion,
    settings.animations,
    progress,
    presentation,
    calculation.reason,
    transitionPaused,
  );
  const plots = visual.plots;
  const screen = (p: Vec2): Vec2 => [
    size.w / 2 + (p[0] - view.x) * view.scale,
    size.h / 2 - (p[1] - view.y) * view.scale * view.ratio,
  ];
  const world = (p: Vec2, v = view): Vec2 => [
    v.x + (p[0] - size.w / 2) / v.scale,
    v.y - (p[1] - size.h / 2) / (v.scale * v.ratio),
  ];
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const dpr = Math.min(devicePixelRatio, settings.quality === 'low' ? 1 : 2);
    if (el.width !== Math.round(size.w * dpr) || el.height !== Math.round(size.h * dpr)) {
      el.width = Math.round(size.w * dpr);
      el.height = Math.round(size.h * dpr);
    }
    const ctx = el.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const dark = settings.theme === 'dark';
    ctx.clearRect(0, 0, size.w, size.h);
    ctx.fillStyle = dark ? '#131418' : '#fbfbfe';
    ctx.fillRect(0, 0, size.w, size.h);
    const svg: string[] = [
      `<svg xmlns="http://www.w3.org/2000/svg" width="${size.w}" height="${size.h}" viewBox="0 0 ${size.w} ${size.h}">`,
    ];
    const stepFor = (scale: number) => {
      const raw = 90 / scale,
        base = 10 ** Math.floor(Math.log10(raw)),
        n = raw / base;
      return (n < 1.5 ? 1 : n < 3.5 ? 2 : n < 7.5 ? 5 : 10) * base;
    };
    const step = stepFor(view.scale),
      ystep = stepFor(view.scale * view.ratio),
      xmin = view.x - size.w / 2 / view.scale,
      xmax = view.x + size.w / 2 / view.scale,
      ymin = view.y - size.h / 2 / view.scale / view.ratio,
      ymax = view.y + size.h / 2 / view.scale / view.ratio;
    const line = (a: Vec2, b: Vec2, color: string, width = 1) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(...a);
      ctx.lineTo(...b);
      ctx.stroke();
    };
    if (settings.grid) {
      for (let x = Math.ceil(xmin / (step / 5)) * (step / 5); x < xmax; x += step / 5) {
        const px = screen([x, 0])[0];
        line([px, 0], [px, size.h], dark ? '#1d1e24' : '#f0f0f7', 0.7);
      }
      for (let y = Math.ceil(ymin / (ystep / 5)) * (ystep / 5); y < ymax; y += ystep / 5) {
        const py = screen([0, y])[1];
        line([0, py], [size.w, py], dark ? '#1d1e24' : '#f0f0f7', 0.7);
      }
      for (let x = Math.ceil(xmin / step) * step; x < xmax; x += step) {
        const px = screen([x, 0])[0];
        line([px, 0], [px, size.h], dark ? '#2b2b34' : '#e2e3ee', 0.8);
      }
      for (let y = Math.ceil(ymin / ystep) * ystep; y < ymax; y += ystep) {
        const py = screen([0, y])[1];
        line([0, py], [size.w, py], dark ? '#2b2b34' : '#e2e3ee', 0.8);
      }
    }
    const origin = screen([0, 0]);
    line([0, origin[1]], [size.w, origin[1]], dark ? '#55545f' : '#b9b8cc');
    line([origin[0], 0], [origin[0], size.h], dark ? '#55545f' : '#b9b8cc');
    if (settings.labels) {
      ctx.font = '12px Inter, Segoe UI, sans-serif';
      ctx.fillStyle = dark ? '#777783' : '#808099';
      for (let x = Math.ceil(xmin / step) * step; x < xmax; x += step) {
        if (Math.abs(x) < step * 0.01) continue;
        const px = screen([x, 0])[0];
        ctx.fillText(
          Number(x.toPrecision(5)).toString(),
          px + 5,
          Math.max(20, Math.min(size.h - 10, origin[1] + 21)),
        );
      }
      for (let y = Math.ceil(ymin / ystep) * ystep; y < ymax; y += ystep) {
        if (Math.abs(y) < ystep * 0.01) continue;
        ctx.fillText(
          Number(y.toPrecision(5)).toString(),
          Math.max(10, Math.min(size.w - 35, origin[0] + 10)),
          screen([0, y])[1] - 8,
        );
      }
      ctx.font = 'italic 15px Georgia';
      ctx.fillText('x', size.w - 25, Math.max(24, Math.min(size.h - 10, origin[1] - 12)));
      ctx.fillText('y', Math.max(10, Math.min(size.w - 25, origin[0] + 14)), 22);
    }
    const drawPath = (
      points: Vec2[],
      color: string,
      width: number,
      opacity: number,
      close = false,
    ) => {
      if (!points.length) return;
      ctx.beginPath();
      const pts = points.map(screen);
      ctx.moveTo(...pts[0]);
      pts.slice(1).forEach((p) => ctx.lineTo(...p));
      if (close) ctx.closePath();
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.globalAlpha = opacity;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      if (close) ctx.fill();
      else ctx.stroke();
      ctx.globalAlpha = 1;
    };
    if (overlay) {
      const o = project.objects.find((o) => o.id === selected);
      if (o)
        try {
          const f = explicit(o.expression, scope, settings.radians);
          if (
            overlay.kind === 'integral' ||
            overlay.kind === 'area' ||
            overlay.kind === 'between'
          ) {
            const end = overlay.a + (overlay.b - overlay.a) * progress,
              ps: Vec2[] = [[overlay.a, 0]];
            for (let i = 0; i <= 240; i++) {
              const x = overlay.a + ((end - overlay.a) * i) / 240;
              ps.push([x, f(x)]);
            }
            if (overlay.kind === 'between' && overlay.expression) {
              const g = explicit(overlay.expression, scope, settings.radians);
              ps.shift();
              for (let i = 240; i >= 0; i--) {
                const x = overlay.a + ((end - overlay.a) * i) / 240;
                ps.push([x, g(x)]);
              }
            } else ps.push([end, 0]);
            ctx.fillStyle = o.color;
            drawPath(ps, o.color, 1, 0.17, true);
          } else {
            const x = overlay.a + (overlay.b - overlay.a) * progress,
              y = f(x),
              derivative = (f(x + 1e-5) - f(x - 1e-5)) / 2e-5,
              slope = overlay.kind === 'normal' ? -1 / derivative : derivative;
            ctx.setLineDash([7, 6]);
            drawPath(
              overlay.kind === 'normal' && Math.abs(derivative) < 1e-8
                ? [
                    [x, ymin],
                    [x, ymax],
                  ]
                : [
                    [xmin, y + slope * (xmin - x)],
                    [xmax, y + slope * (xmax - x)],
                  ],
              o.color,
              1.5,
              0.8,
            );
            ctx.setLineDash([]);
            const p = screen([x, y]);
            ctx.fillStyle = o.color;
            ctx.beginPath();
            ctx.arc(...p, 6, 0, Math.PI * 2);
            ctx.fill();
          }
        } catch {
          /* unavailable for this object */
        }
    }
    for (const plot of [...plots].sort(
      (a, b) =>
        (project.objects.find((o) => o.id === a.id)?.layer ?? a.style?.layer ?? 0) -
        (project.objects.find((o) => o.id === b.id)?.layer ?? b.style?.layer ?? 0),
    )) {
      const objectProgress = 1;
      const o = project.objects.find((o) => o.id === plot.id) || plot.style;
      if (!o || !o.visible || objectProgress <= 0) continue;
      const opacity = o.opacity * (plot.visualOpacity ?? 1);
      if (plot.raster) {
        let bitmap = rasterCache.current.get(plot.raster.pixels);
        if (!bitmap) {
          bitmap = document.createElement('canvas');
          bitmap.width = plot.raster.width;
          bitmap.height = plot.raster.height;
          bitmap
            .getContext('2d')!
            .putImageData(
              new ImageData(
                new Uint8ClampedArray(plot.raster.pixels),
                plot.raster.width,
                plot.raster.height,
              ),
              0,
              0,
            );
          rasterCache.current.set(plot.raster.pixels, bitmap);
          if (rasterCache.current.size > 4)
            rasterCache.current.delete(rasterCache.current.keys().next().value!);
        }
        ctx.globalAlpha = opacity;
        ctx.drawImage(bitmap, 0, 0, size.w, size.h);
        bitmap.dataset.exportUri ||= bitmap.toDataURL('image/png');
        svg.push(
          `<image href="${bitmap.dataset.exportUri}" width="${size.w}" height="${size.h}" opacity="${opacity}"/>`,
        );
        ctx.globalAlpha = 1;
        continue;
      }
      if (o.kind === 'label' && o.position) {
        const xy = screen(o.position),
          text = o.expression;
        ctx.font = '15px Segoe UI';
        ctx.fillStyle = o.color;
        ctx.globalAlpha = opacity;
        ctx.fillText(text, xy[0], xy[1]);
        ctx.globalAlpha = 1;
        const xml = text
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;');
        svg.push(
          `<text x="${xy[0]}" y="${xy[1]}" fill="${o.color}" font-size="15" font-family="sans-serif">${xml}</text>`,
        );
        continue;
      }
      ctx.fillStyle = o.color;
      if (o.fill && plot.closed) {
        let fill = o.color;
        if (o.gradient) {
          const gradient = ctx.createLinearGradient(0, size.h, size.w, 0);
          gradient.addColorStop(0, o.color);
          gradient.addColorStop(1, o.gradient);
          ctx.fillStyle = gradient;
          const id = `gradient${svg.length}`;
          svg.push(
            `<defs><linearGradient id="${id}" x1="0" y1="1" x2="1" y2="0"><stop stop-color="${o.color}"/><stop offset="1" stop-color="${o.gradient}"/></linearGradient></defs>`,
          );
          fill = `url(#${id})`;
        }
        ctx.beginPath();
        let path = '';
        for (const seg of plot.segments) {
          if (seg.length < 3) continue;
          const pts = seg.map(screen);
          ctx.moveTo(...pts[0]);
          pts.slice(1).forEach((p) => ctx.lineTo(...p));
          ctx.closePath();
          path += `M${pts.map((p) => p.map((v) => v.toFixed(2)).join(',')).join(' L')}Z `;
        }
        ctx.globalAlpha = opacity * 0.8;
        ctx.fill('evenodd');
        ctx.globalAlpha = 1;
        svg.push(
          `<path d="${path}" fill="${fill}" fill-rule="evenodd" opacity="${opacity * 0.8}"/>`,
        );
      }
      plot.fill?.forEach((ps) => {
        drawPath(ps, o.color, 0, opacity * 0.11, true);
        svg.push(
          `<polygon points="${ps
            .map(screen)
            .map((p) => p.map((v) => v.toFixed(2)).join(','))
            .join(' ')}" fill="${o.color}" opacity="${opacity * 0.11}"/>`,
        );
      });
      if (settings.glow) {
        ctx.shadowColor = o.color;
        ctx.shadowBlur = 11;
      }
      let total = plot.segments.reduce((n, s) => n + s.length, 0) * objectProgress;
      for (const segment of plot.segments) {
        const ps = segment.slice(0, Math.max(0, Math.ceil(total)));
        total -= segment.length;
        if (ps.length < 2) continue;
        drawPath(ps, o.color, o.width, opacity);
        const pts = ps.map(screen);
        svg.push(
          `<path d="M${pts.map((p) => p.map((v) => v.toFixed(2)).join(',')).join(' L')}" fill="none" stroke="${o.color}" stroke-width="${o.width}" opacity="${opacity}"/>`,
        );
      }
      ctx.shadowBlur = 0;
      if (describe(o.expression).kind === 'vector' && plot.segments[0]?.length >= 2) {
        const seg = plot.segments[0],
          a = screen(seg[0]),
          b = screen(seg.at(-1)!),
          angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
        drawPath(
          [
            world([b[0] - 12 * Math.cos(angle - 0.45), b[1] - 12 * Math.sin(angle - 0.45)]),
            world(b),
            world([b[0] - 12 * Math.cos(angle + 0.45), b[1] - 12 * Math.sin(angle + 0.45)]),
          ],
          o.color,
          o.width,
          opacity,
        );
      }
      for (const p of project.workspace === 'art' && plot.segments.length
        ? []
        : plot.points || []) {
        ctx.globalAlpha = opacity;
        if (!p.every(Number.isFinite)) continue;
        const pos = screen(p);
        ctx.beginPath();
        ctx.arc(...pos, 6, 0, Math.PI * 2);
        ctx.fillStyle = o.color;
        ctx.fill();
        ctx.strokeStyle = dark ? '#131418' : 'white';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.font = '13px Segoe UI';
        ctx.fillStyle = o.color;
        if (settings.labels)
          ctx.fillText(
            `(${p.map((n) => Number(n.toFixed(2))).join('; ')})`,
            pos[0] + 12,
            pos[1] - 12,
          );
        svg.push(
          `<circle cx="${pos[0]}" cy="${pos[1]}" r="5" fill="${o.color}" opacity="${opacity}"/>`,
        );
        ctx.globalAlpha = 1;
      }
    }
    // Roots and intersections are calculated from the actual functions.
    if (tool === 'inspect') {
      const env = prepareEnvironment(project.objects, scope, 150);
      const functions = project.objects.filter(
        (o) => o.visible && !o.kind && describe(o.expression).kind === 'explicit',
      );
      const interests: Vec2[] = [];
      try {
        for (const o of functions) {
          const f = explicit(o.expression, scope, settings.radians, env);
          roots(f, xmin, xmax, 250).forEach((x) => interests.push([x, 0]));
        }
        for (let i = 0; i < functions.length; i++)
          for (let j = i + 1; j < functions.length; j++) {
            const f = explicit(functions[i].expression, scope, settings.radians, env),
              g = explicit(functions[j].expression, scope, settings.radians, env);
            roots((x) => f(x) - g(x), xmin, xmax, 220).forEach((x) => interests.push([x, f(x)]));
          }
      } catch {
        /* Invalid or expensive expressions keep their last valid drawing. */
      }
      for (const p of interests) {
        const pos = screen(p);
        ctx.beginPath();
        ctx.arc(...pos, 4, 0, Math.PI * 2);
        ctx.fillStyle = dark ? '#fff' : '#252333';
        ctx.fill();
        ctx.font = '11px Segoe UI';
        ctx.fillText(`(${p.map((v) => v.toFixed(2)).join('; ')})`, pos[0] + 9, pos[1] - 9);
      }
    }
    if (measurement.length) {
      drawPath(measurement, '#d6c6ff', 1.5, 1);
      for (const p of measurement) {
        const xy = screen(p);
        ctx.beginPath();
        ctx.arc(...xy, 4, 0, Math.PI * 2);
        ctx.fillStyle = '#b69bff';
        ctx.fill();
      }
      if (measurement.length === 2) {
        const d = Math.hypot(
          measurement[1][0] - measurement[0][0],
          measurement[1][1] - measurement[0][1],
        );
        ctx.fillStyle = dark ? 'white' : '#222';
        ctx.font = '14px Segoe UI';
        const middle = screen([
          (measurement[0][0] + measurement[1][0]) / 2,
          (measurement[0][1] + measurement[1][1]) / 2,
        ]);
        ctx.fillText(`d ≈ ${d.toFixed(4)}`, middle[0] + 10, middle[1] - 12);
      }
    }
    if (highlight) {
      ctx.strokeStyle = '#f1dc9f';
      ctx.fillStyle = '#f1dc9f';
      ctx.setLineDash([7, 6]);
      for (const l of highlight.lines || []) {
        drawPath(
          [
            [l.origin[0] - l.direction[0] * 1000, l.origin[1] - l.direction[1] * 1000],
            [l.origin[0] + l.direction[0] * 1000, l.origin[1] + l.direction[1] * 1000],
          ],
          '#f1dc9f',
          1.4,
          0.9,
        );
      }
      ctx.setLineDash([]);
      for (const p of highlight.points || []) {
        const xy = screen(p);
        ctx.beginPath();
        ctx.arc(...xy, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#131418';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.font = '12px Segoe UI';
        ctx.fillText(
          highlight.label + ' (' + p.map((v) => Number(v.toFixed(3))).join('; ') + ')',
          xy[0] + 12,
          xy[1] - 12,
        );
      }
    }
    svg.push('</svg>');
    svgRef.current = svg.join('');
  }, [
    size,
    plots,
    view,
    project,
    selected,
    progress,
    overlay,
    tool,
    measurement,
    presentation,
    highlight,
  ]);
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const box = el.getBoundingClientRect(),
        px = e.clientX - box.left,
        py = e.clientY - box.top,
        s = useStore.getState(),
        v = s.project.viewport,
        factor = Math.exp(-e.deltaY * 0.0015),
        scale = Math.max(5, Math.min(1600, v.scale * factor));
      s.viewport({
        ...v,
        scale,
        x: v.x + (px - size.w / 2) * (1 / v.scale - 1 / scale),
        y: v.y - ((py - size.h / 2) * (1 / v.scale - 1 / scale)) / v.ratio,
      });
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, [size]);
  const local = (e: React.PointerEvent): Vec2 => {
    const r = e.currentTarget.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  return (
    <div ref={host} className={`plot-host tool-${tool}`}>
      <canvas
        ref={canvas}
        aria-label="Интерактивная координатная плоскость"
        data-testid="plot-2d"
        data-scale={view.scale}
        data-view-x={view.x}
        data-view-y={view.y}
        data-ready={!calculation.busy && calculation.plots.length > 0}
        data-pending={calculation.plots.some((p) => p.pending)}
        data-computing={calculation.running}
        data-motion={visual.active}
        onPointerDown={(e) => {
          const p = local(e);
          e.currentTarget.setPointerCapture(e.pointerId);
          pointers.current.set(e.pointerId, p);
          if (tool === 'draw') {
            inkStroke.current = [world(p)];
            return;
          }
          if (tool === 'label') {
            setLabelDraft({ position: world(p), text: '' });
            return;
          }
          if (tool === 'point') {
            const w = world(p);
            useStore
              .getState()
              .add(
                `(${w.map((v) => (settings.snap ? Math.round(v) : Number(v.toFixed(2)))).join(', ')})`,
              );
            return;
          }
          if (tool === 'measure') {
            setMeasurement((m) => (m.length >= 2 ? [world(p)] : [...m, world(p)]));
            return;
          }
          let pointId: string | undefined;
          for (const o of project.objects) {
            if (describe(o.expression).kind === 'point' && o.visible)
              try {
                const parts = splitTop(o.expression.trim().slice(1, -1)),
                  xy = screen([
                    safeCompile(parts[0]).value(scope),
                    safeCompile(parts[1]).value(scope),
                  ]);
                if (Math.hypot(p[0] - xy[0], p[1] - xy[1]) < 14) pointId = o.id;
              } catch {
                /* input */
              }
          }
          drag.current = { start: p, view: { ...view }, pointId };
          if (pointers.current.size === 2) {
            const [a, b] = [...pointers.current.values()];
            drag.current = {
              start: p,
              view: { ...view },
              distance: Math.hypot(a[0] - b[0], a[1] - b[1]),
              center: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
            };
          }
        }}
        onPointerMove={(e) => {
          const p = local(e);
          setPointer(world(p));
          if (tool === 'draw' && pointers.current.has(e.pointerId)) {
            const w = world(p);
            if (inkStroke.current.length < 4096) inkStroke.current.push(w);
            const ctx = canvas.current?.getContext('2d');
            if (ctx && inkStroke.current.length > 1) {
              const prev = screen(inkStroke.current.at(-2)!);
              ctx.strokeStyle = '#ab8bfa';
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.moveTo(...prev);
              ctx.lineTo(...p);
              ctx.stroke();
            }
            return;
          }
          if (!pointers.current.has(e.pointerId) || !drag.current) return;
          pointers.current.set(e.pointerId, p);
          const d = drag.current;
          if (pointers.current.size === 2 && d.distance && d.center) {
            const [a, b] = [...pointers.current.values()],
              dist = Math.hypot(a[0] - b[0], a[1] - b[1]),
              center: Vec2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
              scale = Math.min(1600, Math.max(5, (d.view.scale * dist) / d.distance)),
              anchor = world(d.center, d.view);
            useStore.getState().viewport({
              ...d.view,
              scale,
              x: anchor[0] - (center[0] - size.w / 2) / scale,
              y: anchor[1] + (center[1] - size.h / 2) / scale / d.view.ratio,
            });
          } else if (d.pointId) {
            const w = world(p);
            useStore.getState().updateObject(
              d.pointId,
              {
                expression: `(${w.map((v) => (settings.snap ? Math.round(v) : Number(v.toFixed(3)))).join(',')})`,
              },
              false,
            );
          } else if (tool === 'move' || tool === 'inspect') {
            useStore.getState().viewport({
              ...d.view,
              x: d.view.x - (p[0] - d.start[0]) / d.view.scale,
              y: d.view.y + (p[1] - d.start[1]) / d.view.scale / d.view.ratio,
            });
          }
        }}
        onPointerUp={(e) => {
          if (tool === 'draw' && inkStroke.current.length > 1) {
            const state = useStore.getState(),
              o = {
                ...makeObject('Рисунок', state.project.objects.length, 'Рисунок'),
                kind: 'ink' as const,
                strokes: [inkStroke.current],
              };
            state.change((p) => ({ ...p, objects: [...p.objects, o] }));
            state.select(o.id);
            inkStroke.current = [];
          }
          pointers.current.delete(e.pointerId);
          drag.current = null;
        }}
        onPointerCancel={(e) => {
          pointers.current.delete(e.pointerId);
          drag.current = null;
        }}
        onPointerLeave={() => setPointer(null)}
      />
      {labelDraft && (
        <form
          className="canvas-label-input"
          style={{
            left: Math.max(10, Math.min(size.w - 220, screen(labelDraft.position)[0])),
            top: Math.max(60, Math.min(size.h - 60, screen(labelDraft.position)[1])),
          }}
          onSubmit={(e) => {
            e.preventDefault();
            if (labelDraft.text.trim()) {
              const state = useStore.getState(),
                o = {
                  ...makeObject(
                    labelDraft.text.slice(0, 200),
                    state.project.objects.length,
                    'Текстовая подпись',
                  ),
                  kind: 'label' as const,
                  position: labelDraft.position,
                };
              state.change((p) => ({ ...p, objects: [...p.objects, o] }));
              state.select(o.id);
            }
            setLabelDraft(null);
          }}
        >
          <input
            autoFocus
            aria-label="Текст подписи"
            placeholder="Текст подписи…"
            maxLength={200}
            value={labelDraft.text}
            onChange={(e) => setLabelDraft({ ...labelDraft, text: e.target.value })}
          />
          <button type="submit">✓</button>
          <button type="button" onClick={() => setLabelDraft(null)}>
            ×
          </button>
        </form>
      )}
      {calculation.busy && (
        <div className="computing" role="status">
          <span className="spinner" />
          Вычисление {calculation.done}/{calculation.total}
          <button onClick={calculation.cancel}>Отмена</button>
        </div>
      )}
      {(visual.active || transitionPaused) && (
        <div className="motion-caption">
          Визуальный переход · промежуточные кадры не являются точным графиком
          <button onClick={() => setTransitionPaused((p) => !p)}>
            {transitionPaused ? 'Продолжить переход' : 'Пауза перехода'}
          </button>
        </div>
      )}
      {calculation.plots.some((p) => p.pending) && (
        <div className="graph-warning" role="status">
          Формула не завершена или некорректна · сохранён последний корректный график
        </div>
      )}
      {!calculation.busy && calculation.plots.find((p) => p.id === selected)?.notice && (
        <div className="graph-notice">
          {calculation.plots.find((p) => p.id === selected)?.notice}
        </div>
      )}
      <div className="coordinates">
        {pointer ? (
          <>
            x <b>{pointer[0].toFixed(2)}</b>
            <span /> y <b>{pointer[1].toFixed(2)}</b>
          </>
        ) : (
          <>XY · {settings.radians ? 'радианы' : 'градусы'}</>
        )}
      </div>
    </div>
  );
}
