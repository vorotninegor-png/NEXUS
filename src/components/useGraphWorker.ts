import { useEffect, useRef, useState } from 'react';
import type { Project, PlotData } from '../types';
type Reason = 'edit' | 'parameters' | 'view';
export function useGraphWorker(
  project: Project,
  width: number,
  height: number,
  onErrors: (e: Record<string, string>) => void,
  enabled = true,
) {
  const [state, setState] = useState<{
    plots: PlotData[];
    busy: boolean;
    done: number;
    total: number;
    reason: Reason;
    duration: number;
  }>({ plots: [], busy: true, done: 0, total: 0, reason: 'view', duration: 0 });
  const worker = useRef<Worker | null>(null),
    request = useRef(0),
    valid = useRef(new Map<string, PlotData>()),
    last = useRef({ geometry: '', parameters: '', view: '' }),
    timer = useRef<ReturnType<typeof setTimeout> | null>(null),
    guard = useRef<ReturnType<typeof setTimeout> | null>(null),
    inflight = useRef(false),
    pending = useRef<{ data: Record<string, unknown>; reason: Reason } | null>(null),
    activeReason = useRef<Reason>('view'),
    pump = useRef<() => void>(() => {});
  const parameters = JSON.stringify(project.parameters.map((p) => [p.name, p.value])),
    view = JSON.stringify([project.viewport, width, height, project.settings.quality]),
    geometry = JSON.stringify(
      project.objects.map((o) => [
        o.id,
        o.expression,
        o.domain,
        o.visible,
        o.transform,
        o.fill,
        o.display2d,
        o.kind,
        o.strokes,
        o.position,
        o.spatial,
      ]),
    );
  useEffect(() => {
    const spawn = () => {
      const w = new Worker(new URL('../math/plot.worker.ts', import.meta.url), { type: 'module' });
      worker.current = w;
      pump.current = () => {
        if (inflight.current || !pending.current) return;
        const job = pending.current;
        pending.current = null;
        inflight.current = true;
        setState((s) => ({ ...s, busy: true }));
        activeReason.current = job.reason;
        w.postMessage({ ...job.data, request: ++request.current });
        if (guard.current) clearTimeout(guard.current);
        guard.current = setTimeout(() => {
          w.terminate();
          inflight.current = false;
          pending.current = null;
          onErrors(
            Object.fromEntries(
              [...valid.current.keys()].map((id) => [
                id,
                'Расчёт остановлен по лимиту времени. Упростите выражение.',
              ]),
            ),
          );
          setState((s) => ({ ...s, busy: false }));
          spawn();
        }, 6000);
      };
      w.onmessage = (e) => {
        if (e.data.request !== request.current) return;
        if (e.data.phase === 'progress') {
          setState((s) => ({ ...s, done: e.data.done, total: e.data.total }));
          return;
        }
        if (guard.current) clearTimeout(guard.current);
        inflight.current = false;
        const errors: Record<string, string> = {};
        const plots = (e.data.plots as PlotData[]).map((plot) => {
          if (plot.error) {
            errors[plot.id] = plot.error;
            const old = valid.current.get(plot.id);
            return old ? { ...old, pending: true, error: plot.error } : plot;
          }
          valid.current.set(plot.id, plot);
          return plot;
        });
        const ids = new Set(plots.map((p) => p.id));
        for (const id of valid.current.keys()) if (!ids.has(id)) valid.current.delete(id);
        onErrors(errors);
        setState({
          plots,
          busy: !!pending.current,
          done: plots.length,
          total: plots.length,
          reason: activeReason.current,
          duration: e.data.duration,
        });
        pump.current();
      };
      w.onerror = () => {
        inflight.current = false;
        setState((s) => ({ ...s, busy: false }));
      };
    };
    spawn();
    return () => {
      worker.current?.terminate();
      if (timer.current) clearTimeout(timer.current);
      if (guard.current) clearTimeout(guard.current);
    };
  }, [onErrors]);
  useEffect(() => {
    if (!enabled) return;
    const previous = last.current,
      why: Reason =
        previous.geometry && geometry !== previous.geometry
          ? 'edit'
          : previous.parameters && parameters !== previous.parameters
            ? 'parameters'
            : 'view';
    last.current = { geometry, parameters, view };
    if (timer.current) clearTimeout(timer.current);
    setState((s) => ({ ...s, busy: true, done: 0, total: project.objects.length }));
    if (why === 'edit') {
      ++request.current;
      worker.current?.postMessage({ type: 'cancel' });
      inflight.current = false;
      pending.current = null;
      if (guard.current) clearTimeout(guard.current);
    }
    const data = {
      objects: project.objects,
      view: project.viewport,
      width,
      height,
      scope: Object.fromEntries(project.parameters.map((p) => [p.name, p.value])),
      quality:
        project.settings.quality === 'auto'
          ? width < 500 || navigator.hardwareConcurrency <= 4
            ? 'low'
            : 'high'
          : project.settings.quality,
      radians: project.settings.radians,
    };
    const dispatch = () => {
      pending.current = { data, reason: why };
      pump.current();
    };
    if (why === 'edit') timer.current = setTimeout(dispatch, 190);
    else dispatch();
  }, [geometry, parameters, view, project.settings.radians, onErrors, enabled]);
  const cancel = () => {
    ++request.current;
    worker.current?.postMessage({ type: 'cancel' });
    pending.current = null;
    inflight.current = false;
    if (timer.current) clearTimeout(timer.current);
    if (guard.current) clearTimeout(guard.current);
    setState((s) => ({ ...s, busy: false }));
  };
  return { ...state, running: inflight.current, cancel };
}
