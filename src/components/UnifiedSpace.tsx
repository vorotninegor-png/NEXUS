import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Plot2D, type AnalysisOverlay } from './Plot2D';
import type { GeometryFeature } from '../math/geometry';
import type { Project } from '../types';
import type { SceneAPI, RenderStyle } from './Plot3D';
import { MotionVector } from '../math/motion';
import { useReducedMotion } from './useReducedMotion';
const Plot3D = lazy(() => import('./Plot3D').then((m) => ({ default: m.Plot3D })));
export function UnifiedSpace({
  project,
  progress,
  overlay,
  onErrors,
  tool,
  svgRef,
  presentation,
  highlight,
  style,
  apiRef,
  section,
  sectionNormal,
}: {
  project: Project;
  progress: number;
  overlay: AnalysisOverlay | null;
  onErrors: (e: Record<string, string>) => void;
  tool: string;
  svgRef: React.RefObject<string>;
  presentation: boolean;
  highlight: GeometryFeature | null;
  style: RenderStyle;
  apiRef: React.RefObject<SceneAPI | null>;
  section: number | null;
  sectionNormal: [number, number, number];
}) {
  const [mounted3d, setMounted3d] = useState(project.mode === '3d'),
    [ready, setReady] = useState(false),
    [mix, setMix] = useState(0),
    motion = useRef(new MotionVector([0], performance.now())),
    mode = useRef(project.mode),
    lastMode = useRef(project.mode);
  mode.current = project.mode;
  const twoErrors = useCallback(
      (errors: Record<string, string>) => {
        if (mode.current === '2d') onErrors(errors);
      },
      [onErrors],
    ),
    threeErrors = useCallback(
      (errors: Record<string, string>) => {
        if (mode.current === '3d') onErrors(errors);
      },
      [onErrors],
    );
  const onReady = useCallback(() => setReady(true), []);
  const reducedMotion = useReducedMotion();
  useEffect(() => {
    if (project.mode === '3d') setMounted3d(true);
    if (!ready && project.mode === '3d') return;
    const now = performance.now(),
      reduced = reducedMotion || !project.settings.animations;
    const target = project.mode === '3d' ? 1 : 0;
    if (reduced) motion.current.snap([target], now);
    else motion.current.retarget([target], now, 900);
    let frame = 0;
    const tick = (now: number) => {
      const current = motion.current.sample(now);
      setMix(current.value[0]);
      apiRef.current?.dimension(current.value[0], project.viewport);
      if (current.active) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    lastMode.current = project.mode;
    return () => cancelAnimationFrame(frame);
  }, [project.mode, ready, project.settings.animations, reducedMotion]);
  return (
    <div
      className="unified-space"
      data-dimension={project.mode}
      data-dimension-blend={mix.toFixed(3)}
    >
      <div
        className={`dimension-layer two ${project.mode === '2d' ? 'interactive' : ''}`}
        style={{ opacity: 1 - mix, pointerEvents: project.mode === '2d' ? 'auto' : 'none' }}
        aria-hidden={mix > 0.99}
      >
        <Plot2D
          progress={progress}
          overlay={overlay}
          onErrors={twoErrors}
          tool={tool}
          svgRef={svgRef}
          presentation={presentation}
          highlight={highlight}
          active={mix < 0.999}
        />
      </div>
      {mounted3d && (
        <div
          className={`dimension-layer three ${project.mode === '3d' ? 'interactive' : ''}`}
          style={{ opacity: mix, pointerEvents: project.mode === '3d' ? 'auto' : 'none' }}
          aria-hidden={mix < 0.001}
        >
          <Suspense fallback={null}>
            <Plot3D
              progress={progress}
              style={style}
              onErrors={threeErrors}
              apiRef={apiRef}
              section={section}
              sectionNormal={sectionNormal}
              presentation={presentation}
              active={project.mode === '3d' || mix > 0}
              onReady={onReady}
            />
          </Suspense>
        </div>
      )}
    </div>
  );
}
