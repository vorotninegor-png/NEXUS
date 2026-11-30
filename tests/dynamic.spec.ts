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
  await page
    .locator('input[type=file]')
    .setInputFiles({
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
  await expect(page.locator('.computing')).not.toBeVisible();
  await expect(page.locator('.expression-error,.canvas-error')).toHaveCount(0);
});
