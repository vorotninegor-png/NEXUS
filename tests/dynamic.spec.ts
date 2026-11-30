import { test, expect } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
async function project(page: import('@playwright/test').Page, expression = 'y=x') {
  await page.goto('./');
  await expect(page.getByTestId('plot-2d')).toHaveAttribute('data-ready', 'true');
  const data = {
    version: 2,
    id: 'dynamic-test',
    name: 'Dynamic Mathematics',
    mode: '2d',
    objects: [
      {
        id: 'permanent-curve',
        name: 'График',
        expression,
        color: '#ab8bfa',
        opacity: 1,
        width: 2.5,
        visible: true,
      },
    ],
    parameters: [],
    viewport: { x: 0, y: 0, scale: 66, ratio: 1 },
    settings: {},
    updatedAt: Date.now(),
  };
  await page.locator('input[type=file]').setInputFiles({
    name: 'dynamic.nexus.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(data)),
  });
  await expect(page.getByRole('textbox', { name: 'Формула 1' })).toHaveValue(expression);
  await expect(page.getByTestId('plot-2d')).toHaveAttribute('data-ready', 'true');
  await expect(page.getByTestId('plot-2d')).toHaveAttribute('data-motion', 'false');
}
test('dynamic: last valid geometry, morph, interruption and branch split', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await project(page);
  const c = page.getByTestId('plot-2d'),
    input = page.getByRole('textbox', { name: 'Формула 1' });
  await input.fill('y=x^2');
  await expect(c).toHaveAttribute('data-motion', 'true');
  await input.fill('y=sin(x)');
  await expect(c).toHaveAttribute('data-motion', 'true');
  await expect(c).toHaveAttribute('data-motion', 'false');
  const valid = await c.evaluate((c: HTMLCanvasElement) => c.toDataURL());
  await input.fill('y=sin(');
  await expect(c).toHaveAttribute('data-pending', 'true');
  expect(await c.evaluate((c: HTMLCanvasElement) => c.toDataURL())).toBe(valid);
  await expect(page.locator('.graph-warning')).toBeVisible();
  await input.fill('y=1/x');
  await expect(c).toHaveAttribute('data-motion', 'true');
  await expect(c).toHaveAttribute('data-motion', 'false');
  await mkdir('screenshots/dynamic-2.0', { recursive: true });
  await page.screenshot({ path: 'screenshots/dynamic-2.0/engine-motion.png' });
  expect(errors).toEqual([]);
});
test('dynamic: one expression and ID survive cinematic 2D–3D–2D', async ({ page }) => {
  await project(page, 'y=x^2');
  await page.getByRole('button', { name: '3D', exact: true }).click();
  await expect(page.getByTestId('plot-3d')).toBeVisible();
  await expect
    .poll(async () =>
      Number(await page.locator('.unified-space').getAttribute('data-dimension-blend')),
    )
    .toBeGreaterThan(0.999);
  await expect(page.getByRole('textbox', { name: 'Формула 1' })).toHaveValue('y=x^2');
  await expect(page.locator('.expression-error,.canvas-error')).toHaveCount(0);
  await page.screenshot({ path: 'screenshots/dynamic-2.0/unified-3d.png' });
  await page.getByRole('button', { name: '2D', exact: true }).click();
  await expect
    .poll(async () =>
      Number(await page.locator('.unified-space').getAttribute('data-dimension-blend')),
    )
    .toBeLessThan(0.001);
  await expect(page.getByRole('textbox', { name: 'Формула 1' })).toHaveValue('y=x^2');
  await expect(page.locator('.expression-card')).toHaveCount(1);
});
test('dynamic: explicit spatial operation creates a separate editable object', async ({ page }) => {
  await project(page, 'x^2+y^2=4');
  await page.getByText('Преобразовать в 3D', { exact: true }).click();
  await page
    .getByRole('combobox', { name: 'Способ преобразования 2D в 3D' })
    .selectOption('extrude');
  await page.getByRole('button', { name: 'Создать пространственную копию', exact: true }).click();
  await expect(page.locator('.expression-card')).toHaveCount(2);
  await expect(page.getByTestId('plot-3d')).toBeVisible();
  await expect(page.locator('.computing:visible')).toHaveCount(0);
  await expect(page.locator('.expression-error,.canvas-error')).toHaveCount(0);
});
test('dynamic: appearance, pause, live speed and animation enable toggles work', async ({
  page,
}) => {
  await project(page);
  await page.getByRole('button', { name: 'Настройки', exact: true }).click();
  await page.getByRole('slider', { name: 'Скорость трансформации', exact: true }).fill('0.2');
  await page.getByRole('button', { name: 'Закрыть', exact: true }).click();
  await page.getByRole('textbox', { name: 'Формула 1' }).fill('y=x^2');
  const canvas = page.getByTestId('plot-2d');
  await expect(canvas).toHaveAttribute('data-motion', 'true');
  await page.getByRole('button', { name: 'Пауза перехода', exact: true }).click();
  const still = await canvas.evaluate((c: HTMLCanvasElement) => c.toDataURL());
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        let n = 0;
        const tick = () => (++n >= 15 ? resolve() : requestAnimationFrame(tick));
        requestAnimationFrame(tick);
      }),
  );
  expect(await canvas.evaluate((c: HTMLCanvasElement) => c.toDataURL())).toBe(still);
  await page.getByRole('button', { name: 'Продолжить переход', exact: true }).click();
  await page.getByRole('button', { name: 'Настройки', exact: true }).click();
  await page.getByRole('slider', { name: 'Скорость трансформации', exact: true }).fill('5');
  await page.getByRole('button', { name: 'Анимации пространства', exact: true }).click();
  await page.getByRole('button', { name: 'Закрыть', exact: true }).click();
  await expect(canvas).toHaveAttribute('data-motion', 'false');
  await page.getByRole('textbox', { name: 'Формула 1' }).fill('y=cos(x)');
  await expect(canvas).toHaveAttribute('data-ready', 'true');
  await expect(canvas).toHaveAttribute('data-motion', 'false');
  await page.getByRole('button', { name: 'Настройки', exact: true }).click();
  await page.getByRole('button', { name: 'Анимации пространства', exact: true }).click();
  await page.getByRole('button', { name: 'Закрыть', exact: true }).click();
  await expect(canvas).toHaveAttribute('data-motion', 'false');
});
test('dynamic: operating system reduced motion is respected in both dimensions', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await project(page);
  await page.getByRole('textbox', { name: 'Формула 1' }).fill('y=sin(x)');
  await expect(page.getByTestId('plot-2d')).toHaveAttribute('data-ready', 'true');
  await expect(page.getByTestId('plot-2d')).toHaveAttribute('data-motion', 'false');
  await page.getByRole('button', { name: '3D', exact: true }).click();
  await expect(page.locator('.unified-space')).toHaveAttribute('data-dimension-blend', '1.000');
  await expect(page.getByTestId('plot-3d')).toHaveAttribute('data-motion', 'false');
});
test('dynamic: real revolution, saved camera and spatial transition', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await project(page, 'y=1+.15*x^2 {x>-2 and x<2}');
  await page.getByText('Преобразовать в 3D', { exact: true }).click();
  await page.getByLabel('Способ преобразования 2D в 3D').selectOption('revolve');
  await page
    .getByRole('button', { name: 'Замкнуть объём, если контур корректен', exact: true })
    .click();
  await page.getByRole('button', { name: 'Создать пространственную копию', exact: true }).click();
  await expect(page.locator('.expression-card')).toHaveCount(2);
  await expect(page.locator('.computing:visible')).toHaveCount(0);
  await expect(page.locator('.unified-space')).toHaveAttribute('data-dimension-blend', '1.000');
  const c = page.getByTestId('plot-3d');
  await expect(c).toHaveAttribute('data-motion', 'false');
  await page.locator('.nav-cube').getByRole('button', { name: 'Y', exact: true }).click();
  await expect(c).toHaveAttribute('data-camera', '0.000,-20.000,0.000');
  await page.getByRole('button', { name: 'Сохранить · Ctrl S', exact: true }).click();
  await page.reload();
  await expect(page.getByTestId('plot-3d')).toHaveAttribute('data-camera', '0.000,-20.000,0.000');
  await expect(page.locator('.unified-space')).toHaveAttribute('data-dimension-blend', '1.000');
  await expect(page.locator('.computing:visible')).toHaveCount(0);
  await expect(page.getByTestId('plot-3d')).toHaveAttribute('data-motion', 'false');
  await expect(page.getByRole('textbox', { name: 'Формула 1' })).toHaveValue(
    'y=1+.15*x^2 {x>-2 and x<2}',
  );
  await expect(page.locator('.expression-error,.canvas-error')).toHaveCount(0);
  await page.screenshot({ path: 'screenshots/dynamic-2.0/revolution.png' });
  expect(errors).toEqual([]);
});
test('dynamic: touch rotates the shared mathematical scene on mobile', async ({
  page,
  context,
}) => {
  await project(page, 'y=x^2');
  await page.setViewportSize({ width: 390, height: 844 });
  await page
    .locator('.mobile-dock')
    .getByRole('button', { name: 'Пространство', exact: true })
    .click();
  await page.getByRole('button', { name: '3D', exact: true }).click();
  await expect(page.locator('.unified-space')).toHaveAttribute('data-dimension-blend', '1.000');
  const c = page.getByTestId('plot-3d'),
    before = await c.getAttribute('data-camera'),
    b = (await c.boundingBox())!,
    session = await context.newCDPSession(page),
    x = b.x + b.width * 0.5,
    y = b.y + b.height * 0.5;
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x, y, id: 1 }],
  });
  for (let i = 1; i <= 8; i++)
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: x + i * 7, y: y + i * 2, id: 1 }],
    });
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect.poll(() => c.getAttribute('data-camera')).not.toBe(before);
  await page.screenshot({ path: 'screenshots/dynamic-2.0/unified-mobile-3d.png' });
});
test('dynamic: expensive computation stays asynchronous and can be cancelled', async ({
  page,
}, info) => {
  await project(page);
  const c = page.getByTestId('plot-2d');
  await page
    .getByRole('textbox', { name: 'Формула 1' })
    .fill('y=sum(sum(sin(k*j*x)/(k*j),j,1,1000),k,1,1000)');
  await expect(page.locator('.computing:visible')).toHaveCount(1);
  await expect(c).toHaveAttribute('data-computing', 'true');
  const intervals = await page.evaluate(
    () =>
      new Promise<number[]>((resolve) => {
        const frames: number[] = [];
        let previous = performance.now();
        const tick = (now: number) => {
          frames.push(now - previous);
          previous = now;
          if (frames.length === 6) resolve(frames);
          else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }),
  );
  await info.attach('main-thread-frame-intervals', {
    body: JSON.stringify(intervals),
    contentType: 'application/json',
  });
  expect(Math.max(...intervals)).toBeLessThan(500);
  await page.locator('.computing').getByRole('button', { name: 'Отмена', exact: true }).click();
  await expect(page.locator('.computing:visible')).toHaveCount(0);
  await page.getByRole('textbox', { name: 'Формула 1' }).fill('y=cos(x)');
  await expect(c).toHaveAttribute('data-ready', 'true');
  await expect(c).toHaveAttribute('data-motion', 'false');
  await expect(page.locator('.expression-error')).toHaveCount(0);
});
