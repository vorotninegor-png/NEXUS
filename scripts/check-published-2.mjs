import { chromium, expect as baseExpect } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
const expect = baseExpect.configure({ timeout: 20000 });
const url = process.env.NEXUS_CHECK_URL || 'https://vorotninegor-png.github.io/NEXUS/',
  destination = 'screenshots/published-2.0';
await mkdir(destination, { recursive: true });
const browser = await chromium.launch({
    headless: true,
    args: ['--enable-webgl', '--use-gl=angle', '--use-angle=swiftshader', '--no-sandbox'],
  }),
  page = await browser.newPage({ viewport: { width: 1440, height: 1000 } }),
  errors = [],
  failed = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('response', (r) => {
  if (r.status() >= 400) failed.push({ url: r.url(), status: r.status() });
});
const response = await page.goto(url, { waitUntil: 'networkidle' });
await expect(page).toHaveTitle('NEXUS 2.0 — Dynamic Mathematics');
const two = page.getByTestId('plot-2d');
await expect(two).toHaveAttribute('data-ready', 'true');
await page.getByRole('textbox', { name: 'Формула 1' }).fill('y=x^2');
await expect(two).toHaveAttribute('data-ready', 'true');
await expect(two).toHaveAttribute('data-motion', 'false');
await page.screenshot({ path: `${destination}/desktop-2d.png` });
await page.getByRole('button', { name: '3D', exact: true }).click();
await expect(page.locator('.unified-space')).toHaveAttribute('data-dimension-blend', '1.000');
await expect(page.locator('.computing:visible')).toHaveCount(0);
await expect(page.getByTestId('plot-3d')).toHaveAttribute('data-motion', 'false');
await expect(page.getByRole('textbox', { name: 'Формула 1' })).toHaveValue('y=x^2');
await page.screenshot({ path: `${destination}/desktop-3d.png` });
await page.getByRole('button', { name: 'NEXUS Art', exact: true }).click();
await expect(page.locator('.art-preview path').first()).toBeAttached();
await page.getByRole('switch', { name: 'Заменить объекты рисунком' }).click();
await page.locator('.art-card').filter({ hasText: 'Планета' }).click();
await expect(page.locator('.unified-space')).toHaveAttribute('data-dimension-blend', '0.000');
await page.getByRole('slider', { name: 'Временная шкала', exact: true }).fill('1');
await expect(page.locator('.computing:visible')).toHaveCount(0);
await expect(two).toHaveAttribute('data-motion', 'false');
await expect(page.locator('.expression-error')).toHaveCount(0);
await page.screenshot({ path: `${destination}/desktop-art.png` });
await page.getByRole('button', { name: 'Клавиатура', exact: true }).click();
await expect(page.locator('math-field')).toBeVisible();
await page.getByRole('button', { name: 'Закрыть', exact: true }).click();
await page.setViewportSize({ width: 390, height: 844 });
await page
  .locator('.mobile-dock')
  .getByRole('button', { name: 'Пространство', exact: true })
  .click();
await page.screenshot({ path: `${destination}/mobile-art.png` });
await page.locator('.mobile-dock').getByRole('button', { name: 'Art', exact: true }).click();
await expect(page.locator('.art-preview path').first()).toBeAttached();
await page.getByRole('button', { name: 'Нарисовать / импортировать' }).click();
await expect(page.getByTestId('art-drawing')).toBeVisible();
await page.screenshot({ path: `${destination}/mobile-studio.png` });
await page.getByRole('button', { name: 'Закрыть', exact: true }).click();
const serviceWorker = await page.evaluate(
    async () => !!(await navigator.serviceWorker.ready).active,
  ),
  report = {
    url,
    status: response.status(),
    title: await page.title(),
    version: await page
      .locator('.statusbar button')
      .textContent()
      .catch(() => page.locator('footer button').textContent()),
    serviceWorker,
    objects: await page.locator('.expression-card').count(),
    errors,
    failed,
  };
await writeFile(`${destination}/verification.json`, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report));
await browser.close();
if (errors.length || failed.length) process.exitCode = 1;
