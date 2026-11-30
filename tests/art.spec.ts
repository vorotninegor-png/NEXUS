import { test, expect } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
test.beforeEach(async ({ page }) => {
  await page.goto('./');
  await expect(page.getByTestId('plot-2d')).toHaveAttribute('data-ready', 'true');
});
async function studio(page: import('@playwright/test').Page) {
  await page.getByRole('button', { name: 'NEXUS Art', exact: true }).click();
  await page.getByRole('button', { name: 'Нарисовать / импортировать' }).click();
  await expect(page.getByTestId('art-drawing')).toBeVisible();
}
test('Art: editable equation gallery, layers, fill, transform and saved project', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.getByRole('button', { name: 'NEXUS Art', exact: true }).click();
  await expect(page.locator('.art-preview path').first()).toBeAttached();
  await mkdir('screenshots/dynamic-2.0', { recursive: true });
  await page.screenshot({ path: 'screenshots/dynamic-2.0/art-gallery.png' });
  await page.getByRole('switch', { name: 'Заменить объекты рисунком' }).click();
  await page.locator('.art-card').filter({ hasText: 'Кот' }).click();
  await expect(page.locator('.expression-card')).toHaveCount(18);
  await expect(page.getByTestId('plot-2d')).toHaveAttribute('data-ready', 'true');
  await page.getByRole('slider', { name: 'Временная шкала', exact: true }).fill('1');
  await expect(page.getByTestId('plot-2d')).toHaveAttribute('data-motion', 'false');
  await expect(page.locator('.expression-error')).toHaveCount(0);
  await page.getByText('Рисунок, слои и преобразования', { exact: true }).click();
  await page.getByRole('spinbutton', { name: 'Поворот °', exact: true }).fill('15');
  await page.getByRole('button', { name: 'Отразить X', exact: true }).click();
  await page.getByRole('button', { name: 'Сохранить · Ctrl S', exact: true }).click();
  await expect(page.locator('.computing:visible')).toHaveCount(0);
  await expect(page.getByTestId('plot-2d')).toHaveAttribute('data-motion', 'false');
  await page.screenshot({ path: 'screenshots/dynamic-2.0/art-cat-desktop.png' });
  await page.reload();
  await expect(page.locator('.expression-card')).toHaveCount(18);
  expect(errors).toEqual([]);
});
test('Art: numerical circle recognition and editable arbitrary stroke', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await studio(page);
  const box = (await page.getByTestId('art-drawing').boundingBox())!,
    cx = box.x + box.width / 2,
    cy = box.y + box.height / 2,
    r = box.height * 0.32;
  await page.mouse.move(cx + r, cy);
  await page.mouse.down();
  for (let i = 1; i <= 100; i++)
    await page.mouse.move(
      cx + r * Math.cos((i / 100) * 2 * Math.PI),
      cy + r * Math.sin((i / 100) * 2 * Math.PI),
    );
  await page.mouse.up();
  await page.getByRole('button', { name: 'Преобразовать в уравнения', exact: true }).click();
  await expect(page.locator('.art-metrics')).toContainText('1 кривых');
  await page.getByText('Уравнения и исправление результата · 1', { exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Уравнение контура 1' })).toHaveValue(/\^2.*\^2=/);
  await page.screenshot({ path: 'screenshots/dynamic-2.0/art-circle-fit.png' });
  await page.getByRole('button', { name: 'Добавить 1 кривых в проект' }).click();
  await expect(page.locator('.expression-card')).toHaveCount(4);
  await studio(page);
  await page.getByRole('combobox', { name: 'Метод аппроксимации' }).selectOption('bezier');
  const b = (await page.getByTestId('art-drawing').boundingBox())!;
  await page.mouse.move(b.x + 25, b.y + b.height / 2);
  await page.mouse.down();
  for (let i = 1; i <= 70; i++)
    await page.mouse.move(
      b.x + 25 + (i * (b.width - 50)) / 70,
      b.y + b.height / 2 + Math.sin(i / 10) * b.height * 0.25,
    );
  await page.mouse.up();
  await page.getByRole('button', { name: 'Преобразовать в уравнения', exact: true }).click();
  await expect(page.locator('.art-metrics')).not.toContainText('0 кривых');
  await expect(page.getByRole('button', { name: /Добавить .* кривых в проект/ })).toBeEnabled();
  expect(errors).toEqual([]);
});
test('Art: local PNG import produces real contours with editable preview', async ({ page }) => {
  await studio(page);
  await page.getByRole('button', { name: 'Изображение', exact: true }).click();
  const png = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 192;
    const x = c.getContext('2d')!;
    x.fillStyle = 'white';
    x.fillRect(0, 0, 192, 192);
    x.fillStyle = '#38244f';
    x.beginPath();
    x.arc(96, 96, 60, 0, 2 * Math.PI);
    x.fill();
    return c.toDataURL('image/png').split(',')[1];
  });
  await page.getByLabel('Импорт изображения в Art').setInputFiles({
    name: 'circle.png',
    mimeType: 'image/png',
    buffer: Buffer.from(png, 'base64'),
  });
  await expect(page.getByAltText('Импортированное локальное изображение')).toBeVisible();
  await page.getByRole('switch', { name: 'Залить области', exact: true }).click();
  await page.getByRole('button', { name: 'Преобразовать в уравнения', exact: true }).click();
  await expect(page.locator('.art-metrics')).toContainText('1 кривых');
  await expect(page.locator('.art-result path')).toBeAttached();
  await expect(page.locator('.art-error')).toHaveCount(0);
  await page.screenshot({ path: 'screenshots/dynamic-2.0/art-image-import.png' });
  await page.getByRole('button', { name: 'Добавить 1 кривых в проект' }).click();
  await expect(page.locator('.expression-card')).toHaveCount(4);
  await expect(page.getByTestId('plot-2d')).toHaveAttribute('data-ready', 'true');
  await expect(page.locator('.expression-error')).toHaveCount(0);
});
test('Art: mobile gallery and drawing canvas stay within viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('.mobile-dock').getByRole('button', { name: 'Art', exact: true }).click();
  await expect(page.locator('.art-card')).toHaveCount(8);
  await expect(page.locator('.art-preview path').first()).toBeAttached();
  await page.screenshot({ path: 'screenshots/dynamic-2.0/art-mobile.png' });
  await page.getByRole('button', { name: 'Нарисовать / импортировать' }).click();
  await expect(page.getByTestId('art-drawing')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const b = (await page.getByTestId('art-drawing').boundingBox())!,
    cx = b.x + b.width / 2,
    cy = b.y + b.height / 2,
    r = b.height * 0.3,
    session = await page.context().newCDPSession(page);
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ id: 1, x: cx + r, y: cy }],
  });
  for (let i = 1; i <= 40; i++)
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [
        {
          id: 1,
          x: cx + r * Math.cos((i / 40) * 2 * Math.PI),
          y: cy + r * Math.sin((i / 40) * 2 * Math.PI),
        },
      ],
    });
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.getByRole('button', { name: 'Преобразовать в уравнения', exact: true }).click();
  await expect(page.locator('.art-metrics')).toContainText('1 кривых');
  await page.locator('.art-result').scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'screenshots/dynamic-2.0/art-studio-mobile.png' });
});
