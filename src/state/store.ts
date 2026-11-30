import { create } from 'zustand';
import { DEFAULT_MOTION } from '../math/motion';
import { migrateUnified } from './migrate';
import { validateProjectOptions } from './validation';
import { get, set, del, keys } from 'idb-keyval';
import type { MathObject, Mode, Parameter, Project, Settings, Viewport } from '../types';
export const palette = ['#ab8bfa', '#68cfbd', '#f2b76f', '#ee87b2', '#74aaf2', '#e0dc91'];
export const makeObject = (expression: string, i = 0, name?: string): MathObject => ({
  id: crypto.randomUUID(),
  expression,
  name: name || `Объект ${i + 1}`,
  color: palette[i % palette.length],
  visible: true,
  opacity: 1,
  width: 2.5,
});
const initial: Project = {
  version: 2,
  id: crypto.randomUUID(),
  name: 'Гармония функций',
  mode: '2d',
  objects: [
    makeObject('y = a*sin(x)', 0, 'Синусоида'),
    makeObject('y = cos(x)', 1, 'Косинусоида'),
    makeObject('y = 0.12*x^2 - 2', 2, 'Парабола'),
  ],
  parameters: [{ name: 'a', value: 1.8, min: -3, max: 3, step: 0.1, animate: false }],
  viewport: { x: 0, y: 0, scale: 66, ratio: 1 },
  settings: {
    theme: 'dark',
    language: 'ru',
    grid: true,
    labels: true,
    glow: false,
    snap: false,
    animations: true,
    quality: 'auto',
    radians: true,
    motion: { ...DEFAULT_MOTION },
  },
  updatedAt: Date.now(),
};
interface Store {
  project: Project;
  selected: string | null;
  past: Project[];
  future: Project[];
  ready: boolean;
  saved: boolean;
  error: string | null;
  revision: number;
  select: (id: string | null) => void;
  change: (fn: (p: Project) => Project, history?: boolean) => void;
  updateObject: (id: string, patch: Partial<MathObject>, history?: boolean) => void;
  add: (expression?: string) => void;
  remove: (id: string) => void;
  duplicate: (id: string) => void;
  move: (id: string, dir: number) => void;
  parameter: (name: string, patch: Partial<Parameter>, history?: boolean) => void;
  addParameter: (name: string) => void;
  undo: () => void;
  redo: () => void;
  mode: (mode: Mode) => void;
  settings: (patch: Partial<Settings>) => void;
  viewport: (view: Viewport) => void;
  load: (p: Project) => void;
  init: () => Promise<void>;
  save: () => Promise<void>;
}
export function validateProject(raw: unknown): Project {
  const p = raw as Project;
  if (
    !p ||
    ![1, 2].includes(p.version) ||
    typeof p.name !== 'string' ||
    !Array.isArray(p.objects) ||
    p.objects.length > 2000 ||
    !Array.isArray(p.parameters) ||
    p.parameters.length > 256 ||
    !['2d', '3d'].includes(p.mode)
  )
    throw new Error('Некорректный файл проекта');
  for (const o of p.objects)
    if (
      !o ||
      typeof o.name !== 'string' ||
      o.name.length > 100 ||
      typeof o.expression !== 'string' ||
      o.expression.length > (/^\s*compound\(/.test(o.expression) ? 24000 : 4000) ||
      typeof o.id !== 'string' ||
      !/^#[\da-f]{6}$/i.test(o.color) ||
      !Number.isFinite(o.opacity) ||
      !Number.isFinite(o.width)
    )
      throw new Error('Некорректный объект');
  for (const o of p.objects) {
    if (o.kind && !['ink', 'label'].includes(o.kind)) throw new Error('Некорректный вид аннотации');
    if (
      o.strokes &&
      (!Array.isArray(o.strokes) ||
        o.strokes.length > 100 ||
        o.strokes.some(
          (stroke) =>
            !Array.isArray(stroke) ||
            stroke.length > 4096 ||
            stroke.some((v) => !Array.isArray(v) || v.length !== 2 || !v.every(Number.isFinite)),
        ))
    )
      throw new Error('Некорректный рисунок');
    if (
      o.position &&
      (!Array.isArray(o.position) || o.position.length !== 2 || !o.position.every(Number.isFinite))
    )
      throw new Error('Некорректная позиция подписи');
  }
  for (const t of p.parameters)
    if (
      !/^[A-Za-z][A-Za-z0-9_]{0,31}$/.test(t.name) ||
      ![t.value, t.min, t.max, t.step].every(Number.isFinite) ||
      t.max <= t.min ||
      t.step <= 0 ||
      (t.speed !== undefined && (!Number.isFinite(t.speed) || t.speed < 0.1 || t.speed > 5)) ||
      (t.animationMode !== undefined && !['bounce', 'loop', 'once'].includes(t.animationMode))
    )
      throw new Error('Некорректный параметр');
  if (
    !p.viewport ||
    ![p.viewport.x, p.viewport.y, p.viewport.scale, p.viewport.ratio].every(Number.isFinite) ||
    p.viewport.scale < 3 ||
    p.viewport.scale > 2000 ||
    p.viewport.ratio <= 0
  )
    throw new Error('Некорректный масштаб');
  const scenes: Project['scenes'] = {};
  if (p.scenes) {
    if (typeof p.scenes !== 'object' || Array.isArray(p.scenes))
      throw new Error('Некорректные сцены');
    for (const mode of ['2d', '3d'] as const)
      if (p.scenes[mode]) {
        scenes[mode] = validateProject({
          ...p,
          scenes: undefined,
          sceneParameters: undefined,
          mode,
          objects: p.scenes[mode],
        }).objects;
      }
  }
  const settings = { ...initial.settings, ...p.settings };
  validateProjectOptions(p);
  settings.motion = {
    ...DEFAULT_MOTION,
    ...p.settings?.motion,
    enabled: p.settings?.motion?.enabled ?? settings.animations,
  };
  settings.animations = settings.motion.enabled;
  const sceneParameters: Project['sceneParameters'] = {};
  if (p.sceneParameters) {
    if (typeof p.sceneParameters !== 'object' || Array.isArray(p.sceneParameters))
      throw new Error('Некорректные параметры сцен');
    for (const mode of ['2d', '3d'] as const)
      if (p.sceneParameters[mode])
        sceneParameters[mode] = validateProject({
          ...p,
          scenes: undefined,
          sceneParameters: undefined,
          objects: [],
          parameters: p.sceneParameters[mode],
        }).parameters;
  }
  if (
    !['dark', 'light'].includes(settings.theme) ||
    !['ru', 'en'].includes(settings.language) ||
    !['auto', 'low', 'high'].includes(settings.quality) ||
    ['grid', 'labels', 'glow', 'snap', 'animations', 'radians'].some(
      (key) => typeof settings[key as keyof Settings] !== 'boolean',
    )
  )
    throw new Error('Некорректные настройки');
  return migrateUnified({
    ...initial,
    ...p,
    settings,
    scenes,
    sceneParameters,
    objects: p.objects.map((o) => ({
      ...o,
      visible: !!o.visible,
      opacity: Math.min(1, Math.max(0, o.opacity)),
      width: Math.min(12, Math.max(0.5, o.width)),
    })),
  });
}
export const useStore = create<Store>((setState, getState) => ({
  project: initial,
  selected: initial.objects[0].id,
  past: [],
  future: [],
  ready: false,
  saved: true,
  error: null,
  revision: 0,
  select: (id) => setState({ selected: id }),
  change: (fn, history = true) =>
    setState((s) => ({
      project: { ...fn(s.project), updatedAt: Date.now() },
      past: history ? [...s.past.slice(-59), s.project] : s.past,
      future: history ? [] : s.future,
      saved: false,
      revision: s.revision + 1,
    })),
  updateObject: (id, patch, history = true) =>
    getState().change(
      (p) => ({
        ...p,
        objects: p.objects.map((o) => {
          if (o.id === id) {
            const result = { ...o, ...patch };
            if (patch.expression !== undefined && o.spatial?.sourceId)
              result.spatial = {
                ...o.spatial,
                sourceId: undefined,
                sourceExpression: patch.expression,
              };
            return result;
          }
          if (patch.expression !== undefined && o.spatial?.sourceId === id)
            return { ...o, spatial: { ...o.spatial, sourceExpression: patch.expression } };
          return o;
        }),
      }),
      history,
    ),
  add: (expression = 'y = sin(x)') => {
    if (getState().project.objects.length >= 2000) {
      setState({
        error: 'Достигнут ресурсный предел 2000 объектов. Скройте или удалите неиспользуемые слои.',
      });
      return;
    }
    const o = makeObject(expression, getState().project.objects.length);
    getState().change((p) => ({ ...p, objects: [...p.objects, o] }));
    setState({ selected: o.id });
  },
  remove: (id) => {
    getState().change((p) => ({ ...p, objects: p.objects.filter((o) => o.id !== id) }));
    if (getState().selected === id)
      setState({ selected: getState().project.objects[0]?.id || null });
  },
  duplicate: (id) => {
    const o = getState().project.objects.find((o) => o.id === id);
    if (o && getState().project.objects.length < 2000) {
      const copy = { ...o, id: crypto.randomUUID(), name: o.name + ' · копия' };
      getState().change((p) => ({ ...p, objects: [...p.objects, copy] }));
      setState({ selected: copy.id });
    }
  },
  move: (id, dir) =>
    getState().change((p) => {
      const a = [...p.objects],
        i = a.findIndex((o) => o.id === id),
        j = i + dir;
      if (j >= 0 && j < a.length) [a[i], a[j]] = [a[j], a[i]];
      return { ...p, objects: a };
    }),
  parameter: (name, patch, history = true) =>
    getState().change(
      (p) => ({
        ...p,
        parameters: p.parameters.map((t) => {
          if (t.name !== name) return t;
          const next = { ...t, ...patch };
          return { ...next, value: Math.max(next.min, Math.min(next.max, next.value)) };
        }),
      }),
      history,
    ),
  addParameter: (name) => {
    if (
      getState().project.parameters.length < 256 &&
      !getState().project.parameters.some((t) => t.name === name)
    )
      getState().change((p) => ({
        ...p,
        parameters: [
          ...p.parameters,
          { name, value: 1, min: -5, max: 5, step: 0.1, animate: false },
        ],
      }));
  },
  undo: () =>
    setState((s) =>
      s.past.length
        ? {
            project: s.past.at(-1)!,
            selected: s.past.at(-1)!.objects.some((o) => o.id === s.selected)
              ? s.selected
              : s.past.at(-1)!.objects[0]?.id || null,
            past: s.past.slice(0, -1),
            future: [s.project, ...s.future],
            saved: false,
            revision: s.revision + 1,
          }
        : s,
    ),
  redo: () =>
    setState((s) =>
      s.future.length
        ? {
            project: s.future[0],
            selected: s.future[0].objects.some((o) => o.id === s.selected)
              ? s.selected
              : s.future[0].objects[0]?.id || null,
            past: [...s.past, s.project],
            future: s.future.slice(1),
            saved: false,
            revision: s.revision + 1,
          }
        : s,
    ),
  mode: (mode) => {
    if (mode !== getState().project.mode) getState().change((p) => ({ ...p, mode }));
  },
  settings: (patch) =>
    getState().change((p) => {
      const settings = { ...p.settings, ...patch };
      if (patch.motion)
        settings.motion = { ...DEFAULT_MOTION, ...p.settings.motion, ...patch.motion };
      if (patch.animations !== undefined)
        settings.motion = { ...DEFAULT_MOTION, ...settings.motion, enabled: patch.animations };
      if (patch.motion?.enabled !== undefined) settings.animations = patch.motion.enabled;
      return { ...p, settings };
    }),
  viewport: (view) => getState().change((p) => ({ ...p, viewport: view }), false),
  load: (p) => {
    const valid = validateProject(p);
    setState({
      project: valid,
      selected: valid.objects[0]?.id || null,
      past: [],
      future: [],
      saved: false,
      revision: getState().revision + 1,
    });
  },
  init: async () => {
    try {
      const shared = location.hash.startsWith('#project=')
        ? JSON.parse(decodeURIComponent(escape(atob(location.hash.slice(9)))))
        : null;
      const p = shared || (await get('nexus:session'));
      if (p) {
        if (p.version === 1) await set('nexus:backup:before-2.0', p);
        getState().load(p);
      }
    } catch (e) {
      setState({ error: e instanceof Error ? e.message : 'Не удалось восстановить проект' });
    } finally {
      setState({ ready: true });
    }
  },
  save: async () => {
    const s = getState();
    try {
      await set('nexus:session', s.project);
      await set(`nexus:project:${s.project.id}`, s.project);
      await set('nexus:history', { id: s.project.id, past: s.past, future: s.future });
      if (getState().project === s.project) setState({ saved: true, error: null });
    } catch {
      setState({ error: 'Не удалось сохранить проект. Проверьте доступ к локальному хранилищу.' });
    }
  },
}));
export async function listProjects() {
  const list = await keys();
  const items = await Promise.all(
    list.filter((k) => String(k).startsWith('nexus:project:')).map((k) => get<Project>(k)),
  );
  return items.filter((p): p is Project => !!p).sort((a, b) => b.updatedAt - a.updatedAt);
}
export async function deleteProject(id: string) {
  await del(`nexus:project:${id}`);
}
export async function restoreHistory() {
  const h = await get('nexus:history');
  if (h?.id === useStore.getState().project.id)
    useStore.setState({
      past: (h.past || []).map(validateProject),
      future: (h.future || []).map(validateProject),
    });
}
export const newProject = (): Project => ({
  ...structuredClone(initial),
  id: crypto.randomUUID(),
  name: 'Новый проект',
  objects: [],
  parameters: [],
});
