import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { useStore } from '../state/store';
import { sliceTriangles } from '../math/section';
import { describe, normalize, safeCompile, splitTop } from '../math/engine';
import type { MathObject, MeshData, Viewport, Project } from '../types';
import { MotionVector, easing } from '../math/motion';
import { SceneMotion } from '../lib/scene-motion';
import { useReducedMotion } from './useReducedMotion';
export interface SceneAPI {
  view: (name: string) => void;
  exportGLB: () => Promise<ArrayBuffer>;
  zoom: (factor: number) => void;
  dimension: (blend: number, view: Viewport) => void;
  restoreCamera: (camera: Project['camera'], view: Viewport) => void;
}
export type RenderStyle =
  'solid' | 'wire' | 'transparent' | 'points' | 'grid' | 'combined' | 'contour';
export function Plot3D({
  progress = 1,
  style = 'combined',
  onErrors,
  apiRef,
  section,
  presentation = false,
  sectionNormal = [0, 0, 1],
  active = true,
  onReady,
}: {
  progress?: number;
  active?: boolean;
  onReady?: () => void;
  sectionNormal?: [number, number, number];
  presentation?: boolean;
  style?: RenderStyle;
  onErrors: (errors: Record<string, string>) => void;
  apiRef: React.RefObject<SceneAPI | null>;
  section: number | null;
}) {
  const host = useRef<HTMLDivElement>(null),
    runtime = useRef<{
      scene: THREE.Scene;
      group: THREE.Group;
      renderer: THREE.WebGLRenderer;
      camera: THREE.PerspectiveCamera | THREE.OrthographicCamera;
      controls: OrbitControls;
      grid: THREE.GridHelper;
      axes: THREE.Group;
    } | null>(null),
    worker = useRef<Worker | null>(null);
  const orbit = useRef<Project['camera'] | null>(null),
    dimensionBlend = useRef(0),
    wasSpatial = useRef(false),
    cameraMotion = useRef<MotionVector | null>(null),
    cameraMoving = useRef(false),
    notifiedReady = useRef(false),
    validMeshes = useRef(new Map<string, MeshData>());
  const sceneMotion = useRef(new SceneMotion());
  const meshRequest = useRef(0),
    meshEditTimer = useRef<ReturnType<typeof setTimeout> | null>(null),
    lastMeshGeometry = useRef('');
  const [meshProgress, setMeshProgress] = useState({ done: 0, total: 0 });
  const [computedVariables, setComputedVariables] = useState<Record<string, number>>({});
  const reduced = useReducedMotion(),
    [paused, setPaused] = useState(false);
  const [smallCanvas, setSmallCanvas] = useState(false);
  const [error, setError] = useState(''),
    [meshes, setMeshes] = useState<MeshData[]>([]),
    [busy, setBusy] = useState(false);
  const computingMesh = useRef(false),
    pendingMesh = useRef<unknown>(null),
    meshTimer = useRef<ReturnType<typeof setTimeout> | null>(null),
    meshPump = useRef<() => void>(() => {});
  const project = useStore((s) => s.project),
    state = useRef({
      progress,
      section,
      presentation,
      count: project.objects.length,
      theme: project.settings.theme,
      active,
      reduced,
    });
  state.current = {
    progress,
    section,
    presentation,
    count: project.objects.length,
    theme: project.settings.theme,
    active,
    reduced,
  };
  const requestScope = Object.fromEntries(project.parameters.map((p) => [p.name, p.value]));
  const meshGeometry = JSON.stringify(
    project.objects.map((o) => [
      o.id,
      o.expression,
      o.visible,
      o.domain,
      o.spatial,
      o.transform,
      o.fill,
    ]),
  );
  const scope = { ...requestScope, ...computedVariables };
  const resolvedQuality =
    project.settings.quality === 'auto'
      ? smallCanvas || navigator.hardwareConcurrency <= 4
        ? 'low'
        : 'high'
      : project.settings.quality;
  const primitiveScopeKey = project.objects.some(
    (o) =>
      /^(sphere|ellipsoid|cube|box|pyramid|cylinder|cone|torus)\(/.test(normalize(o.expression)) ||
      describe(o.expression).kind === 'point',
  )
    ? JSON.stringify(scope)
    : '';
  useEffect(() => {
    if (!host.current) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        preserveDrawingBuffer: true,
      });
    } catch {
      setError('WebGL недоступен. Включите аппаратное ускорение браузера.');
      return;
    }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.localClippingEnabled = true;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    host.current.appendChild(renderer.domElement);
    renderer.domElement.setAttribute('aria-label', 'Интерактивное трёхмерное пространство');
    renderer.domElement.dataset.testid = 'plot-3d';
    const scene = new THREE.Scene(),
      group = new THREE.Group();
    scene.add(group);
    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 200);
    camera.up.set(0, 0, 1);
    camera.position.set(10, -14, 11);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.target.set(0, 0, 0.5);
    controls.minDistance = 2;
    controls.maxDistance = 65;
    controls.update();
    scene.add(new THREE.AmbientLight('#ffffff', 1.8));
    const light = new THREE.DirectionalLight('#e4d6ff', 3);
    light.position.set(4, -3, 10);
    scene.add(light);
    const rim = new THREE.DirectionalLight('#9bc6ff', 1.6);
    rim.position.set(-5, 4, 2);
    scene.add(rim);
    const grid = new THREE.GridHelper(16, 32, '#5e586f', '#31303a');
    grid.rotation.x = Math.PI / 2;
    grid.position.z = -0.015;
    scene.add(grid);
    const axes = new THREE.Group();
    for (const [dir, color] of [
      [new THREE.Vector3(7, 0, 0), '#c17b96'],
      [new THREE.Vector3(0, 7, 0), '#73bca9'],
      [new THREE.Vector3(0, 0, 7), '#a18cdb'],
    ] as const) {
      const geometry = new THREE.BufferGeometry().setFromPoints([dir.clone().negate(), dir]);
      axes.add(
        new THREE.Line(
          geometry,
          new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.65 }),
        ),
      );
    }
    scene.add(axes);
    const r: {
      scene: THREE.Scene;
      group: THREE.Group;
      renderer: THREE.WebGLRenderer;
      camera: THREE.PerspectiveCamera | THREE.OrthographicCamera;
      controls: OrbitControls;
      grid: THREE.GridHelper;
      axes: THREE.Group;
    } = { scene, group, renderer, camera, controls, grid, axes };
    runtime.current = r;
    orbit.current = project.camera ?? {
      position: [project.viewport.x + 10, project.viewport.y - 14, 11],
      target: [project.viewport.x, project.viewport.y, 0.5],
      projection: 'perspective',
      zoom: 1,
    };
    r.camera.position.fromArray(orbit.current.position);
    r.controls.target.fromArray(orbit.current.target);
    r.controls.update();
    const persist = () => {
      if (dimensionBlend.current < 0.999) return;
      const snapshot: NonNullable<Project['camera']> = {
        position: r.camera.position.toArray() as [number, number, number],
        target: r.controls.target.toArray() as [number, number, number],
        projection: r.camera instanceof THREE.OrthographicCamera ? 'orthographic' : 'perspective',
        zoom: r.camera.zoom,
      };
      orbit.current = snapshot;
      useStore.getState().change((p) => ({ ...p, camera: snapshot }), false);
    };
    let lastPersist = 0;
    const bindControls = () => {
      r.controls.addEventListener('end', persist);
      r.controls.addEventListener('change', () => {
        const now = performance.now();
        if (!cameraMoving.current && now - lastPersist > 180) {
          lastPersist = now;
          persist();
        }
      });
      r.controls.addEventListener('start', () => {
        cameraMoving.current = false;
        cameraMotion.current = null;
      });
    };
    bindControls();

    const resize = () => {
      if (!host.current) return;
      const { clientWidth: w, clientHeight: h } = host.current;
      setSmallCanvas(w < 500);
      renderer.setSize(w, h);
      if (r.camera instanceof THREE.PerspectiveCamera) r.camera.aspect = w / h;
      else {
        r.camera.left = (-9 * w) / h;
        r.camera.right = (9 * w) / h;
        r.camera.top = 9;
        r.camera.bottom = -9;
      }
      r.camera.updateProjectionMatrix();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(host.current);
    resize();
    apiRef.current = {
      restoreCamera: (saved, view) => {
        const snapshot = saved || {
          position: [view.x + 10, view.y - 14, 11] as [number, number, number],
          target: [view.x, view.y, 0.5] as [number, number, number],
          projection: 'perspective' as const,
          zoom: 1,
        };
        if (
          r.camera instanceof THREE.OrthographicCamera !==
          (snapshot.projection === 'orthographic')
        )
          apiRef.current?.view('projection');
        orbit.current = snapshot;
        r.camera.position.fromArray(snapshot.position);
        r.controls.target.fromArray(snapshot.target);
        r.camera.zoom = snapshot.zoom;
        r.camera.up.set(0, 0, 1);
        r.camera.updateProjectionMatrix();
        r.controls.update();
        cameraMoving.current = false;
        cameraMotion.current = null;
      },
      dimension: (value, view) => {
        const mix = Math.max(0, Math.min(1, value));
        if (wasSpatial.current && mix < 0.999) {
          orbit.current = {
            position: r.camera.position.toArray() as [number, number, number],
            target: r.controls.target.toArray() as [number, number, number],
            projection:
              r.camera instanceof THREE.OrthographicCamera ? 'orthographic' : 'perspective',
            zoom: r.camera.zoom,
          };
          wasSpatial.current = false;
        }
        dimensionBlend.current = mix;
        const saved = orbit.current!;
        if (mix >= 1 && wasSpatial.current) return;
        const height = host.current?.clientHeight || 600,
          distance =
            r.camera instanceof THREE.PerspectiveCamera
              ? height / (2 * view.scale * Math.tan((r.camera.fov * Math.PI) / 360))
              : 20;
        const top = new THREE.Vector3(view.x, view.y, distance),
          target = new THREE.Vector3(view.x, view.y, 0);
        r.camera.position.copy(top.lerp(new THREE.Vector3(...saved.position), mix));
        r.controls.target.copy(target.lerp(new THREE.Vector3(...saved.target), mix));
        r.camera.up.set(0, 1 - mix, mix).normalize();
        if (r.camera instanceof THREE.OrthographicCamera) {
          r.camera.zoom = ((18 * view.scale) / height) * (1 - mix) + saved.zoom * mix;
          r.camera.updateProjectionMatrix();
        }
        r.controls.enabled = mix >= 0.999;
        r.controls.enableDamping = mix >= 0.999;
        r.camera.lookAt(r.controls.target);
        if (mix >= 0.999) {
          wasSpatial.current = true;
          r.controls.update();
        }
      },

      view: (name) => {
        const vectors: Record<string, number[]> = {
          top: [0, 0, 20],
          bottom: [0, 0, -20],
          front: [0, -20, 0],
          side: [20, 0, 0],
          iso: [10, -14, 11],
        };
        if (name === 'projection') {
          const p = r.camera.position.clone(),
            target = r.controls.target.clone();
          r.controls.dispose();
          r.camera =
            r.camera instanceof THREE.PerspectiveCamera
              ? new THREE.OrthographicCamera(-10, 10, 9, -9, 0.1, 200)
              : new THREE.PerspectiveCamera(40, 1, 0.1, 200);
          r.camera.up.set(0, 0, 1);
          r.camera.position.copy(p);
          r.controls = new OrbitControls(r.camera, renderer.domElement);
          r.controls.enableDamping = true;
          bindControls();
          r.controls.target.copy(target);
          resize();
          r.controls.update();
          persist();
        } else {
          const v = vectors[name] || vectors.iso;
          const destination: NonNullable<Project['camera']> = {
            position: v as [number, number, number],
            target: [0, 0, 0.5],
            projection:
              r.camera instanceof THREE.OrthographicCamera ? 'orthographic' : 'perspective',
            zoom: r.camera.zoom,
          };
          orbit.current = destination;
          useStore.getState().change((p) => ({ ...p, camera: destination }), false);
          cameraMotion.current ||= new MotionVector(
            [...r.camera.position.toArray(), ...r.controls.target.toArray()],
            performance.now(),
          );
          cameraMotion.current.retarget([...v, 0, 0, 0.5], performance.now(), 650);
          if (
            !useStore.getState().project.settings.animations ||
            matchMedia('(prefers-reduced-motion: reduce)').matches
          )
            cameraMotion.current.snap([...v, 0, 0, 0.5], performance.now());
          cameraMoving.current = true;
        }
      },
      zoom: (f) => {
        if (r.camera instanceof THREE.PerspectiveCamera) {
          const target = r.camera.position
            .clone()
            .sub(r.controls.target)
            .multiplyScalar(f)
            .add(r.controls.target);
          cameraMotion.current ||= new MotionVector(
            [...r.camera.position.toArray(), ...r.controls.target.toArray()],
            performance.now(),
          );
          cameraMotion.current.retarget(
            [...target.toArray(), ...r.controls.target.toArray()],
            performance.now(),
            450,
          );
          cameraMoving.current = true;
          const destination: NonNullable<Project['camera']> = {
            position: target.toArray() as [number, number, number],
            target: r.controls.target.toArray() as [number, number, number],
            projection: 'perspective',
            zoom: r.camera.zoom,
          };
          orbit.current = destination;
          useStore.getState().change((p) => ({ ...p, camera: destination }), false);
        } else {
          r.camera.zoom = Math.max(0.2, Math.min(10, r.camera.zoom / f));
          r.camera.updateProjectionMatrix();
          persist();
        }
      },
      exportGLB: async () => {
        const exporter = new GLTFExporter();
        const copy = r.group.clone(true);
        copy.traverse((child) => {
          if (child.userData.ghost) child.visible = false;
          if (
            child instanceof THREE.Mesh ||
            child instanceof THREE.Line ||
            child instanceof THREE.Points
          ) {
            child.geometry = child.geometry.clone();
            const target = (child.userData.geometryMotion as MotionVector | undefined)?.target;
            if (target) {
              child.geometry.attributes.position.array.set(target);
              child.geometry.attributes.position.needsUpdate = true;
              if (child instanceof THREE.Mesh) child.geometry.computeVertexNormals();
            }
          }
          child.userData = {
            expression: child.userData.expression,
            objectId: child.userData.objectId,
          };
        });
        try {
          return (await exporter.parseAsync(copy, {
            binary: true,
            onlyVisible: true,
          })) as ArrayBuffer;
        } finally {
          copy.traverse((child) => {
            if (
              child instanceof THREE.Mesh ||
              child instanceof THREE.Line ||
              child instanceof THREE.Points
            )
              child.geometry.dispose();
          });
        }
      },
    };
    let raf = 0;
    const render = () => {
      raf = requestAnimationFrame(render);
      if (!state.current.active) return;
      r.controls.update();
      if (cameraMoving.current && cameraMotion.current) {
        const motion = cameraMotion.current.sample(performance.now());
        r.camera.position.set(motion.value[0], motion.value[1], motion.value[2]);
        r.controls.target.set(motion.value[3], motion.value[4], motion.value[5]);
        r.camera.up.set(0, 0, 1);
        r.camera.lookAt(r.controls.target);
        if (!motion.active) {
          cameraMoving.current = false;
          persist();
        }
      }
      scene.background = new THREE.Color(state.current.theme === 'dark' ? '#131418' : '#f5f5fc');
      group.traverse((child) => {
        if (
          child instanceof THREE.Mesh ||
          child instanceof THREE.Line ||
          child instanceof THREE.Points
        ) {
          const fraction =
            (state.current.presentation
              ? Math.max(
                  0,
                  Math.min(
                    1,
                    state.current.progress * state.current.count -
                      (child.userData.objectIndex || 0),
                  ),
                )
              : easing(state.current.reduced ? 1 : state.current.progress)) *
            (child.userData.reveal ?? 1);
          child.visible = fraction > 0;
          const full = child.geometry.index
            ? child.geometry.index.count
            : child.geometry.attributes.position.count;
          const unit =
            child instanceof THREE.Mesh ? 3 : child instanceof THREE.LineSegments ? 2 : 1;
          child.geometry.setDrawRange(0, Math.floor((full * fraction) / unit) * unit);
          const mat = child.material as THREE.Material & { clippingPlanes?: THREE.Plane[] };
          if (mat.clippingPlanes) mat.clippingPlanes[0].constant = state.current.section ?? 100;
        }
      });
      const moving = sceneMotion.current.update(group, performance.now());
      renderer.domElement.dataset.motion = String(moving);
      renderer.domElement.dataset.camera = r.camera.position
        .toArray()
        .map((n) => n.toFixed(3))
        .join(',');
      renderer.domElement.dataset.projection =
        r.camera instanceof THREE.OrthographicCamera ? 'orthographic' : 'perspective';
      renderer.render(scene, r.camera);
    };
    render();
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      r.controls.dispose();
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh || o instanceof THREE.Line || o instanceof THREE.Points) {
          o.geometry.dispose();
          const ms = Array.isArray(o.material) ? o.material : [o.material];
          ms.forEach((m) => m.dispose());
        }
      });
      renderer.dispose();
      renderer.domElement.remove();
      runtime.current = null;
      apiRef.current = null;
    };
  }, []);
  useEffect(() => {
    apiRef.current?.restoreCamera(project.camera, project.viewport);
  }, [project.id]);
  useEffect(() => {
    if (runtime.current) sceneMotion.current.pause(runtime.current.group, paused);
  }, [paused]);
  useEffect(
    () => () => {
      worker.current?.terminate();
      if (meshTimer.current) clearTimeout(meshTimer.current);
      if (meshEditTimer.current) clearTimeout(meshEditTimer.current);
    },
    [],
  );
  useEffect(() => {
    if (!worker.current) {
      const w = new Worker(new URL('../math/mesh.worker.ts', import.meta.url), { type: 'module' });
      worker.current = w;
      meshPump.current = () => {
        if (computingMesh.current || !pendingMesh.current) return;
        const data = pendingMesh.current;
        pendingMesh.current = null;
        computingMesh.current = true;
        setBusy(true);
        w.postMessage({ ...(data as Record<string, unknown>), request: ++meshRequest.current });
        meshTimer.current = setTimeout(() => {
          w.terminate();
          worker.current = null;
          computingMesh.current = false;
          setBusy(false);
          setError('Расчёт остановлен: превышено 15 секунд. Упростите выражение.');
        }, 15000);
      };
      w.onmessage = (e) => {
        if (e.data.request !== meshRequest.current) return;
        if (e.data.phase === 'progress') {
          setMeshProgress({ done: e.data.done, total: e.data.total });
          return;
        }
        if (meshTimer.current) clearTimeout(meshTimer.current);
        computingMesh.current = false;
        const data = e.data.meshes || e.data;
        setComputedVariables(e.data.variables || {});
        setMeshes(
          data.map((mesh: MeshData) => {
            if (mesh.error) {
              const old = validMeshes.current.get(mesh.id);
              return old ? { ...old, error: mesh.error } : mesh;
            }
            validMeshes.current.set(mesh.id, mesh);
            return mesh;
          }),
        );
        setError('');
        setBusy(false);
        meshPump.current();
      };
      w.onerror = () => {
        if (meshTimer.current) clearTimeout(meshTimer.current);
        computingMesh.current = false;
        setError('Ошибка вычисления поверхности');
        setBusy(false);
      };
    }
    const special = (o: MathObject) =>
      !o.spatial &&
      (/^(sphere|ellipsoid|cube|box|pyramid|cylinder|cone|torus)\(/.test(normalize(o.expression)) ||
        describe(o.expression).kind === 'point' ||
        (/^vector\(/.test(normalize(o.expression)) &&
          splitTop(normalize(o.expression).slice(7, -1)).some(
            (p) => splitTop(p.replace(/^\(|\)$/g, '')).length === 3,
          )));
    if (!active) return;
    const edit = !!lastMeshGeometry.current && lastMeshGeometry.current !== meshGeometry;
    lastMeshGeometry.current = meshGeometry;
    if (meshEditTimer.current) clearTimeout(meshEditTimer.current);
    if (edit) {
      ++meshRequest.current;
      worker.current?.postMessage({ type: 'cancel' });
      computingMesh.current = false;
      pendingMesh.current = null;
      if (meshTimer.current) clearTimeout(meshTimer.current);
    }
    const dispatch = () => {
      pendingMesh.current = {
        allObjects: project.objects,
        view: project.viewport,
        objects: project.objects.filter((o) => !special(o)),
        scope: requestScope,
        quality: resolvedQuality,
      };
      meshPump.current();
    };
    if (edit) {
      setBusy(true);
      meshEditTimer.current = setTimeout(dispatch, 190);
    } else dispatch();
  }, [meshGeometry, JSON.stringify(requestScope), resolvedQuality, active]);
  useEffect(() => {
    const r = runtime.current;
    if (!r) return;
    const { group } = r;
    const previous = [...group.children];
    previous.forEach((child) => group.remove(child));
    const errors: Record<string, string> = {};
    const tagRange = (from: number, o: MathObject) =>
      group.children.slice(from).forEach((child) =>
        child.traverse((c) => {
          c.userData.objectIndex = project.objects.findIndex((v) => v.id === o.id);
          c.userData.objectId = o.id;
        }),
      );
    const normal = new THREE.Vector3(...sectionNormal).normalize();
    const plane = new THREE.Plane(normal.clone().negate(), section ?? 100);
    const attach = (geometry: THREE.BufferGeometry, o: MathObject) => {
      const createdAt = group.children.length;
      if (!geometry.index) {
        geometry.deleteAttribute('normal');
        const merged = mergeVertices(geometry);
        geometry.dispose();
        geometry = merged;
      }
      geometry.computeVertexNormals();
      if (style === 'contour') {
        geometry.computeBoundingBox();
        const lo = geometry.boundingBox!.min.z,
          hi = geometry.boundingBox!.max.z;
        const segments: number[] = [];
        for (let i = 1; i < 17; i++)
          segments.push(
            ...sliceTriangles(
              geometry.attributes.position.array,
              geometry.index?.array,
              [0, 0, 1],
              lo + ((hi - lo) * i) / 17,
            ),
          );
        const contour = new THREE.LineSegments(
          segments.length
            ? new THREE.BufferGeometry().setAttribute(
                'position',
                new THREE.Float32BufferAttribute(segments, 3),
              )
            : new THREE.EdgesGeometry(geometry),
          new THREE.LineBasicMaterial({
            color: o.color,
            transparent: true,
            opacity: o.opacity,
            clippingPlanes: [plane],
          }),
        );
        contour.userData.objectIndex = project.objects.findIndex((v) => v.id === o.id);
        contour.name = o.name;
        group.add(contour);
        tagRange(createdAt, o);
        geometry.dispose();
        return;
      }
      const material = new THREE.MeshStandardMaterial({
        color: o.color,
        roughness: 0.47,
        metalness: 0.08,
        side: THREE.DoubleSide,
        transparent: o.opacity < 1 || style === 'transparent',
        opacity: o.opacity * (style === 'transparent' ? 0.4 : 1),
        wireframe: style === 'wire',
        clippingPlanes: [plane],
      });
      const mesh =
        style === 'points'
          ? new THREE.Points(
              geometry,
              new THREE.PointsMaterial({
                color: o.color,
                size: 0.045,
                transparent: true,
                opacity: o.opacity,
                clippingPlanes: [plane],
              }),
            )
          : new THREE.Mesh(geometry, material);
      if (style === 'points') material.dispose();
      mesh.name = o.name;
      mesh.userData.objectIndex = project.objects.findIndex((v) => v.id === o.id);
      mesh.userData.expression = o.expression;
      group.add(mesh);
      if (style === 'grid' || style === 'combined') {
        const wire = new THREE.WireframeGeometry(geometry);
        group.add(
          new THREE.LineSegments(
            wire,
            new THREE.LineBasicMaterial({
              color: o.color,
              transparent: true,
              opacity: style === 'grid' ? 0.5 : 0.12,
              clippingPlanes: [plane],
            }),
          ),
        );
      }
      if (section !== null) {
        const segments = sliceTriangles(
          geometry.attributes.position.array,
          geometry.index?.array,
          sectionNormal,
          section,
        );
        if (segments.length)
          group.add(
            new THREE.LineSegments(
              new THREE.BufferGeometry().setAttribute(
                'position',
                new THREE.Float32BufferAttribute(segments, 3),
              ),
              new THREE.LineBasicMaterial({ color: '#fff3b6', linewidth: 2 }),
            ),
          );
      }
      tagRange(createdAt, o);
    };
    for (const data of meshes) {
      const o = project.objects.find((o) => o.id === data.id);
      if (!o || !o.visible) continue;
      if (data.error) errors[o.id] = data.error;
      if (data.positions.length)
        attach(
          new THREE.BufferGeometry().setAttribute(
            'position',
            new THREE.Float32BufferAttribute(data.positions, 3),
          ),
          o,
        );
      const createdAt = group.children.length;
      for (const points of data.lines || [])
        if (points.length >= 6)
          group.add(
            new THREE.Line(
              new THREE.BufferGeometry().setAttribute(
                'position',
                new THREE.Float32BufferAttribute(points, 3),
              ),
              new THREE.LineBasicMaterial({
                color: o.color,
                transparent: true,
                opacity: o.opacity,
                clippingPlanes: [plane],
              }),
            ),
          );
      if (data.points?.length)
        group.add(
          new THREE.Points(
            new THREE.BufferGeometry().setAttribute(
              'position',
              new THREE.Float32BufferAttribute(data.points, 3),
            ),
            new THREE.PointsMaterial({ color: o.color, size: 0.1, clippingPlanes: [plane] }),
          ),
        );
      tagRange(createdAt, o);
    }
    for (const o of project.objects.filter((o) => o.visible && !o.spatial)) {
      const createdAt = group.children.length;
      const text = normalize(o.expression),
        match = text.match(/^(sphere|ellipsoid|cube|box|pyramid|cylinder|cone|torus)\((.*)\)$/);
      try {
        if (match) {
          const args = splitTop(match[2]).map((p) => safeCompile(p).value(scope));
          if (args.some((n) => !Number.isFinite(n) || n <= 0 || n > 100))
            throw new Error('Размеры должны быть от 0 до 100');
          let g: THREE.BufferGeometry;
          switch (match[1]) {
            case 'sphere':
              g = new THREE.SphereGeometry(args[0] || 2, 48, 32);
              break;
            case 'ellipsoid':
              g = new THREE.SphereGeometry(1, 48, 32);
              g.scale(args[0] || 3, args[1] || 2, args[2] || 4);
              break;
            case 'pyramid':
              g = new THREE.ConeGeometry(args[0] || 2, args[1] || 4, 4);
              g.rotateY(Math.PI / 4);
              g.rotateX(Math.PI / 2);
              break;
            case 'cube':
              g = new THREE.BoxGeometry(args[0] || 3, args[0] || 3, args[0] || 3);
              break;
            case 'box':
              g = new THREE.BoxGeometry(args[0] || 3, args[1] || 2, args[2] || 4);
              break;
            case 'torus':
              g = new THREE.TorusGeometry(args[0] || 2, args[1] || 0.6, 32, 80);
              break;
            case 'cylinder':
              g = new THREE.CylinderGeometry(args[0] || 1, args[0] || 1, args[1] || 4, 48);
              g.rotateX(Math.PI / 2);
              break;
            default:
              g = new THREE.ConeGeometry(args[0] || 2, args[1] || 4, 48);
              g.rotateX(Math.PI / 2);
          }
          attach(g, o);
        } else if (describe(text).kind === 'point') {
          const p = describe(text).parts.map((s) => safeCompile(s).value(scope));
          const g = new THREE.SphereGeometry(0.09, 16, 12);
          g.translate(p[0], p[1], p[2] || 0);
          attach(g, o);
        } else if (
          /^vector\(/.test(text) &&
          splitTop(text.slice(7, -1)).some((p) => splitTop(p.replace(/^\(|\)$/g, '')).length === 3)
        ) {
          const ps = splitTop(text.slice(7, -1)).map((s) =>
            splitTop(s.replace(/^\(|\)$/g, '')).map((n) => safeCompile(n).value(scope)),
          );
          if (ps.length !== 2 || ps.some((p) => p.length !== 3))
            throw new Error('vector((x1,y1,z1),(x2,y2,z2))');
          const a = new THREE.Vector3(...(ps[0] as [number, number, number])),
            b = new THREE.Vector3(...(ps[1] as [number, number, number]));
          group.add(
            new THREE.ArrowHelper(
              b.clone().sub(a).normalize(),
              a,
              b.distanceTo(a),
              o.color,
              0.3,
              0.16,
            ),
          );
        }
      } catch (e) {
        errors[o.id] = e instanceof Error ? e.message : 'Ошибка геометрии';
      }
      tagRange(createdAt, o);
    }
    r.grid.visible = project.settings.grid;
    r.axes.visible = project.settings.labels;
    r.renderer.setPixelRatio(Math.min(devicePixelRatio, resolvedQuality === 'low' ? 1 : 2));
    group.children.forEach((child) => {
      if (child.userData.objectIndex === undefined) child.userData.objectIndex = 0;
    });
    sceneMotion.current.reconcile(
      group,
      previous,
      project.objects,
      project.settings.motion,
      project.settings.animations && !reduced,
      errors,
    );
    if (!project.settings.animations) sceneMotion.current.finish(group);
    onErrors(errors);
    if (
      !notifiedReady.current &&
      (meshes.length || group.children.length || !project.objects.length)
    ) {
      notifiedReady.current = true;
      onReady?.();
    }
  }, [
    meshes,
    project.settings.animations,
    reduced,
    project.settings.motion,
    project.objects,
    primitiveScopeKey,
    style,
    section,
    JSON.stringify(sectionNormal),
    project.settings.grid,
    project.settings.labels,
    resolvedQuality,
  ]);
  return (
    <div className="plot-host" ref={host}>
      {error && <div className="canvas-error">{error}</div>}
      {project.settings.animations && !reduced && (
        <div className="motion-caption">
          Визуальные переходы 3D · промежуточная геометрия приблизительна
          <button onClick={() => setPaused(!paused)}>
            {paused ? 'Продолжить переход 3D' : 'Пауза перехода 3D'}
          </button>
        </div>
      )}
      {busy && (
        <div className="computing">
          <span className="spinner" />
          Вычисляем геометрию…
          {meshProgress.total > 1 && (
            <span>
              {meshProgress.done}/{meshProgress.total}
            </span>
          )}
          <button
            onClick={() => {
              ++meshRequest.current;
              worker.current?.terminate();
              worker.current = null;
              pendingMesh.current = null;
              computingMesh.current = false;
              if (meshTimer.current) clearTimeout(meshTimer.current);
              if (meshEditTimer.current) clearTimeout(meshEditTimer.current);
              setBusy(false);
              setError('Расчёт отменён. Последняя корректная геометрия сохранена.');
            }}
          >
            Отменить
          </button>
        </div>
      )}
      <div className="nav-cube" aria-label="Навигационный куб">
        <button onClick={() => apiRef.current?.view('top')}>Z</button>
        <button onClick={() => apiRef.current?.view('front')}>Y</button>
        <button onClick={() => apiRef.current?.view('side')}>X</button>
        <button className="cube-iso" onClick={() => apiRef.current?.view('iso')}>
          XYZ
        </button>
      </div>
      <div className="coordinates">
        XYZ · Z вверх
        <span />
        Область −5…5
      </div>
    </div>
  );
}
