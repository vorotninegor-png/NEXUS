import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
const browser = await chromium.launch({
  headless: true,
  args: ['--enable-webgl', '--use-gl=angle', '--use-angle=swiftshader', '--no-sandbox'],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto('http://127.0.0.1:4173/');
await page.waitForFunction(() =>
  document.querySelector('.save-status')?.textContent?.includes('Сохранено'),
);
await page.waitForTimeout(1200);
await mkdir('screenshots', { recursive: true });
await page.screenshot({ path: 'screenshots/desktop-2d.png' });
await page.getByRole('button', { name: '3D', exact: true }).click();
await page.waitForSelector('[data-testid="plot-3d"]');
await page.waitForFunction(() => !document.querySelector('.computing'));
await page.getByRole('slider', { name: 'Временная шкала', exact: true }).fill('1');
await page.waitForTimeout(700);
await page.screenshot({ path: 'screenshots/desktop-3d.png' });
const scene = await page.evaluate(() => ({
  errors: [...document.querySelectorAll('.expression-error,.canvas-error')].map(
    (x) => x.textContent,
  ),
  canvasSize: [document.querySelector('canvas')?.width, document.querySelector('canvas')?.height],
}));
await page.setViewportSize({ width: 390, height: 844 });
await page
  .locator('.mobile-dock')
  .getByRole('button', { name: 'Пространство', exact: true })
  .click();
await page.screenshot({ path: 'screenshots/mobile-3d.png' });
await page.getByRole('button', { name: '2D', exact: true }).click();
await page.getByRole('slider', { name: 'Временная шкала', exact: true }).fill('1');
await page.waitForTimeout(700);
await page.screenshot({ path: 'screenshots/mobile-2d.png' });
await page.setViewportSize({width:844,height:390});await page.getByRole('slider',{name:'Временная шкала',exact:true}).fill('1');await page.screenshot({path:'screenshots/landscape.png'});
await writeFile('screenshots/inspection.json', JSON.stringify({ errors, scene }, null, 2));
console.log(JSON.stringify({ errors, scene }));
await browser.close();
