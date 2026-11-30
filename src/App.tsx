import { useCallback, useEffect, useRef, useState, lazy, Suspense } from 'react';
import {
  Activity,
  Plus,
  ChevronDown,
  ChevronRight,
  Undo2,
  Redo2,
  Download,
  Settings2,
  Check,
  PanelLeftClose,
  PanelRightClose,
  Eye,
  EyeOff,
  MoreHorizontal,
  Copy,
  Trash2,
  Folder,
  FolderPlus,
  MoveUp,
  MoveDown,
  SlidersHorizontal,
  Play,
  Pause,
  Square,
  Repeat,
  SkipBack,
  Keyboard,
  PenLine,
  MousePointer2,
  LocateFixed,
  Maximize,
  Grid2X2,
  Crosshair,
  Ruler,
  Sparkles,
  BookOpen,
  Search,
  FilePlus2,
  FolderOpen,
  Upload,
  Link,
  Sun,
  Moon,
  X,
  Info,
  Layers,
  RotateCcw,
  Workflow,
  History,
  GitBranch,
  CheckCheck,
  Type,
  Calculator,
  Palette,
} from 'lucide-react';
import {
  useStore,
  makeObject,
  palette,
  listProjects,
  deleteProject,
  newProject,
  restoreHistory,
} from './state/store';
import type { Parameter, Project } from './types';
import type { Recording } from './lib/video';
import { unknownParameters } from './math/engine';
import { advanceParameter } from './math/animation';
import { MotionSettings } from './components/MotionSettings';
import { SpatialPanel } from './components/SpatialPanel';
import { ArtProperties } from './components/ArtProperties';
import { ART_MOTION, type ArtProject } from './math/art-library';
import { DEFAULT_MOTION } from './math/motion';
import { MathText } from './components/MathText';
import { GeometryProperties } from './components/GeometryProperties';
import { GeometryWorkbench } from './components/GeometryWorkbench';
import { ScalarCalculator } from './components/ScalarCalculator';
import type { GeometryFeature } from './math/geometry';
import type { AnalysisOverlay } from './components/Plot2D';
import { UnifiedSpace } from './components/UnifiedSpace';
import type { SceneAPI, RenderStyle } from './components/Plot3D';
import { Dialog } from './components/Dialog';
import { Analysis, LinearAlgebra } from './components/Analysis';
import {
  download,
  exportCSV,
  exportJSON,
  exportLatex,
  exportPNG,
  shareProject,
} from './lib/export';
import { validateProject } from './state/store';
const Handwriting = lazy(() =>
  import('./components/Handwriting').then((m) => ({ default: m.Handwriting })),
);
const FormulaEditor = lazy(() =>
  import('./components/FormulaEditor').then((m) => ({ default: m.FormulaEditor })),
);
const ArtGallery = lazy(() =>
  import('./components/ArtGallery').then((m) => ({ default: m.ArtGallery })),
);
const ArtStudio = lazy(() =>
  import('./components/ArtStudio').then((m) => ({ default: m.ArtStudio })),
);
type Modal =
  | 'export'
  | 'settings'
  | 'templates'
  | 'projects'
  | 'help'
  | 'ink'
  | 'keyboard'
  | 'algebra'
  | 'history'
  | 'geometry'
  | 'calculator'
  | 'art'
  | 'art-studio'
  | null;
