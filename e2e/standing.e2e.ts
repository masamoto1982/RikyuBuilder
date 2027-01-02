// RB-VER-027-D (docs/quality/TRACEABILITY_MATRIX.md)
//
// Standing on the ground, on the screen: a figure moved into the distance and
// back is as it was; the horizon dragged, each is as large as it then stands;
// kept, undone and printed; and a formula's eye taken from the vanishing
// points, which move its picture with no formula worked out.

import { expect, shape, test, type App, type Shape } from './app';

/** A figure 32 by 96 pixels, and a workbook of a frame of 800 by 640 with its horizon at 200, two of them in it. */
const SYMBOL = { name: 'nagi', base: [0.5, 1], children: [{ name: 'karada', x: 400, y: 300, rows: 12, columns: 4, corners: 4, style: { fill: 'blue-3', line: 'none' }, cell: null }] };
const figure = (name: string, x: number, y: number, stands?: unknown): Shape => shape(name, x, y, undefined, { rows: 12, columns: 4, symbol: { name: 'nagi', turn: 0, flip: false, ...(stands ? { stands } : {}) } });
const frame = (...children: readonly Shape[]): Shape => shape('koma', 80, 80, undefined, { rows: 80, columns: 100, perspective: { points: [[420, 120]], lines: 12 }, children });
const open = (app: App, ...children: readonly Shape[]): Promise<void> => app.openWithSymbols([SYMBOL], { name: 'Sheet1', shapes: [frame(...children)] });
const chooseFrame = async (app: App): Promise<void> => { await app.page.mouse.click(...await app.at(100, 700)); };

test('a figure stood is smaller into the distance, and as it was once back; its horizon moves it too', async ({ app, page }) => {
    await open(app, figure('hito', 320, 224), figure('tomo', 520, 224));
    await app.choose('hito');
    await app.tool('Stands on the ground');
    await expect(app.toolButton('Stands on the ground')).toHaveAttribute('aria-pressed', 'true');
    await app.choose('tomo');
    await app.tool('Stands on the ground');
    await app.choose('hito');
    const [was, picture] = [await app.box('hito'), await app.picture('hito')];
    expect(was).toMatchObject({ columns: 4, rows: 12 });
    const body = app.shape('hito').locator('.card-paper');
    await app.drag(body, 0, -12);
    const far = await app.box('hito');
    expect(far.rows).toBe(Math.ceil(12 * ((200 - 96) / 200)) + 0);
    expect(far.y + far.rows).toBe(was.y + was.rows - 12);
    await app.drag(body, 0, 12);
    expect(await app.box('hito')).toEqual(was);
    expect(await app.picture('hito')).toBe(picture);

    // Dragged to the horizon and past it, it stops short of it.
    await app.drag(body, 0, -40);
    const least = await app.box('hito');
    expect((least.y + least.rows) * 8).toBe(200 + 8);
    await page.keyboard.press('Control+z');
    expect(await app.box('hito')).toEqual(was);

    await chooseFrame(app);
    const other = await app.box('tomo');
    await app.dragPoint(app.vanishingPoints, 0, 100);
    for (const [name, before] of [['hito', was], ['tomo', other]] as const) {
        const now = await app.box(name);
        expect(now.rows).toBeLessThan(before.rows);
        expect(now.y + now.rows).toBe(before.y + before.rows);
    }
    await page.keyboard.press('Control+z');
    expect(await app.box('hito')).toEqual(was);
    await app.kept((book) => book.includes('"stands"'));
    await page.reload();
    await app.ready('shop');
    expect(await app.box('hito')).toEqual(was);
    expect(await app.picture('hito')).toBe(picture);
    expect(await app.printedPictures()).toEqual([true, true]);
    expect(await app.printedPerspective()).toBe(0);
});

test('a figure stretched by hand stands so, one nearer is in front, and with no perspective it is a symbol again', async ({ app }) => {
    await open(app, figure('hito', 320, 224), figure('tomo', 520, 224));
    await app.choose('hito');
    await app.tool('Stands on the ground');
    await app.choose('tomo');
    await app.tool('Stands on the ground');
    await app.choose('hito');
    await app.drag(app.handle('e'), 4, 0);
    const grown = await app.box('hito');
    expect(grown).toMatchObject({ columns: 8, rows: 24 });
    await app.drag(app.shape('hito').locator('.card-paper'), 2, 10);
    expect((await app.box('hito')).rows).toBeGreaterThan(24);
    expect((await app.order()).slice(-2)).toEqual(['tomo', 'hito']);
    await chooseFrame(app);
    await app.perspective('None');
    await app.choose('hito');
    await expect(app.toolButton('Stands on the ground')).toHaveCount(0);
});

test('a formula\'s eye is moved by the vanishing point, and its drawing is kept in print', async ({ app, page }) => {
    const text = "{ { eye: { perspective: TRUE } } { use: 'nagi' at: [ [ -60 60 ] [ 300 900 ] 0 ] size: 160 } }";
    await open(app, shape('ba', 120, 120, undefined, { rows: 60, columns: 80, cell: { kind: 'board', drawing: true, text } }));
    await expect(app.drawProblem('ba')).toBeHidden();
    const before = await app.picture('ba');
    await chooseFrame(app);
    await app.dragPoint(app.vanishingPoints, 30, 60);
    expect(await app.picture('ba')).not.toBe(before);
    await page.keyboard.press('Control+z');
    expect(await app.picture('ba')).toBe(before);
    expect(await app.printedPictures()).toEqual([true]);
    await chooseFrame(app);
    await app.perspective('None');
    await expect(app.drawProblem('ba')).toHaveAttribute('title', /in no shape with vanishing points/);
});

test('a figure standing is duplicated in its frame, standing as large beside it', async ({ app, page }) => {
    await open(app, figure('hito', 320, 224));
    await app.choose('hito');
    await app.tool('Stands on the ground');
    const was = await app.box('hito');
    await page.keyboard.press('Control+d');
    await expect(app.toolButton('Stands on the ground')).toHaveAttribute('aria-pressed', 'true');
    expect(await app.box('hito1')).toEqual({ ...was, x: was.x + was.columns });
    expect(await app.picture('hito1')).toBe(await app.picture('hito'));
    await app.drag(app.shape('hito1').locator('.card-paper'), 0, -12);
    expect((await app.box('hito1')).rows).toBeLessThan(was.rows);
    await page.keyboard.press('Control+z');
    await page.keyboard.press('Control+z');
    await expect(app.shape('hito1')).toHaveCount(0);
    expect(await app.box('hito')).toEqual(was);
});

test('a figure standing is pasted into its frame, where it stood if it was cut', async ({ app, page }) => {
    await open(app, figure('hito', 320, 224));
    await app.choose('hito');
    await app.tool('Stands on the ground');
    const was = await app.box('hito');
    await page.keyboard.press('Control+c');
    await page.keyboard.press('Control+v');
    await expect(app.toolButton('Stands on the ground')).toHaveAttribute('aria-pressed', 'true');
    expect(await app.box('hito1')).toEqual({ ...was, x: was.x + was.columns });
    await app.choose('hito');
    await page.keyboard.press('Control+x');
    await expect(app.shape('hito')).toHaveCount(0);
    await page.keyboard.press('Control+v');
    await expect(app.toolButton('Stands on the ground')).toHaveAttribute('aria-pressed', 'true');
    expect(await app.box('hito')).toEqual(was);
});
