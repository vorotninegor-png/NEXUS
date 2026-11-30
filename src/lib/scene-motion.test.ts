import { it, expect, vi, afterEach } from 'vitest';
import * as THREE from 'three';
import { SceneMotion } from './scene-motion';
import { DEFAULT_MOTION } from '../math/motion';
const object = {
  id: 'surface',
  name: 'Поверхность',
  expression: 'z=x+y',
  color: '#ab8bfa',
  opacity: 1,
  width: 2,
  visible: true,
};
function mesh(z: number, count = 3) {
  const p = Array.from({ length: count }, (_, i) => [i, 0, z]).flat(),
    m = new THREE.Mesh(
      new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3)),
      new THREE.MeshBasicMaterial(),
    );
  m.userData.objectId = 'surface';
  return m;
}
afterEach(() => vi.unstubAllGlobals());
it('reuses compatible GPU buffers and morphs to the actual target geometry', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  const m = new SceneMotion(),
    group = new THREE.Group(),
    a = mesh(0);
  group.add(a);
  m.reconcile(group, [], [object], DEFAULT_MOTION, true, {});
  m.update(group, performance.now() + 3000);
  const geometry = a.geometry;
  group.remove(a);
  group.add(mesh(4));
  m.reconcile(group, [a], [object], DEFAULT_MOTION, true, {});
  expect(group.children[0]).toBe(a);
  expect(a.geometry).toBe(geometry);
  m.update(group, performance.now() + 3000);
  expect(a.geometry.attributes.position.getZ(1)).toBe(4);
});
it('crossfades incompatible topology and releases the obsolete geometry', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  const m = new SceneMotion(),
    group = new THREE.Group(),
    a = mesh(0);
  group.add(a);
  m.reconcile(group, [], [object], DEFAULT_MOTION, false, {});
  const disposed = vi.spyOn(a.geometry, 'dispose');
  group.remove(a);
  group.add(mesh(2, 6));
  m.reconcile(group, [a], [object], DEFAULT_MOTION, true, {});
  expect(group.children).toHaveLength(2);
  m.update(group, performance.now() + 3000);
  expect(group.children).toHaveLength(1);
  expect(disposed).toHaveBeenCalledOnce();
});
