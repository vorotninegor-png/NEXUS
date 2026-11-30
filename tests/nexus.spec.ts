import { test, expect } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
async function readStream(stream: NodeJS.ReadableStream) {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks);
}
test.beforeEach(async ({ page }) => {
  await page.goto('./');
  await expect(page.getByTestId('plot-2d')).toBeVisible();
  await page.waitForFunction(() =>
    document.querySelector('.save-status')?.textContent?.includes('Сохранено'),
  );
  await expect(page.getByTestId('plot-2d')).toHaveAttribute('data-ready', 'true');
});
test('desktop: real graph, editing, sliders, visibility, history and persistence', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await expect(page.getByRole('heading', { name: 'Выражения' })).toBeVisible();
  const formula = page.getByRole('textbox', { name: 'Формула 1' });
  await formula.fill('y = a*x^2');
  await expect(formula).toHaveValue('y = a*x^2');
  await page.getByRole('slider', { name: 'Параметр a', exact: true }).fill('2.5');
  await expect(page.locator('.parameter-value')).toHaveText('2.5');
  await page.getByRole('button', { name: 'Скрыть Синусоида', exact: true }).click();
  await expect(page.locator('.expression-card').first()).toHaveClass(/muted-object/);
  await page.getByRole('button', { name: 'Показать Синусоида', exact: true }).click();
  await page.getByRole('button', { name: 'Выражение', exact: true }).click();
  await expect(page.locator('.expression-card')).toHaveCount(4);
  await page.getByRole('button', { name: 'Отменить · Ctrl Z', exact: true }).click();
  await expect(page.locator('.expression-card')).toHaveCount(3);
  await page.getByRole('button', { name: 'Повторить · Ctrl Shift Z', exact: true }).click();
  await expect(page.locator('.expression-card')).toHaveCount(4);
  await page.getByRole('button', { name: 'Сохранить · Ctrl S', exact: true }).click();
  await page.reload();
  await expect(page.locator('.expression-card')).toHaveCount(4);
  await mkdir('screenshots', { recursive: true });
  await page.screenshot({ path: 'screenshots/desktop-2d.png', fullPage: true });
  expect(errors).toEqual([]);
});
test('analysis, matrix algebra, export and import run real algorithms', async ({ page }) => {
  await page.getByRole('textbox', { name: 'Формула 1' }).fill('y = x^2');
  await page.getByRole('button', { name: 'Математический анализ', exact: true }).click();
  await page.getByRole('button', { name: 'Вычислить', exact: true }).click();
  await expect(page.locator('.calculation-result')).toContainText('Точный результат');
  await expect(page.locator('.result-math')).toContainText('2');
  await page.getByRole('button', { name: 'Линейная алгебра', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Вычислить', exact: true }).click();
  await expect(page.locator('.matrix-result')).toHaveText('5');
  await page.getByRole('button', { name: 'Закрыть', exact: true }).click();
  await page.getByRole('button', { name: 'Экспорт', exact: true }).click();
  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'JSON Полный проект NEXUS' }).click();
  const download = await dl;
  expect(download.suggestedFilename()).toMatch(/nexus.json$/);
  await page.getByRole('button', { name: 'Закрыть', exact: true }).click();
});
test('3D surface, camera, animation and sections', async ({ page }) => {
  await page.getByRole('button', { name: '3D', exact: true }).click();
  await expect(page.getByTestId('plot-3d')).toBeVisible();
  await expect(page.locator('.computing:visible')).toHaveCount(0);
  await page.getByRole('slider', { name: 'Временная шкала', exact: true }).fill('1');
  await page.locator('.nav-cube').getByRole('button', { name: 'Z', exact: true }).click();
  await page.locator('.nav-cube').getByRole('button', { name: 'XYZ', exact: true }).click();
  await page.getByRole('button', { name: 'Секущая плоскость', exact: true }).click();
  await page.getByRole('slider', { name: 'Высота сечения', exact: true }).fill('1.2');
  await mkdir('screenshots', { recursive: true });
  await page.screenshot({ path: 'screenshots/desktop-3d.png', fullPage: true });
  await page.getByRole('button', { name: 'Запустить анимацию', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Пауза', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Пауза', exact: true }).click();
});
test('math editor, templates and themes', async ({ page }) => {
  await page.getByRole('button', { name: 'Клавиатура', exact: true }).click();
  await expect(page.locator('math-field')).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Применить выражение' }).click();
  await page.getByRole('button', { name: 'Библиотека примеров · Ctrl K', exact: true }).click();
  await page.getByRole('button', { name: /Полярный цветок/ }).click();
  await expect(page.locator('.expression-card')).toHaveCount(1);
  await expect(page.locator('.expression-error')).toHaveCount(0);
  await page.getByRole('button', { name: 'Сменить тему', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.getByRole('slider', { name: 'Временная шкала', exact: true }).fill('1');
  await page.screenshot({ path: 'screenshots/desktop-light.png', fullPage: true });
});
test('mobile drawers, gestures, handwriting canvas and layout', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('.mobile-dock')).toBeVisible();
  await page
    .locator('.mobile-dock')
    .getByRole('button', { name: 'Пространство', exact: true })
    .click();
  await expect(page.locator('.left-panel')).not.toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await mkdir('screenshots', { recursive: true });
  await page.screenshot({ path: 'screenshots/mobile-2d.png', fullPage: true });
  await page
    .locator('.mobile-dock')
    .getByRole('button', { name: 'Выражения', exact: true })
    .click();
  await expect(page.getByRole('textbox', { name: 'Формула 1' })).toBeVisible();
  await page.screenshot({ path: 'screenshots/mobile-expressions.png', fullPage: true });
  await page.getByRole('button', { name: 'От руки', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('один символ');
  await expect(page.locator('.ink-canvas')).toBeVisible();
  await page.getByRole('button', { name: 'Закрыть', exact: true }).click();
});

test('conics highlight actual geometry, drawing and labels persist', async ({ page }) => {
  await page.getByRole('textbox', { name: 'Формула 1' }).fill('x^2/9+y^2/4=1');
  await page.getByRole('button', { name: /^Фокусы/ }).click();
  await expect(page.locator('.geometry-feature.active')).toContainText('Фокусы');
  await page.getByRole('button', { name: 'Рисовать поверх графика', exact: true }).click();
  const box = await page.getByTestId('plot-2d').boundingBox();
  await page.mouse.move(box!.x + 200, box!.y + 150);
  await page.mouse.down();
  await page.mouse.move(box!.x + 330, box!.y + 220, { steps: 15 });
  await page.mouse.up();
  await expect(page.locator('.annotation-expression')).toContainText('Рисунок');
  await page.getByRole('button', { name: 'Текстовая подпись', exact: true }).click();
  await page.getByTestId('plot-2d').click({ position: { x: 330, y: 140 } });
  await page.getByRole('textbox', { name: 'Текст подписи', exact: true }).fill('Фокус эллипса');
  await page.getByRole('textbox', { name: 'Текст подписи', exact: true }).press('Enter');
  await expect(page.locator('.annotation-expression').last()).toContainText('Фокус эллипса');
  await page.waitForTimeout(800);
  await page.reload();
  await expect(page.locator('.annotation-expression').last()).toContainText('Фокус эллипса');
});
test('linear transformation, Cramer and complex arithmetic', async ({ page }) => {
  await page.getByRole('button', { name: 'Линейная алгебра', exact: true }).click();
  await page.getByRole('button', { name: 'Визуализировать A', exact: true }).click();
  await expect(page.getByRole('slider', { name: 'Преобразование матрицы' })).toBeVisible();
  await page.getByRole('slider', { name: 'Преобразование матрицы' }).fill('1');
  await page.screenshot({ path: 'screenshots/matrix-transformation.png' });
  await page.getByRole('button', { name: 'Закрыть', exact: true }).click();
  await page.getByRole('button', { name: 'Численный калькулятор', exact: true }).click();
  await page.getByRole('button', { name: 'Вычислить', exact: true }).click();
  await expect(page.locator('.scalar-result')).toHaveText('5 + i');
  await page.getByRole('button', { name: 'Закрыть', exact: true }).click();
});
test('real pointer pinch, pan, cursor zoom and construction scrub', async ({ page }) => {
  const c = page.getByTestId('plot-2d'),
    initial = Number(await c.getAttribute('data-scale'));
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [
      { x: 650, y: 350 },
      { x: 750, y: 350 },
    ],
  });
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [
      { x: 620, y: 350 },
      { x: 850, y: 350 },
    ],
  });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  expect(Number(await c.getAttribute('data-scale'))).toBeGreaterThan(initial);
  const oldScale = Number(await c.getAttribute('data-scale'));
  await c.hover();
  await page.mouse.wheel(0, -300);
  await expect
    .poll(async () => Number(await c.getAttribute('data-scale')))
    .toBeGreaterThan(oldScale);
  const track = page.getByRole('slider', { name: 'Временная шкала', exact: true });
  await track.fill('0');
  const before = await c.evaluate((el: HTMLCanvasElement) => el.toDataURL());
  await track.fill('1');
  await expect.poll(() => c.evaluate((el: HTMLCanvasElement) => el.toDataURL())).not.toBe(before);
});
test('PNG/SVG/GLB files contain actual scene data and projects import', async ({ page }) => {
  await page.getByRole('button', { name: 'Экспорт', exact: true }).click();
  let pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'SVG Векторные 2D-графики' }).click();
  let file = await pending;
  let stream = await file.createReadStream(),
    data = await readStream(stream!);
  expect(data.toString()).toContain('<path');
  pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'PNG Изображение графиков' }).click();
  file = await pending;
  stream = await file.createReadStream();
  data = await readStream(stream!);
  expect(data.subarray(1, 4).toString()).toBe('PNG');
  pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'JSON Полный проект NEXUS' }).click();
  file = await pending;
  stream = await file.createReadStream();
  data = await readStream(stream!);
  const project = JSON.parse(data.toString());
  project.name = 'Импортированный проект';
  await page.locator('input[type=file]').setInputFiles({
    name: 'test.nexus.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(project)),
  });
  await expect(page.getByRole('textbox', { name: 'Название проекта' })).toHaveValue(
    'Импортированный проект',
  );
  await page.getByRole('button', { name: '3D', exact: true }).click();
  await expect(page.locator('.computing:visible')).toHaveCount(0);
  await page.getByRole('slider', { name: 'Временная шкала', exact: true }).fill('1');
  await page.getByRole('button', { name: 'Экспорт', exact: true }).click();
  pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'GLB Трёхмерная геометрия' }).click();
  file = await pending;
  stream = await file.createReadStream();
  data = await readStream(stream!);
  expect(data.subarray(0, 4).toString()).toBe('glTF');
});
test('PWA reloads offline after all local resources are cached', async ({ page, context }) => {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByTestId('plot-2d')).toBeVisible();
  await page.getByRole('button', { name: 'Клавиатура', exact: true }).click();
  await expect(page.locator('math-field')).toBeVisible();
  await context.setOffline(false);
});
test('WebM animation export contains a real video stream', async ({ page }) => {
  await page.getByRole('combobox', { name: 'Скорость анимации' }).selectOption('5');
  await page.getByRole('button', { name: 'Экспорт', exact: true }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'WebM Анимация · до 120 секунд' }).click();
  const file = await pending,
    stream = await file.createReadStream(),
    bytes = await readStream(stream!);
  expect(bytes.subarray(0, 4).toString('hex')).toBe('1a45dfa3');
  expect(bytes.length).toBeGreaterThan(1000);
  const metadata = await page.evaluate(async (encoded) => {
    const blob = new Blob([Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0))], {
        type: 'video/webm',
      }),
      url = URL.createObjectURL(blob),
      video = document.createElement('video');
    try {
      await new Promise<void>((resolve, reject) => {
        video.onloadedmetadata = () => resolve();
        video.onerror = () => reject(new Error('Видео не декодируется'));
        video.src = url;
      });
      return { width: video.videoWidth, height: video.videoHeight, duration: video.duration };
    } finally {
      URL.revokeObjectURL(url);
    }
  }, bytes.toString('base64'));
  expect(metadata.width).toBeGreaterThan(0);
  expect(metadata.height).toBeGreaterThan(0);
  expect(metadata.duration).toBeGreaterThan(1);
});
test('3D coefficients, contour display, rotated section and unified objects remain functional', async ({
  page,
}) => {
  await page.getByRole('textbox', { name: 'Формула 1' }).fill('y=a*x^2');
  await page.getByRole('slider', { name: 'Параметр a', exact: true }).fill('2.2');
  await page.getByRole('button', { name: '3D', exact: true }).click();
  await expect(page.getByTestId('plot-3d')).toBeVisible();
  await page.getByRole('textbox', { name: 'Формула 1' }).fill('z=a*sin(x)*cos(y)');
  await expect(page.getByRole('slider', { name: 'Параметр a', exact: true })).toHaveValue('2.2');
  await expect(page.locator('.computing:visible')).toHaveCount(0);
  await page.getByRole('slider', { name: 'Временная шкала', exact: true }).fill('1');
  const canvas = page.getByTestId('plot-3d'),
    before = await canvas.evaluate((c: HTMLCanvasElement) => c.toDataURL());
  await page.getByRole('slider', { name: 'Параметр a', exact: true }).fill('2');
  await expect
    .poll(() => canvas.evaluate((c: HTMLCanvasElement) => c.toDataURL()))
    .not.toBe(before);
  await page.getByRole('button', { name: 'Анимация a', exact: true }).click();
  const value = await page.locator('.parameter-value').textContent();
  await expect.poll(() => page.locator('.parameter-value').textContent()).not.toBe(value);
  await page.getByRole('button', { name: 'Анимация a', exact: true }).click();
  await page.getByLabel('Представление поверхности').selectOption('contour');
  await page.getByRole('button', { name: 'Секущая плоскость', exact: true }).click();
  await page.getByRole('slider', { name: 'Наклон сечения' }).fill('35');
  await page.getByRole('slider', { name: 'Поворот сечения' }).fill('25');
  await expect(page.locator('.canvas-error,.expression-error')).toHaveCount(0);
  await page.getByRole('button', { name: '2D', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Формула 1' })).toHaveValue('z=a*sin(x)*cos(y)');
  await expect(page.getByRole('slider', { name: 'Параметр a', exact: true })).toBeVisible();
  await page.setViewportSize({ width: 844, height: 390 });
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <= innerWidth &&
        document.documentElement.scrollHeight <= innerHeight,
    ),
  ).toBe(true);
  await page.screenshot({ path: 'screenshots/landscape.png' });
});
