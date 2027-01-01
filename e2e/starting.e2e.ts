// RB-VER-016-D (docs/quality/TRACEABILITY_MATRIX.md)
//
// Starting: the first visit, and a sample opened from the Reference.

import { readFile } from 'node:fs/promises';
import { expect, test } from './app';

test('a first visit shows what the app is and which build, then one blank project', async ({ app, page }) => {
    await page.goto('/');
    const splash = page.getByRole('dialog', { name: 'Rikyu Builder' });
    const { version } = JSON.parse(await readFile('package.json', 'utf8')) as { version: string };
    await expect(splash).toContainText(new RegExp(`${version.replaceAll('.', '\\.')} · build \\d{12} · Ajisai \\d`));
    await page.keyboard.press('Space');
    await expect(splash).toHaveCount(0);
    await expect(app.projects()).toHaveCount(1);
    await expect(app.shownProject()).not.toHaveText('');
    await page.reload();
    await expect(app.projects()).toHaveCount(1);
    await expect(splash).toHaveCount(0);
});

test('a sample of the Reference opens as a project, and shows the values the Reference says', async ({ app, page }) => {
    await page.goto('/docs/rikyu-builder/ja/index.html#workbook');
    await page.locator('.sample[data-name="ref-two-sheets"]').getByRole('link', { name: 'Rikyu Builderで開く' }).click();
    await app.ready('ref-two-sheets');
    await expect(app.shown('price')).toHaveText('120');
    await app.goToSheet('Sheet2');
    await expect(app.shown('double')).toHaveText('240');
    expect(new URL(page.url()).hash).toBe('');
});

test('the menus speak Japanese after a reload once it is chosen', async ({ app, page }) => {
    await app.openWith({ name: 'Sheet1', shapes: [] });
    await app.tool('Menu language');
    await page.getByRole('menuitemradio', { name: '日本語' }).or(page.getByRole('menuitem', { name: '日本語' })).click();
    await page.reload();
    await expect(app.panel.getByRole('button', { name: '元に戻す' })).toBeVisible();
});
