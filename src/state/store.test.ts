import { beforeEach, it, expect } from 'vitest';
import { useStore, validateProject } from './store';
const original = structuredClone(useStore.getState().project);
beforeEach(() =>
  useStore.setState({
    project: structuredClone(original),
    past: [],
    future: [],
    selected: original.objects[0].id,
  }),
);
it('restores real history on undo and redo', () => {
  const s = useStore.getState(),
    count = s.project.objects.length;
  s.add('y=x^3');
  expect(useStore.getState().project.objects).toHaveLength(count + 1);
  s.undo();
  expect(useStore.getState().project.objects).toHaveLength(count);
  s.redo();
  expect(useStore.getState().project.objects.at(-1)?.expression).toBe('y=x^3');
});
it('roundtrips project JSON and rejects untrusted malformed data', () => {
  expect(validateProject(JSON.parse(JSON.stringify(original))).objects).toEqual(original.objects);
  expect(() =>
    validateProject({
      ...original,
      objects: [{ ...original.objects[0], color: 'url(javascript:1)' }],
    }),
  ).toThrow();
  expect(() =>
    validateProject({ ...original, viewport: { ...original.viewport, scale: 0 } }),
  ).toThrow();
  expect(() =>
    validateProject({
      ...original,
      objects: [{ ...original.objects[0], kind: 'ink', strokes: [[[Infinity, 0]]] }],
    }),
  ).toThrow();
});
it('preserves one shared object collection when switching dimensions', () => {
  const state = useStore.getState();
  state.updateObject(original.objects[0].id, { expression: 'y=x^3' });
  state.mode('3d');
  state.add('sphere(2)');
  state.mode('2d');
  expect(useStore.getState().project.objects[0].expression).toBe('y=x^3');
  state.mode('3d');
  expect(useStore.getState().project.objects.at(-1)?.expression).toBe('sphere(2)');
  expect(
    validateProject(JSON.parse(JSON.stringify(useStore.getState().project))).objects[0].expression,
  ).toBe('y=x^3');
  expect(useStore.getState().project.scenes).toBeUndefined();
});
it('migrates both legacy scenes and conflicting coefficients without losing IDs', () => {
  const base = {
    ...structuredClone(original),
    version: 1 as const,
    objects: [{ ...original.objects[0], expression: 'y=a*x' }],
    parameters: [{ name: 'a', value: 2, min: 0, max: 5, step: 0.1, animate: false }],
    scenes: { '3d': [{ ...original.objects[1], expression: 'z=a*x*y' }] },
    sceneParameters: { '3d': [{ name: 'a', value: 3, min: 0, max: 5, step: 0.1, animate: false }] },
  };
  const migrated = validateProject(base);
  expect(migrated.version).toBe(2);
  expect(migrated.objects.map((o) => o.id)).toEqual([
    original.objects[0].id,
    original.objects[1].id,
  ]);
  expect(migrated.objects[1].expression).toBe('z=a_3d*x*y');
  expect(migrated.parameters.map((p) => p.value)).toEqual([2, 3]);
  expect(validateProject(migrated)).toEqual(migrated);
});
it('rejects malformed motion, camera and imported geometry options', () => {
  for (const patch of [
    { animation: { appearanceSpeed: 0 } },
    { transform: { x: NaN, y: 0, scaleX: 1, scaleY: 1, rotation: 0 } },
    { gradient: 'url(javascript:0)' },
    { spatial: { operation: 'revolve', normal: [0, 0, 0] } },
  ])
    expect(() =>
      validateProject({ ...original, objects: [{ ...original.objects[0], ...patch }] }),
    ).toThrow();
  expect(() =>
    validateProject({
      ...original,
      camera: { position: [0, 0, Infinity], target: [0, 0, 0], zoom: 1, projection: 'perspective' },
    }),
  ).toThrow();
});
