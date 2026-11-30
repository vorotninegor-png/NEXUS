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
it('preserves both scenes when switching dimensions', () => {
  const state = useStore.getState();
  state.updateObject(original.objects[0].id, { expression: 'y=x^3' });
  state.mode('3d');
  state.add('sphere(2)');
  state.mode('2d');
  expect(useStore.getState().project.objects[0].expression).toBe('y=x^3');
  state.mode('3d');
  expect(useStore.getState().project.objects.at(-1)?.expression).toBe('sphere(2)');
  expect(
    validateProject(JSON.parse(JSON.stringify(useStore.getState().project))).scenes?.['2d']?.[0]
      .expression,
  ).toBe('y=x^3');
});
