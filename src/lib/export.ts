import type { Project } from '../types';
import { explicit } from '../math/engine';
import { prepareEnvironment } from '../math/environment';
import { toTex } from '../components/MathText';
export function download(content: BlobPart, name: string, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
export function exportJSON(project: Project) {
  download(JSON.stringify(project, null, 2), `${project.name}.nexus.json`);
}
export function exportCSV(project: Project) {
  const scope = Object.fromEntries(project.parameters.map((p) => [p.name, p.value]));
  const env = prepareEnvironment(project.objects, scope);
  const functions = project.objects.flatMap((o) => {
    try {
      return [{ o, fn: explicit(o.expression, scope, project.settings.radians, env) }];
    } catch {
      return [];
    }
  });
  if (!functions.length) throw new Error('Для CSV добавьте явную функцию y=f(x)');
  const escape = (s: string) => '"' + s.replace(/"/g, '""') + '"';
  const lines = [['x', ...functions.map((f) => escape(f.o.expression))].join(',')];
  for (let i = 0; i <= 400; i++) {
    const x = -10 + i * 0.05;
    lines.push(
      [
        x.toFixed(4),
        ...functions.map((f) => {
          const y = f.fn(x);
          return Number.isFinite(y) ? y.toPrecision(10) : '';
        }),
      ].join(','),
    );
  }
  download('\ufeff' + lines.join('\r\n'), `${project.name}.csv`, 'text/csv;charset=utf-8');
}
export function exportLatex(project: Project) {
  download(
    project.objects.map((o) => `% ${o.name}\n\\[ ${toTex(o.expression)} \\]`).join('\n\n'),
    `${project.name}.tex`,
    'text/plain',
  );
}
export async function exportPNG(
  svg: string,
  name: string,
  scale: number,
  transparent: boolean,
  theme: string,
) {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = reject;
      image.src = url;
    });
    const c = document.createElement('canvas');
    c.width = image.width * scale;
    c.height = image.height * scale;
    const ctx = c.getContext('2d')!;
    if (!transparent) {
      ctx.fillStyle = theme === 'dark' ? '#131418' : '#fbfbfe';
      ctx.fillRect(0, 0, c.width, c.height);
    }
    ctx.drawImage(image, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r));
    if (!blob) throw new Error('Не удалось создать PNG');
    download(blob, `${name}.png`, 'image/png');
  } finally {
    URL.revokeObjectURL(url);
  }
}
export async function shareProject(project: Project) {
  const encoded = btoa(unescape(encodeURIComponent(JSON.stringify(project))));
  if (encoded.length > 18000)
    throw new Error('Проект слишком большой для ссылки. Экспортируйте JSON.');
  const url = `${location.origin}${location.pathname}#project=${encoded}`;
  await navigator.clipboard.writeText(url);
  return url;
}
