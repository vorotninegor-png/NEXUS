import type { MathObject, Parameter, Project } from '../types';
import { isSpatial } from '../math/universal';
export function migrateUnified(project: Project): Project {
  if (project.version === 2) return { ...project, scenes: undefined, sceneParameters: undefined };
  const objects: MathObject[] = project.objects.map((o) => ({
      ...o,
      dimension: o.dimension ?? (isSpatial(o.expression) ? '3d' : '2d'),
    })),
    parameters: Parameter[] = project.parameters.map((p) => ({ ...p })),
    ids = new Set(objects.map((o) => o.id));
  for (const mode of ['2d', '3d'] as const) {
    if (mode === project.mode) continue;
    const rename = new Map<string, string>();
    for (const parameter of project.sceneParameters?.[mode] || []) {
      const old = parameters.find((p) => p.name === parameter.name);
      if (old && JSON.stringify(old) !== JSON.stringify(parameter)) {
        let name = `${parameter.name}_${mode}`;
        while (parameters.some((p) => p.name === name)) name += '_copy';
        rename.set(parameter.name, name);
        parameters.push({ ...parameter, name });
      } else if (!old) parameters.push({ ...parameter });
    }
    for (const object of project.scenes?.[mode] || []) {
      if (ids.has(object.id)) continue;
      let expression = object.expression;
      rename.forEach((name, old) => {
        expression = expression.replace(new RegExp(`\\b${old}\\b`, 'g'), name);
      });
      objects.push({
        ...object,
        expression,
        dimension: object.dimension ?? (isSpatial(expression) ? '3d' : '2d'),
      });
      ids.add(object.id);
    }
  }
  return {
    ...project,
    version: 2,
    objects,
    parameters,
    scenes: undefined,
    sceneParameters: undefined,
    workspace: project.workspace ?? 'graph',
  };
}
