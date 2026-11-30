import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
const destination = 'screenshots/dynamic-2.0';
await mkdir(destination, { recursive: true });
const browser = await chromium.launch({
    headless: true,
    args: ['--enable-webgl', '--use-gl=angle', '--use-angle=swiftshader', '--no-sandbox'],
  }),
  context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    recordVideo: { dir: '.tools/recordings-2.0', size: { width: 1280, height: 720 } },
  }),
  page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const url = process.env.NEXUS_CHECK_URL || 'http://127.0.0.1:4173/';
await page.goto(url);
await page.waitForFunction(
  () => document.querySelector('[data-testid=plot-2d]')?.getAttribute('data-ready') === 'true',
);
await page
  .locator('input[type=file]')
  .setInputFiles({
    name: 'motion.nexus.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({
        version: 2,
        id: 'motion-recording',
        name: 'Движение формы',
        mode: '2d',
        objects: [
          {
            id: 'curve',
            name: 'Живая кривая',
            expression: 'y=x',
            color: '#ab8bfa',
            opacity: 1,
            width: 3,
            visible: true,
          },
        ],
        parameters: [],
        viewport: { x: 0, y: 0, scale: 66, ratio: 1 },
        settings: {},
        updatedAt: Date.now(),
      }),
    ),
  });
await page.waitForFunction(
  () => document.querySelector('[data-testid=plot-2d]')?.getAttribute('data-motion') === 'false',
);
const settle = async () => {
  await page.waitForFunction(
    () => document.querySelector('[data-testid=plot-2d]')?.getAttribute('data-ready') === 'true',
  );
  await page.waitForFunction(
    () => document.querySelector('[data-testid=plot-2d]')?.getAttribute('data-motion') === 'false',
  );
};
await page.getByRole('textbox', { name: 'Формула 1' }).fill('y=x^2');
await page.waitForTimeout(500);
await page.screenshot({ path: `${destination}/morph-midpoint.png` });
await settle();
await page.getByRole('textbox', { name: 'Формула 1' }).fill('y=1/x');
await settle();
await page.getByRole('textbox', { name: 'Формула 1' }).fill('y=sin(x)');
await settle();
await page.getByRole('button', { name: '3D', exact: true }).click();
await page.waitForFunction(
  () => document.querySelector('.unified-space')?.getAttribute('data-dimension-blend') === '1.000',
);
await page.waitForTimeout(500);
await page.screenshot({ path: `${destination}/camera-transition-desktop.png` });
await page.getByRole('button', { name: '2D', exact: true }).click();
await page.waitForFunction(
  () => document.querySelector('.unified-space')?.getAttribute('data-dimension-blend') === '0.000',
);
const frames = await page.evaluate(
  () =>
    new Promise((resolve) => {
      const samples = [];
      let last = performance.now();
      const tick = (now) => {
        samples.push(now - last);
        last = now;
        if (samples.length === 120) resolve(samples);
        else requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }),
);
const sorted = frames.slice(1).sort((a, b) => a - b),
  performanceReport = {
    environment: 'Headless Chromium, Windows, SwiftShader; 1440×1000',
    medianMs: sorted[Math.floor(sorted.length * 0.5)],
    p95Ms: sorted[Math.floor(sorted.length * 0.95)],
    approxMedianFps: 1000 / sorted[Math.floor(sorted.length * 0.5)],
    errors,
  };
await writeFile(`${destination}/performance.json`, JSON.stringify(performanceReport, null, 2));
const video = page.video();
await context.close();
await video.saveAs(`${destination}/dynamic-mathematics.webm`);
await browser.close();
console.log(JSON.stringify(performanceReport));
if (errors.length) process.exitCode = 1;

