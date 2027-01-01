// RB-VER-020-B (docs/quality/TRACEABILITY_MATRIX.md)
//
// Presenting: the sheets alone on the screen, turned as slides or as a book
// opens, used and not changed.

import { expect, shape, test } from './app';

const sheets = (high: boolean): { name: string; high: boolean; shapes: ReturnType<typeof shape>[] }[] =>
    ['hyoushi', 'migi', 'hidari'].map((name, index) => ({ name, high, shapes: [shape(`kazu${index + 1}`, 80, 80, `${index + 1}`)] }));

test('sheets standing high are presented as a book opens, and Escape goes back to making them', async ({ app, page }) => {
    await app.openWith(...sheets(true));
    await app.tool('Present');
    await expect(app.panel).toBeHidden();
    await expect(app.sheetsInSight).toHaveText('1/3');
    // What comes next is not seen before it is turned to.
    await expect(app.sheetsBeside).toHaveCount(0);
    await page.keyboard.press('ArrowRight');
    await expect(app.sheetsInSight).toHaveText('2–3/3');
    await expect(app.sheetsBeside).toHaveCount(1);
    // Nothing past the last, and none is added.
    await page.keyboard.press('ArrowRight');
    await expect(app.sheetsInSight).toHaveText('2–3/3');
    await page.keyboard.press('Escape');
    await expect(app.panel).toBeVisible();
    await expect(page.getByRole('button', { name: 'Dev mode' })).toBeVisible();
});

test('sheets lying wide are presented one at a time, and no shape of theirs moves', async ({ app, page }) => {
    await app.openWith(...sheets(false));
    await app.tool('Present');
    await app.drag(app.shape('kazu1').locator('.card-paper'), 10, 10);
    expect(await app.box('kazu1')).toMatchObject({ x: 10, y: 10 });
    await page.keyboard.press('PageDown');
    await expect(app.sheetsInSight).toHaveText('2/3');
    await expect(app.sheetsBeside).toHaveCount(0);
});
