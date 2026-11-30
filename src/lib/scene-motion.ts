import * as THREE from 'three';
import { MotionVector, DEFAULT_MOTION, easing, motionSettings } from '../math/motion';
import type { MathObject, MotionSettings } from '../types';
type Renderable = THREE.Mesh | THREE.Line | THREE.Points;
const renderable = (o: THREE.Object3D): o is Renderable =>
  o instanceof THREE.Mesh || o instanceof THREE.Line || o instanceof THREE.Points;
function dispose(root: THREE.Object3D, material = true) {
  root.traverse((c) => {
    if (renderable(c)) {
      c.geometry.dispose();
      if (material)
        (Array.isArray(c.material) ? c.material : [c.material]).forEach((m) => m.dispose());
    }
  });
}
function opacity(root: THREE.Object3D, factor: number) {
  root.traverse((c) => {
    if (renderable(c)) {
      const list = Array.isArray(c.material) ? c.material : [c.material];
      for (const m of list) {
        m.userData.baseOpacity ??= m.opacity;
        m.opacity = m.userData.baseOpacity * factor;
        m.transparent = true;
        m.depthWrite = m.opacity > 0.97;
      }
    }
  });
}
function equal(a: ArrayLike<number>, b: ArrayLike<number>) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}
export class SceneMotion {
  pausedAt: number | null = null;
  pause(group: THREE.Group, paused: boolean) {
    const now = performance.now();
    if (paused && this.pausedAt === null) {
      this.update(group, now);
      this.pausedAt = now;
    } else if (!paused && this.pausedAt !== null) {
      const delta = now - this.pausedAt;
      for (const root of group.children) {
        (root.userData.fade as MotionVector | undefined)?.shiftTime(delta);
        (root.userData.geometryMotion as MotionVector | undefined)?.shiftTime(delta);
        if (root.userData.started) root.userData.started += delta;
      }
      this.pausedAt = null;
    }
  }
  reconcile(
    group: THREE.Group,
    previous: THREE.Object3D[],
    objects: MathObject[],
    settings: MotionSettings | undefined,
    enabled: boolean,
    errors: Record<string, string>,
  ) {
    const now = this.pausedAt ?? performance.now(),
      reduced = !enabled || matchMedia('(prefers-reduced-motion: reduce)').matches,
      old = new Map<string, THREE.Object3D>(),
      counts = new Map<string, number>();
    for (const root of previous) {
      if (root.userData.ghost) {
        group.add(root);
        continue;
      }
      old.set(root.userData.motionKey, root);
    }
    for (const root of [...group.children]) {
      if (root.userData.ghost) continue;
      const id = root.userData.objectId as string,
        index = counts.get(id) || 0;
      counts.set(id, index + 1);
      const key = `${id}:${index}`;
      root.userData.motionKey = key;
      const before = old.get(key),
        o = objects.find((o) => o.id === id),
        s = motionSettings({ ...DEFAULT_MOTION, ...settings }, o);
      root.userData.duration = 950 / s.appearanceSpeed;
      root.userData.started = now;
      if (!before) {
        if (!reduced && s.enabled) {
          root.userData.fade = new MotionVector([0], now);
          root.userData.fade.retarget([1], now, root.userData.duration);
          root.userData.appearing = true;
        }
        continue;
      }
      old.delete(key);
      if (
        renderable(root) &&
        renderable(before) &&
        root.type === before.type &&
        root.geometry.attributes.position.count === before.geometry.attributes.position.count &&
        equal(root.geometry.index?.array || [], before.geometry.index?.array || [])
      ) {
        const target = root.geometry.attributes.position.array,
          current = before.geometry.attributes.position.array;
        const safeTopology =
          !/\bz\b.*=|^x\^2.*z\^2/.test(o?.expression || '') ||
          /^\s*z\s*=/.test(o?.expression || '') ||
          o?.spatial ||
          root instanceof THREE.Line;
        if (
          equal(target, current) ||
          (!reduced &&
            s.enabled &&
            safeTopology &&
            s.transition !== 'crossfade' &&
            s.transition !== 'trace' &&
            s.transition !== 'collapse' &&
            s.transition !== 'split')
        ) {
          (Array.isArray(before.material) ? before.material : [before.material]).forEach((m) =>
            m.dispose(),
          );
          before.material = root.material;
          before.name = root.name;
          const data = before.userData;
          before.userData = { ...root.userData, fade: data.fade };
          if (!equal(target, current)) {
            const motion = data.geometryMotion as MotionVector | undefined;
            before.userData.geometryMotion = motion || new MotionVector(Array.from(current), now);
            before.userData.geometryMotion.retarget(
              Array.from(target),
              now,
              650 / s.transformSpeed,
            );
          } else before.userData.geometryMotion = data.geometryMotion;
          group.remove(root);
          root.geometry.dispose();
          group.add(before);
          continue;
        }
      }
      if (!reduced && s.enabled) {
        before.userData.ghost = true;
        before.userData.fade ||= new MotionVector([1], now);
        before.userData.fade.retarget([0], now, 650 / s.transformSpeed);
        group.add(before);
        root.userData.fade = new MotionVector([0], now);
        root.userData.fade.retarget([1], now, 650 / s.transformSpeed);
      } else dispose(before);
    }
    for (const root of old.values()) {
      if (errors[root.userData.objectId]) {
        group.add(root);
        continue;
      }
      if (reduced) {
        dispose(root);
        continue;
      }
      root.userData.ghost = true;
      root.userData.fade ||= new MotionVector([1], now);
      root.userData.fade.retarget([0], now, 650 / (settings?.transformSpeed || 1));
      group.add(root);
    }
  }
  update(group: THREE.Group, now: number) {
    if (this.pausedAt !== null) return false;
    let active = false;
    for (const root of [...group.children]) {
      const fade = root.userData.fade as MotionVector | undefined;
      if (fade) {
        const sample = fade.sample(now);
        opacity(root, sample.value[0]);
        active ||= sample.active;
        if (root.userData.ghost && !sample.active) {
          group.remove(root);
          dispose(root);
          continue;
        }
        if (root.userData.appearing) {
          root.userData.reveal = easing(
            Math.min(1, (now - root.userData.started) / root.userData.duration),
          );
          if (root.userData.reveal >= 1) root.userData.appearing = false;
        }
      }
      const motion = root.userData.geometryMotion as MotionVector | undefined;
      if (motion && renderable(root)) {
        const sample = motion.sample(now),
          attribute = root.geometry.attributes.position;
        attribute.array.set(sample.value);
        attribute.needsUpdate = true;
        active ||= sample.active;
        if (!sample.active) {
          root.userData.geometryMotion = undefined;
          if (root instanceof THREE.Mesh) root.geometry.computeVertexNormals();
          root.geometry.computeBoundingSphere();
        }
      }
    }
    return active;
  }
  finish(group: THREE.Group) {
    const now = performance.now();
    for (const root of group.children) {
      const fade = root.userData.fade as MotionVector | undefined;
      if (fade) fade.retarget([root.userData.ghost ? 0 : 1], now, 100);
      root.userData.appearing = false;
      root.userData.reveal = 1;
      const motion = root.userData.geometryMotion as MotionVector | undefined;
      if (motion) motion.retarget(motion.target, now, 100);
    }
  }
}
