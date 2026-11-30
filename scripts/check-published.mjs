import { chromium } from '@playwright/test';
import { writeFile } from 'node:fs/promises';
const browser = await chromium.launch({
  headless: true,
  args: ['--enable-webgl', '--use-gl=angle', '--use-angle=swiftshader', '--no-sandbox'],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } }),
  errors = [],
  failed = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('response', (r) => {
  if (r.status() >= 400) failed.push({ url: r.url(), status: r.status() });
});
const response = await page.goto('https://vorotninegor-png.github.io/NEXUS/', {
  waitUntil: 'networkidle',
});
await page.waitForSelector('[data-testid="plot-2d"]');
await page.getByRole('button', { name: 'Клавиатура', exact: true }).click();
await page.waitForSelector('math-field');
await page.getByRole('button', { name: 'Закрыть', exact: true }).click();
await page.getByRole('button', { name: '3D', exact: true }).click();
await page.waitForSelector('[data-testid="plot-3d"]');
await page.waitForFunction(() => !document.querySelector('.computing'));
await page.getByRole('slider', { name: 'Временная шкала', exact: true }).fill('1');
await page.waitForTimeout(500);
await page.screenshot({ path: 'screenshots/published-desktop.png' });
const serviceWorker = await page.evaluate(
  async () => !!(await navigator.serviceWorker.ready).active,
);
const report = {
  url: page.url(),
  status: response.status(),
  title: await page.title(),
  errors,
  failed,
  serviceWorker,
};
await writeFile('screenshots/published-check.json', JSON.stringify(report, null, 2));
console.log(JSON.stringify(report));
await browser.close();
if (errors.length || failed.length) process.exitCode = 1;
