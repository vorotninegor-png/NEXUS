import { buildMesh } from './mesh';
import type { MathObject } from '../types';
self.onmessage = (
  e: MessageEvent<{ objects: MathObject[]; scope: Record<string, number>; quality: string }>,
) =>
  self.postMessage(
    e.data.objects.filter((o) => o.visible).map((o) => buildMesh(o, e.data.scope, e.data.quality)),
  );
