import { it, expect, vi, afterEach } from 'vitest';
afterEach(() => vi.unstubAllGlobals());
it('mesh worker accepts cancellation before reading job data and prioritizes the latest request', async () => {
  const messages: { request: number; phase: string }[] = [],
    worker: {
      postMessage: (message: { request: number; phase: string }) => void;
      onmessage?: (event: unknown) => Promise<void>;
    } = { postMessage: (m) => messages.push(m) };
  vi.stubGlobal('self', worker);
  await import('./mesh.worker');
  await worker.onmessage!({ data: { type: 'cancel' } });
  const object = {
      id: 'surface',
      name: 'Поверхность',
      expression: 'z=x+y',
      visible: true,
      color: '#ab8bfa',
      width: 2,
      opacity: 1,
    },
    job = { objects: [object, { ...object, id: 'second' }], scope: {}, quality: 'low', request: 1 };
  const first = worker.onmessage!({ data: job });
  await worker.onmessage!({ data: { type: 'cancel' } });
  const last = worker.onmessage!({ data: { ...job, objects: [object], request: 3 } });
  await Promise.all([first, last]);
  expect(messages.filter((m) => m.phase === 'complete').map((m) => m.request)).toEqual([3]);
});