const templates2D = [
  {
    name: 'Гармонические колебания',
    tag: 'Тригонометрия',
    description: 'Амплитуда, фаза и взаимодействие волн',
    expressions: ['y = a*sin(x)', 'y = cos(x)', 'y = 0.12*x^2 - 2'],
    icon: '∿',
  },
  {
    name: 'Семейство парабол',
    tag: 'Параметры',
    description: 'Как коэффициент меняет форму графика',
    expressions: ['y = a*x^2', 'y = 2*x + 1'],
    icon: '∪',
  },
  {
    name: 'Полярный цветок',
    tag: 'Полярные координаты',
    description: 'Пять лепестков из одного выражения',
    expressions: ['r = 3*cos(5*theta)'],
    icon: '✳',
  },
  {
    name: 'Кривые второго порядка',
    tag: 'Геометрия',
    description: 'Окружность, эллипс и гипербола',
    expressions: ['x^2 + y^2 = 9', 'x^2/16 + y^2/4 = 1', 'x^2/4 - y^2/4 = 1'],
    icon: '◎',
  },
  {
    name: 'Фигуры Лиссажу',
    tag: 'Параметрические кривые',
    description: 'Два колебания, одна траектория',
    expressions: ['param(3*sin(3*t), 3*sin(2*t), 0, 2*pi)'],
    icon: '∞',
  },
  {
    name: 'Область решений',
    tag: 'Неравенства',
    description: 'Пересечение полуплоскостей',
    expressions: ['x^2 + y^2 < 9', 'y > x/2'],
    icon: '◩',
  },
  {
    name: 'Разрывы функций',
    tag: 'Анализ',
    description: 'Ветви, асимптоты и область определения',
    expressions: ['y = 1/x', 'y = tan(x)', 'y = log(x)'],
    icon: 'ƒ',
  },
  {
    name: 'Векторы и многоугольники',
    tag: 'Геометрия',
    description: 'Точки, направленные отрезки, фигуры',
    expressions: ['vector((0,0),(3,2))', 'polygon((-2,-2),(1,-2),(0,1))', '(3, 2)'],
    icon: '△',
  },
];
const templates3D = [
  {
    name: 'Тело вращения',
    tag: 'Вращение вокруг Z',
    description: 'Профиль окружности создаёт поверхность сферы',
    expressions: ['revolve(sqrt(4-x^2),-2,2)'],
    icon: '◉',
  },
  {
    name: 'Параметрический тор',
    tag: 'Параметрические поверхности',
    description: 'Две угловые координаты задают поверхность',
    expressions: ['surface((2+0.6*cos(v))*cos(u),(2+0.6*cos(v))*sin(u),0.6*sin(v),0,2pi,0,2pi)'],
    icon: '◌',
  },

  {
    name: 'Волновая поверхность',
    tag: 'Поверхности',
    description: 'Синус и косинус в трёх измерениях',
    expressions: ['z = 1.6*sin(x)*cos(y)'],
    icon: '∿',
  },
  {
    name: 'Параболоид',
    tag: 'Поверхности',
    description: 'Вращение параболы вокруг оси Z',
    expressions: ['z = (x^2+y^2)/4'],
    icon: '∪',
  },
  {
    name: 'Сфера и плоскость',
    tag: 'Неявные поверхности',
    description: 'Геометрия уравнений в пространстве',
    expressions: ['x^2+y^2+z^2 = 9', 'z = x/2 + 1'],
    icon: '◉',
  },
  {
    name: 'Эллипсоид',
    tag: 'Квадрики',
    description: 'Три полуоси, одна поверхность',
    expressions: ['x^2/9+y^2/4+z^2/16 = 1'],
    icon: '◎',
  },
  {
    name: 'Тор',
    tag: 'Объёмные фигуры',
    description: 'Геометрия поверхности вращения',
    expressions: ['torus(2.5, 0.8)'],
    icon: '◌',
  },
  {
    name: 'Пространственная спираль',
    tag: 'Параметрические кривые',
    description: 'Траектория точки с параметром t',
    expressions: ['param(2*cos(t),2*sin(t),t/5-3,0,10*pi)'],
    icon: '∞',
  },
  {
    name: 'Седловая поверхность',
    tag: 'Квадрики',
    description: 'Гиперболический параболоид',
    expressions: ['z = (x^2-y^2)/4'],
    icon: '⋈',
  },
  {
    name: 'Геометрические тела',
    tag: 'Примитивы',
    description: 'Куб и сфера в одном пространстве',
    expressions: ['cube(3)', 'sphere(2.2)'],
    icon: '◇',
  },
];
function IconButton({
  title,
  onClick,
  children,
  active = false,
  disabled = false,
}: {
  title: string;
  onClick: () => void;
  children: React.ReactNode;
  active?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      className={`icon-button ${active ? 'active' : ''}`}
      title={title}
      aria-label={title}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
function ParameterControl({ p }: { p: Parameter }) {
  const update = useStore((s) => s.parameter),
    [expanded, setExpanded] = useState(false);
  return (
    <div className="parameter-control">
      <div className="parameter-head">
        <button
          className="parameter-symbol"
          onClick={() => setExpanded(!expanded)}
          aria-label={`Настройки параметра ${p.name}`}
        >
          {p.name}
          <ChevronDown size={12} />
        </button>
        <span className="parameter-value">{Number(p.value.toFixed(3))}</span>
        <IconButton
          title={`Анимация ${p.name}`}
          active={p.animate}
          onClick={() => update(p.name, { animate: !p.animate })}
        >
          {p.animate ? <Pause size={14} /> : <Play size={14} />}
        </IconButton>
      </div>
      <input
        aria-label={`Параметр ${p.name}`}
        type="range"
        min={p.min}
        max={p.max}
        step={p.step}
        value={p.value}
        onChange={(e) => update(p.name, { value: Number(e.target.value) }, false)}
        onPointerDown={() => useStore.getState().change((p) => p)}
      />
      <div className="range-labels">
        <span>{p.min}</span>
        <span>{p.max}</span>
      </div>
      {expanded && (
        <div className="parameter-details">
          {(['min', 'max', 'step'] as const).map((key, i) => (
            <label key={key}>
              {['Минимум', 'Максимум', 'Шаг'][i]}
              <input
                type="number"
                value={p[key]}
                step="any"
                onChange={(e) => {
                  const v = Number(e.target.value);
                  if (
                    (key === 'step' && v <= 0) ||
                    (key === 'min' && v >= p.max) ||
                    (key === 'max' && v <= p.min)
                  )
                    return;
                  update(p.name, { [key]: v });
                }}
              />
            </label>
          ))}
          <label>
            Скорость
            <input
              type="number"
              min="0.1"
              max="5"
              step="0.1"
              value={p.speed ?? 1}
              onChange={(e) =>
                update(p.name, { speed: Math.min(5, Math.max(0.1, Number(e.target.value))) })
              }
            />
          </label>
          <label className="parameter-animation-mode">
            Повтор
            <select
              value={p.animationMode ?? 'bounce'}
              onChange={(e) =>
                update(p.name, { animationMode: e.target.value as Parameter['animationMode'] })
              }
            >
              <option value="bounce">В обе стороны</option>
              <option value="loop">По кругу</option>
              <option value="once">Один раз</option>
            </select>
          </label>
        </div>
      )}
    </div>
  );
}
function ProjectList({ onClose, onToast }: { onClose: () => void; onToast: (s: string) => void }) {
  const [projects, setProjects] = useState<Project[]>([]);
  const refresh = () =>
    listProjects()
      .then(setProjects)
      .catch(() => onToast('Локальное хранилище недоступно'));
  useEffect(() => {
    void refresh();
  }, []);
  return (
    <div className="project-list">
      <button
        className="primary"
        onClick={() => {
          useStore.getState().load(newProject());
          onClose();
        }}
      >
        <FilePlus2 size={17} />
        Новый проект
      </button>
      {!projects.length && <p className="muted">Сохранённые проекты появятся здесь.</p>}
      {projects.map((p) => (
        <div className="project-card" key={p.id}>
          <button
            className="project-open"
            onClick={() => {
              useStore.getState().load(p);
              onClose();
            }}
          >
            <div className="project-thumbnail">{p.mode === '2d' ? '∿' : '◇'}</div>
            <div>
              <b>{p.name}</b>
              <small>
                {p.mode.toUpperCase()} · {p.objects.length} объектов ·{' '}
                {new Date(p.updatedAt).toLocaleDateString('ru')}
              </small>
            </div>
          </button>
          <IconButton
            title="Дублировать проект"
            onClick={() => {
              useStore
                .getState()
                .load({ ...p, id: crypto.randomUUID(), name: p.name + ' · копия' });
              void useStore
                .getState()
                .save()
                .then(() => {
                  void refresh();
                });
            }}
          >
            <Copy size={16} />
          </IconButton>
          <IconButton
            title="Удалить сохранённый проект"
            onClick={() => {
              void deleteProject(p.id).then(refresh);
            }}
          >
            <Trash2 size={16} />
          </IconButton>
        </div>
      ))}
    </div>
  );
}
export default function App() {
  const s = useStore(),
    { project, selected } = s,
    { settings } = project;
  const en = settings.language === 'en',
    t = (ru: string, english: string) => (en ? english : ru);
  const [modal, setModal] = useState<Modal>(null),
    [leftOpen, setLeftOpen] = useState(true),
    [rightOpen, setRightOpen] = useState(true),
    [bottomOpen, setBottomOpen] = useState(true),
    [tab, setTab] = useState('expressions'),
    [objectMenu, setObjectMenu] = useState<string | null>(null),
    [errors, setErrors] = useState<Record<string, string>>({}),
    [tool, setTool] = useState('move'),
    [toast, setToast] = useState(''),
    [search, setSearch] = useState(''),
    [playing, setPlaying] = useState(false),
    [progress, setProgress] = useState(1),
    [speed, setSpeed] = useState(1),
    [loop, setLoop] = useState(false),
    [presentation, setPresentation] = useState(false),
    [highlight, setHighlight] = useState<GeometryFeature | null>(null),
    [style, setStyle] = useState<RenderStyle>('combined'),
    [section, setSection] = useState<number | null>(null),
    [sectionTilt, setSectionTilt] = useState(0),
    [sectionAzimuth, setSectionAzimuth] = useState(0),
    [overlay, setOverlay] = useState<AnalysisOverlay | null>(null),
    [scale, setScale] = useState(2),
    [transparent, setTransparent] = useState(false),
    [recording, setRecording] = useState(false),
    [online, setOnline] = useState(navigator.onLine),
    [collapsed, setCollapsed] = useState<string[]>([]);
  const sceneApi = useRef<SceneAPI | null>(null),
    svgRef = useRef(''),
    importRef = useRef<HTMLInputElement>(null),
    parameterDirections = useRef<Record<string, number>>({}),
    recordRef = useRef<Recording | null>(null),
    object = project.objects.find((o) => o.id === selected),
    onErrors = useCallback((e: Record<string, string>) => setErrors(e), []);
  const showToast = useCallback((message: string) => setToast(message), []);
  useEffect(() => {
    void s.init().then(restoreHistory);
  }, []);
  useEffect(() => {
    if (!s.ready) return;
    const timer = setTimeout(() => void useStore.getState().save(), 650);
    return () => clearTimeout(timer);
  }, [project, s.ready]);
  useEffect(() => {
    if (!s.ready) return;
    const flush = () => {
      const state = useStore.getState();
      if (!state.saved) void state.save();
    };
    const interval = setInterval(flush, 2000);
    const onHidden = () => {
      if (document.hidden) flush();
    };
    document.addEventListener('visibilitychange', onHidden);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onHidden);
    };
  }, [s.ready]);
  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme;
    document.documentElement.lang = settings.language;
  }, [settings.theme, settings.language]);
  useEffect(() => {
    setHighlight(null);
  }, [selected, object?.expression]);
  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(''), 5000);
      return () => clearTimeout(timer);
    }
  }, [toast]);
  useEffect(() => {
    const handler = () => setOnline(navigator.onLine);
    window.addEventListener('online', handler);
    window.addEventListener('offline', handler);
    return () => {
      window.removeEventListener('online', handler);
      window.removeEventListener('offline', handler);
    };
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest('input,textarea,math-field,[contenteditable]')) return;
      if ((e.ctrlKey || e.metaKey) && e.key === 'z') {
        e.preventDefault();
        e.shiftKey ? useStore.getState().redo() : useStore.getState().undo();
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault();
        void useStore.getState().save();
        showToast('Проект сохранён на устройстве');
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        setSearch('');
        setModal('templates');
      }
      if (e.key === 'Escape') {
        setModal(null);
        setObjectMenu(null);
      }
      if (e.key === ' ' && !modal) {
        e.preventDefault();
        setPlaying((p) => !p);
        setProgress((p) => (p >= 1 ? 0 : p));
      }
      if (e.key === 'Home') {
        e.preventDefault();
        resetView();
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [modal, showToast]);
  useEffect(() => {
    if (!playing && !project.parameters.some((p) => p.animate)) return;
    let frame = 0,
      last = performance.now(),
      lastUpdate = last;
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      if (now - lastUpdate < 32) return;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      lastUpdate = now;
      if (playing)
        setProgress((p) => {
          const next = p + (dt * speed) / timelineDuration;
          if (next >= 1) {
            if (loop) return next % 1;
            setPlaying(false);
            return 1;
          }
          return next;
        });
      const state = useStore.getState();
      if (state.project.parameters.some((p) => p.animate))
        state.change(
          (p) => ({
            ...p,
            parameters: p.parameters.map((v) => {
              if (!v.animate) return v;
              const next = advanceParameter(
                v,
                dt * speed * (settings.motion?.parameterSpeed ?? 1),
                parameterDirections.current[v.name] ?? 1,
              );
              parameterDirections.current[v.name] = next.direction;
              return next.parameter;
            }),
          }),
          false,
        );
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [
    playing,
    loop,
    speed,
    settings.motion?.appearanceSpeed,
    settings.motion?.parameterSpeed,
    presentation,
    project.parameters.some((p) => p.animate),
  ]);
  useEffect(
    () => () => {
      recordRef.current?.cancel();
    },
    [],
  );
  const timelineDuration =
    (0.95 / (settings.motion?.appearanceSpeed ?? 1)) *
    (presentation || (settings.motion?.order && settings.motion.order !== 'simultaneous')
      ? Math.max(1, project.objects.filter((o) => o.visible).length)
      : 1);
  function resetView() {
    if (project.mode === '3d') sceneApi.current?.view('iso');
    else s.viewport({ x: 0, y: 0, scale: 66, ratio: 1 });
  }
  function play() {
    if (progress >= 1) setProgress(0);
    setPlaying((p) => !p);
  }
  function changeMode(mode: '2d' | '3d') {
    if (mode === project.mode) return;
    s.mode(mode);
    setErrors({});
    setOverlay(null);
    s.select(useStore.getState().project.objects[0]?.id || null);
  }
  function applyTemplate(template: (typeof templates2D)[number]) {
    s.change((p) => ({
      ...p,
      name: template.name,
      objects: template.expressions.map((e, i) => makeObject(e, i)),
      parameters: template.expressions.some((e) => /\ba\b/.test(e))
        ? [{ name: 'a', value: 1.8, min: -3, max: 3, step: 0.1, animate: false }]
        : [],
    }));
    useStore.getState().select(useStore.getState().project.objects[0]?.id || null);
    setOverlay(null);
    setModal(null);
    resetView();
    setProgress(settings.animations ? 0 : 1);
    setPlaying(settings.animations);
  }
  function applyArt(art: ArtProject, replace: boolean) {
    if ((replace ? 0 : project.objects.length) + art.objects.length > 2000) {
      showToast('Ресурсный предел — 2000 объектов. Удалите часть слоёв.');
      return;
    }
    s.change((p) => ({
      ...p,
      mode: '2d',
      workspace: 'art',
      name: replace ? art.name : p.name,
      objects: replace ? art.objects : [...p.objects, ...art.objects],
      parameters: replace ? [] : p.parameters,
      viewport: {
        x: 0,
        y: 0,
        scale: Math.max(
          25,
          Math.min(110, (document.querySelector('.unified-space')?.clientWidth || 700) / 8.5),
        ),
        ratio: 1,
      },
      settings: {
        ...p.settings,
        grid: false,
        labels: false,
        motion: { ...DEFAULT_MOTION, ...p.settings.motion, ...ART_MOTION },
      },
    }));
    s.select(art.objects[0]?.id || null);
    setModal(null);
    setTab('expressions');
    setOverlay(null);
    setLeftOpen(true);
    setProgress(0);
    setPlaying(settings.animations);
    showToast('Рисунок добавлен. Все уравнения можно редактировать.');
  }
  async function performExport(kind: string) {
    try {
      if (kind === 'json') exportJSON(project);
      if (kind === 'latex') exportLatex(project);
      if (kind === 'csv') exportCSV(project);
      if (kind === 'svg') download(svgRef.current, `${project.name}.svg`, 'image/svg+xml');
      if (kind === 'png') {
        if (project.mode === '2d')
          await exportPNG(svgRef.current, project.name, scale, transparent, settings.theme);
        else {
          const canvas = document.querySelector<HTMLCanvasElement>('[data-testid="plot-3d"]');
          if (!canvas) throw new Error('Сцена ещё не готова');
          const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r));
          if (blob) download(blob, `${project.name}.png`, 'image/png');
        }
      }
      if (kind === 'glb') {
        if (!sceneApi.current) throw new Error('Сцена не готова');
        download(await sceneApi.current.exportGLB(), `${project.name}.glb`, 'model/gltf-binary');
      }
      if (kind === 'share') {
        await shareProject(project);
        showToast('Ссылка на проект скопирована');
        return;
      }
      if (kind === 'webm') {
        if (recordRef.current) return;
        const canvas = document.querySelector<HTMLCanvasElement>(
          `[data-testid="plot-${project.mode}"]`,
        );
        if (!canvas) throw new Error('Сцена ещё не готова');
        const { recordCanvas } = await import('./lib/video');
        const recording = recordCanvas(
          canvas,
          Math.min(120000, Math.max(1100, (timelineDuration * 1000) / speed + 250)),
          settings.theme === 'dark',
        );
        recordRef.current = recording;
        setRecording(true);
        setProgress(0);
        setPlaying(true);
        setModal(null);
        void recording.result
          .then((blob) => {
            if (blob.size < 512) throw new Error('Не удалось записать видеокадры');
            download(blob, `${project.name}.webm`, 'video/webm');
            showToast('Анимация сохранена в WebM');
          })
          .catch((error) => showToast(error.message))
          .finally(() => {
            recordRef.current = null;
            setRecording(false);
          });
        return;
      }
      showToast('Файл экспортирован');
    } catch (e) {
      showToast((e as Error).message);
    }
  }
  const pendingParams = unknownParameters(project.objects).filter(
    (n) => !project.parameters.some((p) => p.name === n),
  );
  const folders = [
    ...new Set(project.objects.map((o) => o.folder).filter((f): f is string => !!f)),
  ];
  let displayedObjects = project.objects;
  if (presentation) {
    const count = Math.max(1, Math.ceil(progress * project.objects.length));
    displayedObjects = project.objects.map((o, i) => ({ ...o, visible: o.visible && i < count }));
  } // Visibility is visual-only in presentation mode.
  const objectCount = project.objects.length;
  const titles: Record<Exclude<Modal, null>, string> = {
    export: t('Экспорт проекта', 'Export project'),
    settings: t('Настройки пространства', 'Space settings'),
    templates: t('Библиотека идей', 'Idea library'),
    projects: t('Мои проекты', 'My projects'),
    help: t('Добро пожаловать в NEXUS', 'Welcome to NEXUS'),
    ink: t('Рукописный ввод', 'Handwriting'),
    keyboard: t('Редактор формул', 'Formula editor'),
    algebra: t('Линейная алгебра', 'Linear algebra'),
    history: t('История проекта', 'Project history'),
    geometry: t('Геометрия пространства', 'Spatial geometry'),
    calculator: t('Численный калькулятор', 'Numerical calculator'),
    art: 'NEXUS Art · рисунки из уравнений',
    'art-studio': 'NEXUS Art · свои контуры',
  };
  return (
    <div
      className={`app ${leftOpen ? '' : 'left-collapsed'} ${rightOpen ? '' : 'right-collapsed'} ${bottomOpen ? '' : 'bottom-collapsed'}`}
    >
      <header className="topbar">
        <a
          className="brand"
          href="#"
          onClick={(e) => {
            e.preventDefault();
            setModal('projects');
          }}
          aria-label="NEXUS — проекты"
        >
          <span className="brand-icon">
            <svg width="25" height="25" viewBox="0 0 32 32">
              <path
                d="M7 25V7l18 18V7M12 7h13M7 25h13"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
          <span>
            NEXUS<span className="brand-dot">.</span>
          </span>
        </a>
        <div className="top-divider" />
        <div className="project-title">
          <input
            aria-label={t('Название проекта', 'Project name')}
            value={project.name}
            maxLength={80}
            onChange={(e) => s.change((p) => ({ ...p, name: e.target.value }))}
          />
          <button
            title="Открыть проекты"
            aria-label="Открыть проекты"
            onClick={() => setModal('projects')}
          >
            <ChevronDown size={14} />
          </button>
        </div>
        <span className="save-status">
          {s.saved ? <CheckCheck size={14} /> : <span className="small-spinner" />}
          <span>{s.saved ? t('Сохранено', 'Saved') : t('Сохраняем…', 'Saving…')}</span>
        </span>
        <div className="mode-switch" aria-label="Измерение">
          <button
            className={project.mode === '2d' ? 'active' : ''}
            onClick={() => changeMode('2d')}
          >
            2D
          </button>
          <button
            className={project.mode === '3d' ? 'active' : ''}
            onClick={() => changeMode('3d')}
          >
            3D
          </button>
        </div>
        <div className="top-actions">
          <IconButton
            title={t('Отменить · Ctrl Z', 'Undo · Ctrl Z')}
            disabled={!s.past.length}
            onClick={s.undo}
          >
            <Undo2 size={18} />
          </IconButton>
          <IconButton
            title={t('Повторить · Ctrl Shift Z', 'Redo · Ctrl Shift Z')}
            disabled={!s.future.length}
            onClick={s.redo}
          >
            <Redo2 size={18} />
          </IconButton>
          <span className="top-divider" />
          <IconButton
            title={t('Сохранить · Ctrl S', 'Save · Ctrl S')}
            onClick={() => {
              void s.save();
              showToast(t('Проект сохранён на устройстве', 'Project saved on this device'));
            }}
          >
            <Check size={18} />
          </IconButton>
          <button className="export-button" onClick={() => setModal('export')}>
            <Download size={16} />
            <span>{t('Экспорт', 'Export')}</span>
          </button>
          <IconButton title={t('Настройки', 'Settings')} onClick={() => setModal('settings')}>
            <Settings2 size={19} />
          </IconButton>
        </div>
      </header>
      <nav className="rail" aria-label={t('Рабочие области', 'Workspaces')}>
        <div className="rail-top">
          <IconButton
            title={t('Выражения', 'Expressions')}
            active={tab === 'expressions'}
            onClick={() => {
              setTab('expressions');
              s.change((p) => ({ ...p, workspace: 'graph' }));
              setLeftOpen(true);
            }}
          >
            <Activity size={21} />
          </IconButton>
          <IconButton
            title={t('Математический анализ', 'Calculus')}
            active={tab === 'analysis'}
            onClick={() => {
              setTab('analysis');
              setLeftOpen(true);
            }}
          >
            <span className="integral-icon">∫</span>
          </IconButton>
          <IconButton
            title={t('Линейная алгебра', 'Linear algebra')}
            onClick={() => setModal('algebra')}
          >
            <Grid2X2 size={20} />
          </IconButton>
          <IconButton
            title={t('Численный калькулятор', 'Numerical calculator')}
            onClick={() => setModal('calculator')}
          >
            <Calculator size={20} />
          </IconButton>
          <div className="rail-divider" />
          <IconButton
            title="NEXUS Art"
            active={project.workspace === 'art'}
            onClick={() => setModal('art')}
          >
            <Palette size={20} />
          </IconButton>
          <IconButton
            title={t('Библиотека примеров · Ctrl K', 'Examples · Ctrl K')}
            onClick={() => setModal('templates')}
          >
            <BookOpen size={20} />
          </IconButton>
          <IconButton title={t('Мои проекты', 'My projects')} onClick={() => setModal('projects')}>
            <FolderOpen size={20} />
          </IconButton>
        </div>
        <div className="rail-bottom">
          <IconButton title={t('История', 'History')} onClick={() => setModal('history')}>
            <History size={20} />
          </IconButton>
          <IconButton
            title={t('Сменить тему', 'Switch theme')}
            onClick={() => s.settings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })}
          >
            {settings.theme === 'dark' ? <Moon size={19} /> : <Sun size={19} />}
          </IconButton>
          <IconButton title={t('Справка', 'Help')} onClick={() => setModal('help')}>
            <Info size={19} />
          </IconButton>
          <div className="avatar">N</div>
        </div>
      </nav>
      <aside className={`left-panel ${leftOpen ? 'open' : ''}`}>
        <div className="panel-heading">
          <div>
            <span className="eyebrow">{t('ВАШЕ ПРОСТРАНСТВО', 'YOUR SPACE')}</span>
            <h1>
              {tab === 'analysis' ? t('Анализ', 'Calculus') : t('Выражения', 'Expressions')}
              <span className="count">{objectCount.toString().padStart(2, '0')}</span>
            </h1>
          </div>
          <IconButton
            title={t('Свернуть панель', 'Collapse panel')}
            onClick={() => setLeftOpen(false)}
          >
            <PanelLeftClose size={17} />
          </IconButton>
        </div>
        {tab === 'expressions' ? (
          <>
            <div className="expression-toolbar">
              <button
                className="add-expression"
                aria-label={t('Выражение', 'Expression')}
                onClick={() => s.add(project.mode === '2d' ? 'y = sin(x)' : 'z = sin(x)*cos(y)')}
              >
                <Plus size={17} />
                {t('Выражение', 'Expression')}
                <kbd>+</kbd>
              </button>
              <IconButton
                title={t('Создать группу', 'Create group')}
                onClick={() => {
                  const name = `Группа ${folders.length + 1}`;
                  if (object) s.updateObject(object.id, { folder: name });
                  else showToast('Сначала добавьте объект');
                }}
              >
                <FolderPlus size={17} />
              </IconButton>
            </div>
            <div className="expression-scroll">
              {!project.objects.length && (
                <div className="empty-state">
                  <Activity size={28} />
                  <h3>{t('Здесь начинается идея', 'An idea begins here')}</h3>
                  <p>
                    {t(
                      'Добавьте формулу или откройте пример из библиотеки.',
                      'Add an expression or explore the library.',
                    )}
                  </p>
                  <button onClick={() => setModal('templates')}>
                    {t('Открыть библиотеку', 'Open library')}
                  </button>
                </div>
              )}
              {project.objects.map((o, index) => {
                const firstInFolder =
                  o.folder && project.objects.findIndex((v) => v.folder === o.folder) === index;
                const hidden = o.folder && collapsed.includes(o.folder);
                return (
                  <div key={o.id}>
                    {firstInFolder && (
                      <button
                        className="folder-heading"
                        onClick={() =>
                          setCollapsed((c) =>
                            c.includes(o.folder!)
                              ? c.filter((f) => f !== o.folder)
                              : [...c, o.folder!],
                          )
                        }
                      >
                        {hidden ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
                        <Folder size={15} />
                        {o.folder}
                      </button>
                    )}
                    {!hidden && (
                      <article
                        className={`expression-card ${selected === o.id ? 'selected' : ''} ${o.visible ? '' : 'muted-object'}`}
                        onClick={() => s.select(o.id)}
                      >
                        <div className="expression-card-head">
                          <button
                            aria-label={o.visible ? 'Скрыть ' + o.name : 'Показать ' + o.name}
                            className="object-dot"
                            style={{ '--object-color': o.color } as React.CSSProperties}
                            onClick={(e) => {
                              e.stopPropagation();
                              s.updateObject(o.id, { visible: !o.visible });
                            }}
                          >
                            {o.visible ? <span /> : <EyeOff size={14} />}
                          </button>
                          <span className="object-name">{o.name}</span>
                          <span className="object-index">{String(index + 1).padStart(2, '0')}</span>
                          <button
                            className="more-button"
                            aria-label={`Действия: ${o.name}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setObjectMenu(objectMenu === o.id ? null : o.id);
                            }}
                          >
                            <MoreHorizontal size={17} />
                          </button>
                        </div>
                        <div className="expression-math">
                          {o.kind ? (
                            <span className="annotation-expression">{o.expression}</span>
                          ) : (
                            <MathText text={o.expression} />
                          )}
                        </div>
                        {selected === o.id && (
                          <input
                            className="expression-input"
                            aria-label={`Формула ${index + 1}`}
                            value={o.expression}
                            maxLength={/^\s*compound\(/.test(o.expression) ? 24000 : 4000}
                            spellCheck={false}
                            onFocus={() => s.change((p) => p)}
                            onChange={(e) =>
                              s.updateObject(o.id, { expression: e.target.value }, false)
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') s.add(project.mode === '2d' ? 'y = ' : 'z = ');
                            }}
                          />
                        )}
                        {errors[o.id] && <p className="expression-error">{errors[o.id]}</p>}
                        {objectMenu === o.id && (
                          <div className="object-menu">
                            <button
                              onClick={() => {
                                s.duplicate(o.id);
                                setObjectMenu(null);
                              }}
                            >
                              <Copy size={14} />
                              Дублировать
                            </button>
                            <button onClick={() => s.move(o.id, -1)}>
                              <MoveUp size={14} />
                              Выше
                            </button>
                            <button onClick={() => s.move(o.id, 1)}>
                              <MoveDown size={14} />
                              Ниже
                            </button>
                            <button
                              onClick={() => {
                                s.remove(o.id);
                                setObjectMenu(null);
                              }}
                              className="danger"
                            >
                              <Trash2 size={14} />
                              Удалить
                            </button>
                          </div>
                        )}
                      </article>
                    )}
                  </div>
                );
              })}
              <button
                className="add-next"
                onClick={() => s.add(project.mode === '2d' ? 'y = ' : 'z = ')}
              >
                <Plus size={16} />
                {t('Добавить выражение', 'Add expression')}
              </button>
              {(project.parameters.length > 0 || pendingParams.length > 0) && (
                <section className="parameters-section">
                  <div className="section-label">
                    <SlidersHorizontal size={14} />
                    {t('ПАРАМЕТРЫ', 'PARAMETERS')}
                    <span>{project.parameters.length}</span>
                  </div>
                  {project.parameters.map((p) => (
                    <ParameterControl key={p.name} p={p} />
                  ))}
                  {pendingParams.map((name) => (
                    <button
                      className="parameter-suggestion"
                      key={name}
                      onClick={() => s.addParameter(name)}
                    >
                      <Plus size={14} />
                      Создать ползунок {name}
                    </button>
                  ))}
                </section>
              )}
              <div className="explore-card">
                <div className="explore-icon">
                  <Sparkles size={19} />
                </div>
                <h3>{t('А что, если…', 'What if…')}</h3>
                <p>
                  {t(
                    'Маленькое изменение. Совсем другой взгляд на математику.',
                    'A small change. A new perspective on mathematics.',
                  )}
                </p>
                <button onClick={() => setModal('templates')}>
                  {t('Исследовать примеры', 'Explore examples')}
                  <ChevronRight size={14} />
                </button>
                <div className="explore-decoration">∿</div>
              </div>
            </div>
            <div className="left-footer">
              <button
                onClick={() => {
                  setModal('keyboard');
                }}
              >
                <Keyboard size={16} />
                {t('Клавиатура', 'Keyboard')}
              </button>
              <span />
              <button onClick={() => setModal('ink')}>
                <PenLine size={16} />
                {t('От руки', 'Handwrite')}
              </button>
            </div>
          </>
        ) : (
          <div className="analysis-scroll">
            <Analysis
              setOverlay={setOverlay}
              onPlay={() => {
                setProgress(0);
                setPlaying(true);
              }}
            />
            {overlay && (
              <button className="clear-overlay" onClick={() => setOverlay(null)}>
                Убрать визуализацию
              </button>
            )}
          </div>
        )}
      </aside>
      <main className="workspace">
        <div className="canvas-topbar">
          <div className="workspace-label">
            <span className="workspace-dot" />
            {project.mode === '2d'
              ? t('Двумерное пространство', 'Two-dimensional space')
              : t('Трёхмерное пространство', 'Three-dimensional space')}
            <span className="workspace-tag">{project.mode === '2d' ? 'XY' : 'XYZ'}</span>
          </div>
          <div className="canvas-top-actions">
            {!leftOpen && (
              <IconButton title="Показать выражения" onClick={() => setLeftOpen(true)}>
                <ChevronRight size={17} />
              </IconButton>
            )}
            {!rightOpen && (
              <IconButton title="Свойства объекта" onClick={() => setRightOpen(true)}>
                <SlidersHorizontal size={17} />
              </IconButton>
            )}
            <IconButton
              title={t('Полный экран', 'Fullscreen')}
              onClick={() => {
                if (document.fullscreenElement) void document.exitFullscreen();
                else
                  void document.documentElement
                    .requestFullscreen()
                    .catch(() => showToast('Полноэкранный режим недоступен'));
              }}
            >
              <Maximize size={16} />
            </IconButton>
          </div>
        </div>
        <div className="canvas-container">
          <UnifiedSpace
            project={project}
            progress={progress}
            overlay={overlay}
            onErrors={onErrors}
            tool={tool}
            svgRef={svgRef}
            presentation={presentation}
            highlight={highlight}
            style={style}
            apiRef={sceneApi}
            section={section}
            sectionNormal={[
              Math.sin((sectionTilt * Math.PI) / 180) * Math.cos((sectionAzimuth * Math.PI) / 180),
              Math.sin((sectionTilt * Math.PI) / 180) * Math.sin((sectionAzimuth * Math.PI) / 180),
              Math.cos((sectionTilt * Math.PI) / 180),
            ]}
          />
          {presentation && (
            <div className="presentation-label">
              {t('Презентация', 'Presentation')} ·{' '}
              {Math.min(displayedObjects.filter((o) => o.visible).length, objectCount)} /{' '}
              {objectCount}
            </div>
          )}
          {project.mode === '2d' && (
            <div className="floating-tools">
              <IconButton
                title={t('Перемещение', 'Move')}
                active={tool === 'move'}
                onClick={() => setTool('move')}
              >
                <MousePointer2 size={18} />
              </IconButton>
              <IconButton
                title={t('Добавить точку', 'Add point')}
                active={tool === 'point'}
                onClick={() => setTool('point')}
              >
                <Crosshair size={18} />
              </IconButton>
              <IconButton
                title={t('Корни и пересечения функций', 'Roots and intersections')}
                active={tool === 'inspect'}
                onClick={() => setTool('inspect')}
              >
                <Workflow size={18} />
              </IconButton>
              <span />
              <IconButton
                title={t('Измерить расстояние', 'Measure distance')}
                active={tool === 'measure'}
                onClick={() => setTool('measure')}
              >
                <Ruler size={18} />
              </IconButton>
              <IconButton
                title={t('Рисовать поверх графика', 'Draw on graph')}
                active={tool === 'draw'}
                onClick={() => setTool('draw')}
              >
                <PenLine size={18} />
              </IconButton>
              <IconButton
                title={t('Текстовая подпись', 'Text label')}
                active={tool === 'label'}
                onClick={() => setTool('label')}
              >
                <Type size={18} />
              </IconButton>
              <IconButton
                title={t('Сетка', 'Grid')}
                active={settings.grid}
                onClick={() => s.settings({ grid: !settings.grid })}
              >
                <Grid2X2 size={18} />
              </IconButton>
            </div>
          )}
          <div className="zoom-controls">
            <IconButton
              title={t('Приблизить', 'Zoom in')}
              onClick={() =>
                project.mode === '2d'
                  ? s.viewport({
                      ...project.viewport,
                      scale: Math.min(1600, project.viewport.scale * 1.25),
                    })
                  : sceneApi.current?.zoom(0.8)
              }
            >
              <Plus size={19} />
            </IconButton>
            <span />
            <IconButton
              title={t('Отдалить', 'Zoom out')}
              onClick={() =>
                project.mode === '2d'
                  ? s.viewport({
                      ...project.viewport,
                      scale: Math.max(5, project.viewport.scale / 1.25),
                    })
                  : sceneApi.current?.zoom(1.25)
              }
            >
              <span className="minus-icon">−</span>
            </IconButton>
            <div className="zoom-gap" />
            <IconButton title={t('Исходный вид · Home', 'Reset view · Home')} onClick={resetView}>
              <LocateFixed size={18} />
            </IconButton>
          </div>
          <div className="canvas-hint">
            {project.mode === '2d'
              ? t(
                  'Прокрутка — масштаб · Перетаскивание — перемещение',
                  'Scroll to zoom · Drag to pan',
                )
              : t(
                  'Перетаскивание — вращение · Правая кнопка — перемещение',
                  'Drag to orbit · Right-drag to pan',
                )}
          </div>
        </div>
        <div className={`timeline ${bottomOpen ? 'open' : ''}`}>
          <button
            className="timeline-toggle"
            title={bottomOpen ? 'Свернуть анимацию' : 'Показать анимацию'}
            aria-label={bottomOpen ? 'Свернуть анимацию' : 'Показать анимацию'}
            onClick={() => setBottomOpen(!bottomOpen)}
          >
            <ChevronDown size={14} />
          </button>
          <div className="timeline-inner">
            <div className="timeline-heading">
              <span className="section-label">
                <span className="purple-dot" />
                {t('АНИМАЦИЯ ПОСТРОЕНИЯ', 'CONSTRUCTION ANIMATION')}
              </span>
              <button
                className={presentation ? 'text-button active' : 'text-button'}
                onClick={() => setPresentation(!presentation)}
              >
                <Layers size={13} />
                {t('Презентация', 'Presentation')}
              </button>
            </div>
            <div className="timeline-controls">
              <IconButton
                title={t('Сначала', 'Restart')}
                onClick={() => {
                  setProgress(0);
                  setPlaying(true);
                }}
              >
                <SkipBack size={16} />
              </IconButton>
              <button
                className="play-button"
                aria-label={playing ? 'Пауза' : 'Запустить анимацию'}
                onClick={play}
              >
                {playing ? (
                  <Pause size={17} fill="currentColor" />
                ) : (
                  <Play size={17} fill="currentColor" />
                )}
              </button>
              <IconButton
                title={t('Остановить', 'Stop')}
                onClick={() => {
                  setPlaying(false);
                  setProgress(0);
                }}
              >
                <Square size={13} />
              </IconButton>
              <span className="time-code">
                {(progress * timelineDuration).toFixed(2)}
                <span> / {timelineDuration.toFixed(2)} s</span>
              </span>
              <div className="timeline-track">
                <div className="timeline-ticks">
                  <span>0</span>
                  <span>25%</span>
                  <span>50%</span>
                  <span>75%</span>
                  <span>100%</span>
                </div>
                <input
                  aria-label="Временная шкала"
                  type="range"
                  min="0"
                  max="1"
                  step="0.001"
                  value={progress}
                  onChange={(e) => {
                    setProgress(Number(e.target.value));
                    setPlaying(false);
                  }}
                />
                <div className="track-fill" style={{ width: `${progress * 100}%` }} />
              </div>
              <IconButton
                title={t('Повторять', 'Loop')}
                active={loop}
                onClick={() => setLoop(!loop)}
              >
                <Repeat size={16} />
              </IconButton>
              <select
                aria-label="Скорость анимации"
                value={speed}
                onChange={(e) => setSpeed(Number(e.target.value))}
              >
                {[0.1, 0.25, 0.5, 1, 1.5, 2, 3, 5].map((v) => (
                  <option value={v} key={v}>
                    {v}×
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </main>
      <aside className={`right-panel ${rightOpen ? 'open' : ''}`}>
        <div className="properties-heading">
          <span>
            <SlidersHorizontal size={16} />
            {t('Свойства', 'Properties')}
          </span>
          <IconButton
            title={t('Свернуть свойства', 'Collapse properties')}
            onClick={() => setRightOpen(false)}
          >
            <PanelRightClose size={17} />
          </IconButton>
        </div>
        {object ? (
          <div className="properties-scroll">
            <div className="property-object">
              <span className="object-type-icon" style={{ color: object.color }}>
                {project.mode === '2d' ? 'ƒ' : '◇'}
              </span>
              <div>
                <b>{object.name}</b>
                <small>
                  {project.mode === '2d'
                    ? t('Математический объект', 'Mathematical object')
                    : t('Пространственный объект', 'Spatial object')}
                </small>
              </div>
            </div>
            <div className="property-section">
              <div className="section-title">
                {t('Основное', 'General')}
                <ChevronDown size={13} />
              </div>
              <label className="field">
                {t('Название', 'Name')}
                <input
                  value={object.name}
                  maxLength={60}
                  onChange={(e) => s.updateObject(object.id, { name: e.target.value })}
                />
              </label>
              <label className="field">
                {t('Группа', 'Group')}
                <input
                  value={object.folder || ''}
                  placeholder={t('Без группы', 'No group')}
                  onChange={(e) => s.updateObject(object.id, { folder: e.target.value })}
                />
              </label>
              <button
                className="property-toggle"
                onClick={() => s.updateObject(object.id, { visible: !object.visible })}
              >
                <span>
                  <Eye size={14} />
                  {t('Показывать объект', 'Show object')}
                </span>
                <span className={`switch ${object.visible ? 'on' : ''}`} />
              </button>
            </div>
            <div className="property-section">
              <div className="section-title">
                {t('Внешний вид', 'Appearance')}
                <ChevronDown size={13} />
              </div>
              <label className="field">{t('Цвет объекта', 'Object color')}</label>
              <div className="color-picker">
                {palette.map((c) => (
                  <button
                    key={c}
                    aria-label={`Цвет ${c}`}
                    className={object.color === c ? 'chosen' : ''}
                    style={{ background: c }}
                    onClick={() => s.updateObject(object.id, { color: c })}
                  >
                    {object.color === c && <Check size={13} />}
                  </button>
                ))}
                <label className="custom-color" title="Выбрать цвет">
                  <Plus size={13} />
                  <input
                    aria-label="Произвольный цвет"
                    type="color"
                    value={object.color}
                    onChange={(e) => s.updateObject(object.id, { color: e.target.value })}
                  />
                </label>
              </div>
              <label className="field range-field">
                <span>
                  {t('Непрозрачность', 'Opacity')}
                  <b>{Math.round(object.opacity * 100)}%</b>
                </span>
                <input
                  aria-label="Непрозрачность"
                  type="range"
                  min="0.05"
                  max="1"
                  step="0.01"
                  value={object.opacity}
                  onChange={(e) =>
                    s.updateObject(object.id, { opacity: Number(e.target.value) }, false)
                  }
                />
              </label>
              {project.mode === '2d' && (
                <label className="field range-field">
                  <span>
                    {t('Толщина линии', 'Line width')}
                    <b>{object.width} px</b>
                  </span>
                  <input
                    aria-label="Толщина линии"
                    type="range"
                    min="1"
                    max="6"
                    step="0.5"
                    value={object.width}
                    onChange={(e) =>
                      s.updateObject(object.id, { width: Number(e.target.value) }, false)
                    }
                  />
                </label>
              )}
              {project.mode === '3d' && (
                <>
                  <label className="field">
                    {t('Представление поверхности', 'Surface display')}
                    <select value={style} onChange={(e) => setStyle(e.target.value as RenderStyle)}>
                      {[
                        ['solid', 'Сплошная'],
                        ['wire', 'Каркас'],
                        ['transparent', 'Полупрозрачная'],
                        ['points', 'Точки'],
                        ['grid', 'Сетка'],
                        ['contour', 'Линии уровня'],
                        ['combined', 'Комбинированная'],
                      ].map(([v, l]) => (
                        <option key={v} value={v}>
                          {l}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="field">
                    Камера
                    <select
                      defaultValue="iso"
                      onChange={(e) => sceneApi.current?.view(e.target.value)}
                    >
                      <option value="iso">Изометрический вид</option>
                      <option value="top">Сверху · XY</option>
                      <option value="bottom">Снизу</option>
                      <option value="front">Спереди · XZ</option>
                      <option value="side">Сбоку · YZ</option>
                    </select>
                  </label>
                  <button
                    className="subtle-button"
                    onClick={() => sceneApi.current?.view('projection')}
                  >
                    Переключить проекцию
                  </button>
                </>
              )}
            </div>
            <div className="property-section">
              <div className="section-title">
                {t('Построение', 'Construction')}
                <ChevronDown size={13} />
              </div>
              <button
                className="property-toggle"
                onClick={() => {
                  s.settings({ animations: !settings.animations });
                  if (settings.animations) {
                    setProgress(1);
                    setPlaying(false);
                  }
                }}
              >
                <span>{t('Плавная анимация', 'Smooth animation')}</span>
                <span className={`switch ${settings.animations ? 'on' : ''}`} />
              </button>
              <button
                className="subtle-button full"
                onClick={() => {
                  setProgress(0);
                  setPlaying(true);
                }}
              >
                <RotateCcw size={14} />
                {t('Повторить построение', 'Replay construction')}
              </button>
              {project.mode === '3d' && (
                <>
                  <button
                    className="property-toggle"
                    onClick={() => setSection(section === null ? 0 : null)}
                  >
                    <span>Секущая плоскость</span>
                    <span className={`switch ${section !== null ? 'on' : ''}`} />
                  </button>
                  {section !== null && (
                    <div className="section-rotation">
                      <label className="field range-field">
                        <span>
                          Смещение плоскости Z<b>{section.toFixed(1)}</b>
                        </span>
                        <input
                          aria-label="Высота сечения"
                          type="range"
                          min="-5"
                          max="5"
                          step=".1"
                          value={section}
                          onChange={(e) => setSection(Number(e.target.value))}
                        />
                      </label>
                      <label className="field range-field">
                        <span>
                          Наклон<b>{sectionTilt}°</b>
                        </span>
                        <input
                          aria-label="Наклон сечения"
                          type="range"
                          min="-90"
                          max="90"
                          step="1"
                          value={sectionTilt}
                          onChange={(e) => setSectionTilt(Number(e.target.value))}
                        />
                      </label>
                      <label className="field range-field">
                        <span>
                          Поворот<b>{sectionAzimuth}°</b>
                        </span>
                        <input
                          aria-label="Поворот сечения"
                          type="range"
                          min="0"
                          max="360"
                          step="1"
                          value={sectionAzimuth}
                          onChange={(e) => setSectionAzimuth(Number(e.target.value))}
                        />
                      </label>
                    </div>
                  )}
                </>
              )}
            </div>
            <div className="property-section">
              <div className="section-title">{t('Инструменты', 'Tools')}</div>
              <button className="property-action" onClick={() => setModal('calculator')}>
                <Calculator size={16} />
                {t('Числа и комплексная арифметика', 'Numbers and complex arithmetic')}
                <ChevronRight size={14} />
              </button>
              <button className="property-action" onClick={() => setModal('geometry')}>
                <Ruler size={16} />
                {t('Геометрия и измерения 3D', '3D geometry and measurements')}
                <ChevronRight size={14} />
              </button>
              <button
                className="property-action"
                onClick={() => {
                  setTab('analysis');
                  setLeftOpen(true);
                }}
              >
                <span className="integral-icon">∫</span>
                {t('Исследовать функцию', 'Analyze function')}
                <ChevronRight size={14} />
              </button>
              <button className="property-action" onClick={() => setModal('keyboard')}>
                <Keyboard size={16} />
                {t('Открыть редактор формул', 'Open formula editor')}
                <ChevronRight size={14} />
              </button>
              <button className="property-action" onClick={() => s.duplicate(object.id)}>
                <Copy size={15} />
                {t('Дублировать объект', 'Duplicate object')}
                <ChevronRight size={14} />
              </button>
            </div>
            {project.mode === '2d' && !object.kind && (
              <GeometryProperties
                expression={object.expression}
                scope={Object.fromEntries(project.parameters.map((p) => [p.name, p.value]))}
                selected={highlight?.key}
                onHighlight={setHighlight}
              />
            )}
            <SpatialPanel object={object} />
            <ArtProperties object={object} />
            <details className="property-section motion-object">
              <summary>Анимация этого объекта</summary>
              <MotionSettings
                individual
                value={{ ...settings.motion, ...object.animation }}
                onChange={(animation) => s.updateObject(object.id, { animation })}
              />
              <button
                className="subtle-button full"
                onClick={() => s.updateObject(object.id, { animation: undefined })}
              >
                Использовать общие настройки
              </button>
            </details>
            <button className="delete-object" onClick={() => s.remove(object.id)}>
              <Trash2 size={14} />
              {t('Удалить объект', 'Delete object')}
            </button>
          </div>
        ) : (
          <div className="empty-properties">
            <SlidersHorizontal size={25} />
            <p>
              {t(
                'Выберите объект, чтобы настроить его отображение.',
                'Select an object to customize its appearance.',
              )}
            </p>
          </div>
        )}
        <div className="right-footer">
          <span className="shortcut-key">?</span>
          <button onClick={() => setModal('help')}>
            {t('Горячие клавиши и помощь', 'Shortcuts and help')}
          </button>
        </div>
      </aside>
      <footer className="statusbar">
        <span className="status-left">
          <span className={`status-dot ${online ? 'online' : ''}`} />
          {t('Всё остаётся на вашем устройстве', 'Everything stays on your device')}
        </span>
        <span>
          {project.mode.toUpperCase()}
          <i /> {t('Объектов', 'Objects')}: {objectCount}
          <i />
          {settings.quality === 'auto'
            ? t('Качество: авто', 'Quality: auto')
            : settings.quality === 'low'
              ? t('Качество: низкое', 'Quality: low')
              : t('Качество: высокое', 'Quality: high')}
        </span>
        <button onClick={() => setModal('help')}>
          NEXUS <b>v2.0</b>
        </button>
      </footer>
      <div className="mobile-dock">
        <button onClick={() => setModal('art')}>
          <Palette size={18} />
          Art
        </button>
        <button
          className={leftOpen ? 'active' : ''}
          onClick={() => {
            setLeftOpen(!leftOpen);
            setRightOpen(false);
          }}
        >
          <Activity size={18} />
          {t('Выражения', 'Expressions')}
        </button>
        <button
          onClick={() => {
            setLeftOpen(false);
            setRightOpen(false);
          }}
        >
          <MousePointer2 size={18} />
          {t('Пространство', 'Space')}
        </button>
        <button
          className={rightOpen ? 'active' : ''}
          onClick={() => {
            setRightOpen(!rightOpen);
            setLeftOpen(false);
          }}
        >
          <SlidersHorizontal size={18} />
          {t('Свойства', 'Properties')}
        </button>
      </div>
      {toast && (
        <div className="toast" role="status">
          <Info size={17} />
          {toast}
          <button onClick={() => setToast('')} aria-label="Закрыть уведомление">
            <X size={15} />
          </button>
        </div>
      )}
      {s.error && <div className="storage-error">{s.error}</div>}
      {recording && (
        <div className="recording">
          <span className="record-dot" />
          Запись WebM<button onClick={() => recordRef.current?.stop()}>Завершить</button>
        </div>
      )}
      <input
        ref={importRef}
        type="file"
        accept=".json,.nexus"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          if (file.size > 20_000_000) {
            showToast('Максимальный размер проекта — 20 МБ');
            return;
          }
          void file
            .text()
            .then((text) => {
              s.load(validateProject(JSON.parse(text)));
              showToast('Проект импортирован');
              setModal(null);
            })
            .catch((err) => showToast(`Ошибка импорта: ${err.message}`));
          e.target.value = '';
        }}
      />
      {modal && (
        <Dialog
          title={titles[modal]}
          subtitle={
            modal === 'templates'
              ? t(
                  'Начните с идеи. Измените её до неузнаваемости.',
                  'Start with an idea. Make it your own.',
                )
              : undefined
          }
          onClose={() => setModal(null)}
          wide={['templates', 'ink', 'algebra', 'art', 'art-studio'].includes(modal)}
        >
          {modal === 'templates' && (
            <>
              <label className="search-input">
                <Search size={18} />
                <input
                  autoFocus
                  placeholder={t('Найти пример…', 'Search examples…')}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                <kbd>Ctrl K</kbd>
              </label>
              <div className="library-tabs">
                <button
                  className={project.mode === '2d' ? 'active' : ''}
                  onClick={() => s.mode('2d')}
                >
                  2D · {t('Графики и кривые', 'Graphs and curves')}
                </button>
                <button
                  className={project.mode === '3d' ? 'active' : ''}
                  onClick={() => s.mode('3d')}
                >
                  3D · {t('Поверхности и тела', 'Surfaces and solids')}
                </button>
              </div>
              <div className="template-grid">
                {(project.mode === '2d' ? templates2D : templates3D)
                  .filter((v) =>
                    (v.name + v.tag + v.description).toLowerCase().includes(search.toLowerCase()),
                  )
                  .map((template, i) => (
                    <button
                      key={template.name}
                      className="template-card"
                      onClick={() => applyTemplate(template)}
                      style={
                        { '--template-color': palette[i % palette.length] } as React.CSSProperties
                      }
                    >
                      <div className="template-preview">
                        <span>{template.icon}</span>
                        <div className="template-grid-lines" />
                      </div>
                      <div className="template-copy">
                        <span className="eyebrow">{template.tag}</span>
                        <h3>{template.name}</h3>
                        <p>{template.description}</p>
                      </div>
                    </button>
                  ))}
              </div>
            </>
          )}
          {modal === 'export' && (
            <div className="export-dialog">
              <div className="export-intro">
                <Download size={27} />
                <div>
                  <h3>{project.name}</h3>
                  <p>
                    {objectCount} объектов · {project.mode.toUpperCase()}
                  </p>
                </div>
              </div>
              <div className="export-grid">
                {[
                  ['png', 'PNG', 'Изображение графиков'],
                  ['json', 'JSON', 'Полный проект NEXUS'],
                  ['svg', 'SVG', 'Векторные 2D-графики'],
                  ['csv', 'CSV', 'Значения y=f(x), −10…10'],
                  ['latex', 'LaTeX', 'Математические выражения'],
                  ['glb', 'GLB', 'Трёхмерная геометрия'],
                  ['webm', 'WebM', 'Анимация · до 120 секунд'],
                ].map(([id, label, description]) => (
                  <button
                    key={id}
                    disabled={
                      (id === 'svg' && project.mode === '3d') ||
                      (id === 'glb' && project.mode === '2d') ||
                      false
                    }
                    className="export-format"
                    onClick={() => void performExport(id)}
                  >
                    <b>{label}</b>
                    <span>{description}</span>
                    <Download size={16} />
                  </button>
                ))}
              </div>
              {project.mode === '2d' && (
                <div className="export-options">
                  <label className="field">
                    Разрешение PNG
                    <select value={scale} onChange={(e) => setScale(Number(e.target.value))}>
                      <option value="1">1×</option>
                      <option value="2">2×</option>
                      <option value="4">4×</option>
                    </select>
                  </label>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={transparent}
                      onChange={(e) => setTransparent(e.target.checked)}
                    />
                    Прозрачный фон
                  </label>
                </div>
              )}
              <button className="subtle-button full" onClick={() => void performExport('share')}>
                <Link size={17} />
                Скопировать ссылку на проект
              </button>
              <button className="subtle-button full" onClick={() => importRef.current?.click()}>
                <Upload size={17} />
                Импортировать проект JSON
              </button>
              <p className="muted small">
                PNG/SVG в 2D экспортируют математические объекты без интерфейса и сетки. GLB
                сохраняет геометрию и материалы поддерживаемых объектов.
              </p>
            </div>
          )}
          {modal === 'settings' && (
            <div className="settings-dialog">
              <div className="settings-group">
                <h3>Внешний вид</h3>
                <div className="theme-options">
                  <button
                    className={settings.theme === 'dark' ? 'active' : ''}
                    onClick={() => s.settings({ theme: 'dark' })}
                  >
                    <Moon size={19} />
                    Тёмная
                  </button>
                  <button
                    className={settings.theme === 'light' ? 'active' : ''}
                    onClick={() => s.settings({ theme: 'light' })}
                  >
                    <Sun size={19} />
                    Светлая
                  </button>
                </div>
                <label className="field">
                  Язык / Language
                  <select
                    value={settings.language}
                    onChange={(e) => s.settings({ language: e.target.value as 'ru' | 'en' })}
                  >
                    <option value="ru">Русский</option>
                    <option value="en">English</option>
                  </select>
                </label>
                {(
                  [
                    ['grid', 'Координатная сетка'],
                    ['labels', 'Подписи осей'],
                    ['glow', 'Свечение 2D-графиков'],
                    ['snap', 'Привязка точек к сетке'],
                    ['animations', 'Анимации построения'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    className="property-toggle"
                    key={key}
                    onClick={() => s.settings({ [key]: !settings[key] })}
                  >
                    <span>{label}</span>
                    <span className={`switch ${settings[key] ? 'on' : ''}`} />
                  </button>
                ))}
              </div>
              <div className="settings-group">
                <h3>Движение и трансформации</h3>
                <MotionSettings
                  value={settings.motion ?? DEFAULT_MOTION}
                  onChange={(motion) =>
                    s.settings({ motion: { ...DEFAULT_MOTION, ...settings.motion, ...motion } })
                  }
                />
              </div>
              <div className="settings-group">
                <h3>Вычисления и графика</h3>
                <label className="field">
                  Качество
                  <select
                    value={settings.quality}
                    onChange={(e) =>
                      s.settings({ quality: e.target.value as 'auto' | 'low' | 'high' })
                    }
                  >
                    <option value="auto">Автоматическое</option>
                    <option value="high">Высокое</option>
                    <option value="low">Низкое</option>
                  </select>
                </label>
                <label className="field">
                  Аргумент явных тригонометрических графиков
                  <select
                    value={settings.radians ? 'rad' : 'deg'}
                    onChange={(e) => s.settings({ radians: e.target.value === 'rad' })}
                  >
                    <option value="rad">Радианы</option>
                    <option value="deg">Градусы</option>
                  </select>
                </label>
                <p className="muted small">
                  Анализ функций использует радианы. Режим градусов применяется к аргументам
                  sin/cos/tan и обратным функциям в явных графиках.
                </p>
                <label className="field">
                  Соотношение масштаба Y : X
                  <input
                    type="number"
                    min=".1"
                    max="10"
                    step=".1"
                    value={project.viewport.ratio}
                    onChange={(e) =>
                      s.viewport({
                        ...project.viewport,
                        ratio: Math.min(10, Math.max(0.1, Number(e.target.value))),
                      })
                    }
                  />
                </label>
              </div>
            </div>
          )}
          {modal === 'projects' && (
            <ProjectList onClose={() => setModal(null)} onToast={showToast} />
          )}
          {modal === 'help' && (
            <div className="help-dialog">
              <div className="help-hero">
                <span className="help-symbol">N</span>
                <h3>Математика становится видимой.</h3>
                <p>Вводите формулы, исследуйте связи и меняйте взгляд на привычные вещи.</p>
              </div>
              <h3>Быстрый старт</h3>
              <p>
                Введите <code>y = sin(x)</code> или <code>x² + y² = 9</code>. Для параметров
                используйте <code>y = a*x^2</code> и создайте предложенный ползунок.
              </p>
              <p>
                В 3D: <code>z = sin(x)*cos(y)</code>, <code>x²+y²+z²=9</code>,{' '}
                <code>sphere(2)</code>, <code>cube(3)</code>, <code>torus(2,0.5)</code>.
              </p>
              <p>
                Кусочная функция: <code>y = x &lt; 0 ? -x : x^2</code>. Полярная:{' '}
                <code>r = 3*cos(5*theta)</code>. Кривая: <code>param(cos(t),sin(t),0,2pi)</code>.
              </p>
              <div className="shortcuts">
                {[
                  ['Ctrl Z', 'Отменить'],
                  ['Ctrl Shift Z', 'Повторить'],
                  ['Ctrl S', 'Сохранить'],
                  ['Ctrl K', 'Библиотека'],
                  ['Пробел', 'Запуск / пауза'],
                  ['Home', 'Исходный вид'],
                ].map(([key, label]) => (
                  <div key={key}>
                    <span>{label}</span>
                    <kbd>{key}</kbd>
                  </div>
                ))}
              </div>
              <div className="notice">
                <Info size={18} />
                <p>
                  NEXUS 2.0. Art приближает геометрию штрихов и изображений; исходные уравнения не
                  восстанавливаются точно. Ввод формул от руки распознаёт отдельные символы. Неявные
                  поверхности ограничены кубом −5…5. Численный анализ может пропускать кратные
                  корни. Подробный статус — в DEVELOPMENT.md.
                </p>
              </div>
              <a
                className="repository-link"
                href="https://github.com/vorotninegor-png/NEXUS"
                target="_blank"
                rel="noreferrer"
              >
                <GitBranch size={16} />
                Открытый исходный код на GitHub
              </a>
            </div>
          )}
          {modal === 'ink' && (
            <Suspense fallback={<p>Загружаем холст…</p>}>
              <Handwriting
                onInsert={(text) => {
                  s.add(text);
                  setModal(null);
                }}
              />
            </Suspense>
          )}
          {modal === 'keyboard' && (
            <Suspense fallback={<p>Загружаем редактор…</p>}>
              <FormulaEditor
                expression={object?.expression || 'y=x^2'}
                onInsert={(text) => {
                  if (object) s.updateObject(object.id, { expression: text });
                  else s.add(text);
                  setModal(null);
                }}
              />
            </Suspense>
          )}
          {modal === 'algebra' && <LinearAlgebra />}
          {modal === 'geometry' && <GeometryWorkbench />}
          {modal === 'calculator' && <ScalarCalculator />}
          {modal === 'art' && (
            <Suspense fallback={<p>Загрузка Art…</p>}>
              <ArtGallery onApply={applyArt} onDraw={() => setModal('art-studio')} />
            </Suspense>
          )}
          {modal === 'art-studio' && (
            <Suspense fallback={<p>Загрузка инструментов…</p>}>
              <ArtStudio
                onAccept={(curves) =>
                  applyArt(
                    {
                      id: 'custom',
                      name: 'Мой рисунок',
                      description: 'Локальное приближение контуров',
                      bounds: [-4, 4, -3, 3],
                      objects: curves.map((c, i) => ({
                        ...makeObject(c.expression, i, c.name),
                        color: c.color || palette[i % palette.length],
                        fill: c.fill ?? false,
                        layer: i,
                        artOrder: i,
                        folder: 'Мой рисунок',
                      })),
                    },
                    false,
                  )
                }
              />
            </Suspense>
          )}
          {modal === 'history' && (
            <div className="history-list">
              <p className="muted">
                Последние 60 изменений. История автоматически сохраняется на устройстве.
              </p>
              <div className="action-row">
                <button disabled={!s.past.length} onClick={s.undo}>
                  <Undo2 size={16} />
                  Отменить
                </button>
                <button disabled={!s.future.length} onClick={s.redo}>
                  <Redo2 size={16} />
                  Повторить
                </button>
              </div>
              {[...s.past].reverse().map((p, i) => (
                <div className="history-item" key={i}>
                  <History size={16} />
                  <div>
                    <b>{p.name}</b>
                    <small>
                      {p.objects.length} объектов · {new Date(p.updatedAt).toLocaleTimeString('ru')}
                    </small>
                  </div>
                  <button
                    onClick={() => {
                      s.load(p);
                      setModal(null);
                    }}
                  >
                    Восстановить
                  </button>
                </div>
              ))}
            </div>
          )}
        </Dialog>
      )}
    </div>
  );
}
