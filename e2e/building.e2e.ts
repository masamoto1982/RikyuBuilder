// RB-VER-016-A (docs/quality/TRACEABILITY_MATRIX.md)
//
// Building a sheet: making shapes, writing in them, moving, stretching,
// stacking, copying and deleting them, and taking each back.

import { expect, shape, test } from './app';

const PRICES = { name: 'Sheet1', shapes: [shape('kazu', 80, 80, '3'), shape('tanka', 80, 160, '120'), shape('kei', 80, 240, 'kazu tanka MUL')] };

test('a shape drawn takes a value, and a formula reads it', async ({ app }) => {
    await app.openWith({ name: 'Sheet1', shapes: [shape('kei', 80, 80)] });
    await app.drawBox(400, 80, 16, 6);
    const made = (await app.order()).find((name) => name !== 'kei')!;
    await app.write(made, '21');
    await expect(app.shown(made)).toHaveText('21');
    await app.write('kei', `${made} 2 MUL`);
    await expect(app.shown('kei')).toHaveText('42');
});

test('what reads a shape changes with it, and undo and redo go back and forth', async ({ app, page }) => {
    await app.openWith(PRICES);
    await expect(app.shown('kei')).toHaveText('360');
    await app.write('kazu', '4');
    await expect(app.shown('kei')).toHaveText('480');
    await app.choose('kazu');
    await page.keyboard.press('Control+z');
    await expect(app.shown('kazu')).toHaveText('3');
    await expect(app.shown('kei')).toHaveText('360');
    await page.keyboard.press('Control+y');
    await expect(app.shown('kei')).toHaveText('480');
});

test('a formula is typed into the shape itself, and Escape leaves it as it was', async ({ app, page }) => {
    await app.openWith(PRICES);
    await app.choose('kazu');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Control+a');
    await page.keyboard.type('5');
    await page.keyboard.press('Enter');
    await expect(app.shown('kei')).toHaveText('600');
    await app.choose('kazu');
    await page.keyboard.press('Enter');
    await page.keyboard.type('99');
    await page.keyboard.press('Escape');
    await expect(app.shown('kazu')).toHaveText('5');
});

test('a wrong formula shows that it is wrong, and is put right', async ({ app }) => {
    await app.openWith(PRICES);
    await app.write('kei', 'kazu nanimonai');
    await expect(app.shown('kei')).toHaveText('!');
    await app.write('kei', 'kazu tanka ADD');
    await expect(app.shown('kei')).toHaveText('123');
});

test('renaming a shape rewrites the formulas that read it', async ({ app }) => {
    await app.openWith(PRICES);
    await app.rename('kazu', 'kosuu');
    await expect(app.shape('kosuu')).toBeVisible();
    await app.choose('kei');
    await expect(app.formula).toHaveValue('kosuu tanka MUL');
    await expect(app.shown('kei')).toHaveText('360');
});

test('a dragged shape comes to rest on the grid, and the arrow keys move it by squares', async ({ app, page }) => {
    await app.openWith(PRICES);
    await app.drag(app.shape('kazu'), 20.3, 4.2);
    expect(await app.box('kazu')).toEqual({ x: 30, y: 14, columns: 16, rows: 6 });
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowDown');
    expect(await app.box('kazu')).toEqual({ x: 31, y: 15, columns: 16, rows: 6 });
    expect(await app.box('tanka')).toEqual({ x: 10, y: 20, columns: 16, rows: 6 });
    await page.keyboard.press('Control+z');
    await page.keyboard.press('Control+z');
    await page.keyboard.press('Control+z');
    expect(await app.box('kazu')).toEqual({ x: 10, y: 10, columns: 16, rows: 6 });
});

test('a handle stretches the shape from the other corner', async ({ app }) => {
    await app.openWith(PRICES);
    await app.choose('kei');
    await app.drag(app.handle('se'), 4, 3);
    expect(await app.box('kei')).toEqual({ x: 10, y: 30, columns: 20, rows: 9 });
});

test('shapes that overlap are put behind and in front', async ({ app }) => {
    await app.openWith({ name: 'Sheet1', shapes: [shape('ushiro', 80, 80, '1'), shape('naka', 120, 96, '2'), shape('mae', 160, 112, '3')] });
    await app.choose('mae');
    await app.restack('Send to back');
    await expect.poll(() => app.order()).toEqual(['mae', 'ushiro', 'naka']);
    await app.restack('Bring forward');
    await expect.poll(() => app.order()).toEqual(['ushiro', 'mae', 'naka']);
    await app.restack('Bring to front');
    await expect.poll(() => app.order()).toEqual(['ushiro', 'naka', 'mae']);
    await app.tool('Undo');
    await expect.poll(() => app.order()).toEqual(['ushiro', 'mae', 'naka']);
});

test('shapes chosen together are duplicated, the copies reading each other, and deleted', async ({ app, page }) => {
    await app.openWith(PRICES);
    await app.choose('kazu');
    await app.choose('tanka', 'Shift');
    await app.choose('kei', 'Shift');
    await page.keyboard.press('Control+d');
    await expect(app.shown('kei1')).toHaveText('360');
    await app.choose('kazu1');
    await app.write('kazu1', '10');
    await expect(app.shown('kei1')).toHaveText('1200');
    await expect(app.shown('kei')).toHaveText('360');
    await app.choose('kazu1');
    await page.keyboard.press('Delete');
    await page.keyboard.press('Delete');
    await expect(app.shape('kazu1')).toHaveCount(0);
    await app.tool('Undo');
    await expect(app.shape('kazu1')).toHaveCount(1);
});
