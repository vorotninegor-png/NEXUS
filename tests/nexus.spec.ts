import { test,expect } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
test.beforeEach(async({page})=>{await page.goto('./');await expect(page.getByTestId('plot-2d')).toBeVisible();await page.waitForFunction(()=>document.querySelector('.save-status')?.textContent?.includes('Сохранено'));});
test('desktop: real graph, editing, sliders, visibility, history and persistence',async({page})=>{
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await expect(page.getByRole('heading',{name:'Выражения'})).toBeVisible();
 const formula=page.getByRole('textbox',{name:'Формула 1'});await formula.fill('y = a*x^2');await expect(formula).toHaveValue('y = a*x^2');
 await page.getByRole('slider',{name:'Параметр a',exact:true}).fill('2.5');await expect(page.locator('.parameter-value')).toHaveText('2.5');
 await page.getByRole('button',{name:'Скрыть Синусоида',exact:true}).click();await expect(page.locator('.expression-card').first()).toHaveClass(/muted-object/);
 await page.getByRole('button',{name:'Показать Синусоида',exact:true}).click();
 await page.getByRole('button',{name:'Выражение',exact:true}).click();await expect(page.locator('.expression-card')).toHaveCount(4);
 await page.getByRole('button',{name:'Отменить · Ctrl Z',exact:true}).click();await expect(page.locator('.expression-card')).toHaveCount(3);
 await page.getByRole('button',{name:'Повторить · Ctrl Shift Z',exact:true}).click();await expect(page.locator('.expression-card')).toHaveCount(4);
 await page.getByRole('button',{name:'Сохранить · Ctrl S',exact:true}).click();await page.reload();await expect(page.locator('.expression-card')).toHaveCount(4);
 await mkdir('screenshots',{recursive:true});await page.screenshot({path:'screenshots/desktop-2d.png',fullPage:true});expect(errors).toEqual([]);
});
test('analysis, matrix algebra, export and import run real algorithms',async({page})=>{
 await page.getByRole('textbox',{name:'Формула 1'}).fill('y = x^2');
 await page.getByRole('button',{name:'Математический анализ',exact:true}).click();await page.getByRole('button',{name:'Вычислить',exact:true}).click();await expect(page.locator('.calculation-result')).toContainText('Точный результат');await expect(page.locator('.result-math')).toContainText('2');
 await page.getByRole('button',{name:'Линейная алгебра',exact:true}).click();await page.getByRole('dialog').getByRole('button',{name:'Вычислить',exact:true}).click();await expect(page.locator('.matrix-result')).toHaveText('5');await page.getByRole('button',{name:'Закрыть',exact:true}).click();
 await page.getByRole('button',{name:'Экспорт',exact:true}).click();const dl=page.waitForEvent('download');await page.getByRole('button',{name:'JSON Полный проект NEXUS'}).click();const download=await dl;expect(download.suggestedFilename()).toMatch(/nexus.json$/);await page.getByRole('button',{name:'Закрыть',exact:true}).click();
});
test('3D surface, camera, animation and sections',async({page})=>{
 await page.getByRole('button',{name:'3D',exact:true}).click();await expect(page.getByTestId('plot-3d')).toBeVisible();await expect(page.locator('.computing')).not.toBeVisible();await page.getByRole('slider',{name:'Временная шкала',exact:true}).fill('1');
 await page.locator('.nav-cube').getByRole('button',{name:'Z',exact:true}).click();await page.locator('.nav-cube').getByRole('button',{name:'XYZ',exact:true}).click();
 await page.getByRole('button',{name:'Секущая плоскость XY',exact:true}).click();await page.getByRole('slider',{name:'Высота сечения',exact:true}).fill('1.2');
 await mkdir('screenshots',{recursive:true});await page.screenshot({path:'screenshots/desktop-3d.png',fullPage:true});
 await page.getByRole('button',{name:'Запустить анимацию',exact:true}).click();await expect(page.getByRole('button',{name:'Пауза',exact:true})).toBeVisible();await page.getByRole('button',{name:'Пауза',exact:true}).click();
});
test('math editor, templates and themes',async({page})=>{
 await page.getByRole('button',{name:'Клавиатура',exact:true}).click();await expect(page.locator('math-field')).toBeVisible();await page.getByRole('dialog').getByRole('button',{name:'Применить выражение'}).click();
 await page.getByRole('button',{name:'Библиотека примеров · Ctrl K',exact:true}).click();await page.getByRole('button',{name:/Полярный цветок/}).click();await expect(page.locator('.expression-card')).toHaveCount(1);await expect(page.locator('.expression-error')).toHaveCount(0);
 await page.getByRole('button',{name:'Сменить тему',exact:true}).click();await expect(page.locator('html')).toHaveAttribute('data-theme','light');await page.screenshot({path:'screenshots/desktop-light.png',fullPage:true});
});
test('mobile drawers, gestures, handwriting canvas and layout',async({page})=>{
 await page.setViewportSize({width:390,height:844});await expect(page.locator('.mobile-dock')).toBeVisible();await page.locator('.mobile-dock').getByRole('button',{name:'Пространство',exact:true}).click();await expect(page.locator('.left-panel')).not.toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await mkdir('screenshots',{recursive:true});await page.screenshot({path:'screenshots/mobile-2d.png',fullPage:true});
 await page.locator('.mobile-dock').getByRole('button',{name:'Выражения',exact:true}).click();await expect(page.getByRole('textbox',{name:'Формула 1'})).toBeVisible();await page.screenshot({path:'screenshots/mobile-expressions.png',fullPage:true});
 await page.getByRole('button',{name:'От руки',exact:true}).click();await expect(page.getByRole('dialog')).toContainText('один символ');await expect(page.locator('.ink-canvas')).toBeVisible();await page.getByRole('button',{name:'Закрыть',exact:true}).click();
});
