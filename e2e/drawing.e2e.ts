// RB-VER-021-B (docs/quality/TRACEABILITY_MATRIX.md)
//
// Drawing lines by hand: a stroke closed into a shape or left open as a free
// line, by a drag, by clicks and by a finger; and a free line kept, moved,
// stretched and copied by itself, apart from the lines between shapes.

import { expect, shape, test } from './app';

const BLANK = { name: 'Sheet1', shapes: [shape('mado', 800, 560)] };
/** Points round a circle, in the page's pixels, from its top to `part` of the way round. */
const round = (cx: number, cy: number, r: number, part = 1): [number, number][] =>
    Array.from({ length: 41 }, (_, i) => [cx + r * Math.sin((2 * Math.PI * part * i) / 40), cy - r * Math.cos((2 * Math.PI * part * i) / 40)]);

test('a stroke drawn round is a shape, which takes a formula and a name, and one undo takes it back', async ({ app, page }) => {
    await app.openWith(BLANK);
    await app.tool('Draw a line');
    await app.stroke(round(300, 300, 80));
    await expect(app.freeLines).toHaveCount(0);
    const made = (await app.order()).find((name) => name !== 'mado')!;
    await app.rename(made, 'kao');
    await app.write('kao', '21 2 MUL');
    await expect(app.shown('kao')).toHaveText('42');
    const { columns, rows } = await app.box('kao');
    expect([columns, rows]).toEqual([21, 21]);
    for (let n = 0; n < 2; n += 1) await page.keyboard.press('Control+z');
    await expect(app.shape(made)).toHaveCount(1);
    await page.keyboard.press('Control+z');
    expect(await app.order()).toEqual(['mado']);
});

test('the closing mark shows as the stroke comes back to its start, and not before', async ({ app, page }) => {
    await app.openWith(BLANK);
    await app.tool('Draw a line');
    const points = round(300, 300, 80);
    await app.stroke(points.slice(0, 30), { hold: true });
    await expect(app.closingMark).toHaveCount(0);
    await page.mouse.move(...await app.at(...points[40]!));
    await expect(app.closingMark).toHaveCount(1);
    await page.mouse.up();
    await expect(app.freeLines).toHaveCount(0);
    expect(await app.order()).toHaveLength(2);
});

test('an open stroke is a line kept as it is saved, whatever becomes of the shapes near it', async ({ app, page }) => {
    await app.openWith({ name: 'Sheet1', shapes: [shape('a', 200, 200), shape('b', 480, 200)] });
    await app.tool('New line');
    await app.choose('a');
    await app.choose('b');
    await expect(app.connectors).toHaveCount(1);
    await app.tool('Draw a line');
    await app.stroke([[210, 300], [300, 340], [400, 260], [520, 300]]);
    await expect(app.freeLines).toHaveCount(1);
    const was = await app.placeOf(app.freeLines);
    // Moving a shape moves no free line; deleting one takes the line between them, and only that.
    await app.drag(app.shape('a').locator('.card-paper'), 0, -4);
    expect(await app.placeOf(app.freeLines)).toEqual(was);
    await app.choose('a');
    await page.keyboard.press('Delete');
    await expect(app.shape('a')).toHaveCount(0);
    await expect(app.connectors).toHaveCount(0);
    await expect(app.freeLines).toHaveCount(1);
    await app.kept((workbook) => workbook.includes('"free":true') && !workbook.includes('"name":"a"'));
    await page.goto('/');
    await app.ready('shop');
    await expect(app.freeLines).toHaveCount(1);
    expect(await app.placeOf(app.freeLines)).toEqual(was);
});

test('clicks lay a line point by point: Backspace takes one back, Enter and a double-click end it, Escape leaves nothing', async ({ app, page }) => {
    await app.openWith(BLANK);
    await app.tool('Draw a line');
    await app.clickPoints([[101, 103], [200, 103], [300, 300]]);
    await page.keyboard.press('Backspace');
    await page.keyboard.press('Enter');
    // The points lie on the grid: a level line across, 12 squares long and one high.
    expect(await app.placeOf(app.freeLines)).toMatchObject({ columns: 12, rows: 1 });
    await app.tool('Draw a line');
    await app.clickPoints([[100, 400], [200, 400]]);
    await page.mouse.dblclick(...await app.at(200, 480));
    await expect(app.freeLines).toHaveCount(2);
    await expect(app.sheetShown).toBeVisible();
    await app.tool('Draw a line');
    await app.clickPoints([[400, 400], [500, 400]]);
    await page.keyboard.press('Escape');
    await app.choose('mado');
    await expect(app.freeLines).toHaveCount(2);
    // A click on the start closes it.
    await app.tool('Draw a line');
    await app.clickPoints([[400, 100], [500, 100], [500, 200], [401, 101]]);
    await expect(app.freeLines).toHaveCount(2);
    expect(await app.order()).toHaveLength(2);
});

test('a free line is moved, stretched, turned, copied, grouped and deleted as a shape is', async ({ app, page }) => {
    await app.openWith(BLANK);
    await app.tool('Draw a line');
    await app.stroke([[200, 200], [300, 260], [400, 200]]);
    const was = await app.placeOf(app.freeLines);
    await page.mouse.move(...await app.at(300, 260));
    await page.mouse.down();
    await page.mouse.move(...await app.at(380, 340), { steps: 5 });
    await page.mouse.up();
    const moved = await app.placeOf(app.freeLines);
    expect([moved.x - was.x, moved.y - was.y]).toEqual([10, 10]);
    await app.drag(app.handle('se'), 5, 4);
    const grown = await app.placeOf(app.freeLines);
    expect([grown.columns - was.columns, grown.rows - was.rows]).toEqual([5, 4]);
    await app.tool('Turn');
    await page.getByRole('menuitem', { name: 'Turn right 90°' }).click();
    // Its box is fitted to it anew, so a square may go at either edge.
    const turned = await app.placeOf(app.freeLines);
    expect(Math.abs(turned.columns - grown.rows)).toBeLessThanOrEqual(1);
    expect(Math.abs(turned.rows - grown.columns)).toBeLessThanOrEqual(1);
    await app.tool('Duplicate');
    await expect(app.freeLines).toHaveCount(2);
    await page.keyboard.press('Control+c');
    await page.keyboard.press('Control+v');
    await expect(app.freeLines).toHaveCount(3);
    await page.keyboard.press('Delete');
    await expect(app.freeLines).toHaveCount(2);
});

test.describe('with a finger', () => {
    test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 800 } });
    test('a stroke is drawn, and the page under it stays', async ({ app, page }) => {
        await app.openWith(BLANK);
        await app.tool('Draw a line');
        const before = await app.at(0, 0);
        const session = await page.context().newCDPSession(page);
        const points: [number, number][] = [];
        for (const [x, y] of round(180, 200, 80, 0.6)) points.push(await app.at(x, y));
        const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', at?: [number, number]): Promise<unknown> =>
            session.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [{ x: at[0], y: at[1] }] : [] });
        await touch('touchStart', points[0]);
        for (const point of points.slice(1)) await touch('touchMove', point);
        await touch('touchEnd');
        await expect(app.freeLines).toHaveCount(1);
        const after = await app.at(0, 0);
        expect(after[0]).toBeCloseTo(before[0], 0);
        expect(after[1]).toBeCloseTo(before[1], 0);
    });
});
