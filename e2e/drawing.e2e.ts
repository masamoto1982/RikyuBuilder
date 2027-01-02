// RB-VER-021-B (docs/quality/TRACEABILITY_MATRIX.md)
//
// Drawing lines by hand: a stroke closed into a shape or left open as a free
// line, by a drag, by clicks and by a finger; and a free line kept, moved,
// stretched and copied by itself, apart from the lines between shapes.

import { connector, expect, shape, test } from './app';

const BLANK = { name: 'Sheet1', shapes: [shape('mado', 800, 560)] };
/** Points round a circle, in the page's pixels, from its top to `part` of the way round. */
const round = (cx: number, cy: number, r: number, part = 1): [number, number][] =>
    Array.from({ length: 41 }, (_, i) => [cx + r * Math.sin((2 * Math.PI * part * i) / 40), cy - r * Math.cos((2 * Math.PI * part * i) / 40)]);

test('a stroke drawn round is a shape, which takes a formula and a name, and one undo takes it back', async ({ app, page }) => {
    await app.openWith(BLANK);
    await app.drawLine(round(300, 300, 80));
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
    await app.startDrawing();
    const points = round(300, 300, 80);
    await app.stroke(points.slice(0, 30), { hold: true });
    await expect(app.closingMark).toHaveCount(0);
    await page.mouse.move(...await app.at(...points[40]!));
    await expect(app.closingMark).toHaveCount(1);
    await page.mouse.up();
    await expect(app.freeLines).toHaveCount(0);
    expect(await app.order()).toHaveLength(2);
});

test('an open stroke that no shape holds is a line kept as it is saved; a line between shapes from before is still theirs', async ({ app, page }) => {
    await app.openWith({ name: 'Sheet1', shapes: [shape('a', 200, 200), shape('b', 480, 200), connector('a', 'b')] });
    await expect(app.connectors).toHaveCount(1);
    await app.drawLine([[210, 300], [300, 340], [400, 280], [520, 300]]);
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
    await app.startDrawing();
    await app.clickPoints([[101, 103], [200, 103], [300, 300]]);
    await page.keyboard.press('Backspace');
    await page.keyboard.press('Enter');
    // The points lie on the grid: a level line across, 12 squares long and one high.
    expect(await app.placeOf(app.freeLines)).toMatchObject({ columns: 12, rows: 1 });
    await app.clickPoints([[100, 400], [200, 400]]);
    await page.mouse.dblclick(...await app.at(200, 480));
    await expect(app.freeLines).toHaveCount(2);
    await expect(app.sheetShown).toBeVisible();
    await app.clickPoints([[400, 400], [500, 400]]);
    await page.keyboard.press('Escape');
    await app.stopDrawing();
    await app.choose('mado');
    await expect(app.freeLines).toHaveCount(2);
    // A click on the start closes it.
    await app.startDrawing();
    await app.clickPoints([[400, 100], [500, 100], [500, 200], [401, 101]]);
    await expect(app.freeLines).toHaveCount(2);
    expect(await app.order()).toHaveLength(2);
});

test('a free line is moved, stretched, turned, copied, grouped and deleted as a shape is', async ({ app, page }) => {
    await app.openWith(BLANK);
    await app.drawLine([[200, 200], [300, 260], [400, 200]]);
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
    await page.keyboard.press('Control+d');
    await expect(app.freeLines).toHaveCount(2);
    await page.keyboard.press('Control+c');
    await page.keyboard.press('Control+v');
    await expect(app.freeLines).toHaveCount(3);
    await page.keyboard.press('Delete');
    await expect(app.freeLines).toHaveCount(2);
});

test('while drawing, line after line is drawn, over a shape too; stopped, a drag moves it again', async ({ app, page }) => {
    await app.openWith({ name: 'Sheet1', shapes: [shape('koma', 160, 160, undefined, { rows: 40, columns: 60 })] });
    const was = await app.box('koma');
    await app.drawButton.click();
    await expect(app.drawButton).toHaveAttribute('aria-pressed', 'true');
    await app.stroke([[200, 200], [300, 240], [400, 200]]);
    await app.stroke([[200, 300], [300, 340], [400, 300]]);
    await expect(app.freeLines).toHaveCount(2);
    expect(await app.box('koma')).toEqual(was);
    // What is drawn is chosen, so a key works on it.
    await page.keyboard.press('Delete');
    await expect(app.freeLines).toHaveCount(1);
    await app.clickPoints([[200, 400], [300, 400]]);
    await page.keyboard.press('Escape');
    await expect(app.drawButton).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Escape');
    await expect(app.drawButton).toHaveAttribute('aria-pressed', 'false');
    await expect(app.freeLines).toHaveCount(1);
    await app.drag(app.shape('koma').locator('.card-paper'), 0, 2);
    expect((await app.box('koma')).y).toBe(was.y + 2);
});

test('a width chosen for the first line the pen draws is the next nine\'s too, until drawing stops', async ({ app, page }) => {
    await app.openWith(BLANK);
    await app.drawButton.click();
    const line = (n: number): Promise<void> => app.stroke([[100, 60 + n * 40], [200, 70 + n * 40], [300, 60 + n * 40]]);
    await line(0);
    await app.restyle('Line width', '3 px');
    for (let n = 1; n < 10; n += 1) await line(n);
    const black = 'oklch(0 0 0)';
    await expect.poll(() => app.lineLooks()).toEqual(Array<string>(10).fill(`${black} 3`));
    // Undo takes back what was drawn, and not what the pen draws with.
    await page.keyboard.press('Control+z');
    await expect(app.freeLines).toHaveCount(9);
    await line(9);
    await expect.poll(async () => (await app.lineLooks()).at(-1)).toBe(`${black} 3`);
    // Draw pressed again changes nothing; stopped and started again, it draws as at first.
    await app.drawButton.click();
    await line(10);
    await expect.poll(async () => (await app.lineLooks()).at(-1)).toBe(`${black} 3`);
    await app.selectButton.click();
    await app.drawButton.click();
    await line(11);
    await expect.poll(async () => (await app.lineLooks()).at(-1)).toBe(`${black} 1`);
});

test('Shift holds a stroke level, upright or at 45 degrees: a rectangle and a triangle in one stroke each', async ({ app, page }) => {
    await app.openWith(BLANK);
    await app.drawButton.click();
    const through = (corners: [number, number][]): [number, number][] => corners.flatMap((to, i) => (i === 0 ? [to]
        : Array.from({ length: 12 }, (_, k): [number, number] => [corners[i - 1]![0] + ((to[0] - corners[i - 1]![0]) * (k + 1)) / 12, corners[i - 1]![1] + ((to[1] - corners[i - 1]![1]) * (k + 1)) / 12])));
    await page.keyboard.down('Shift');
    await app.stroke(through([[203, 198], [402, 205], [399, 301], [197, 296], [202, 206]]));
    await page.keyboard.up('Shift');
    const names = async (): Promise<string[]> => (await app.order()).filter((name) => name !== 'mado');
    const [box] = await names();
    expect(await app.box(box!)).toMatchObject({ columns: 25, rows: 13 });
    // It is a rectangle like any other, with no outline of its own.
    await app.kept((workbook) => workbook.includes(`"name":"${box!}"`) && !workbook.includes('"path"'));
    await page.keyboard.down('Shift');
    await app.stroke(through([[500, 400], [700, 403], [601, 302], [506, 396]]));
    await page.keyboard.up('Shift');
    await expect(app.freeLines).toHaveCount(0);
    expect(await names()).toHaveLength(2);
    await app.kept((workbook) => workbook.includes('"path"'));
});

test('Select goes back to the start from whatever is under way: a line half drawn, shapes chosen, a sheet turned over', async ({ app, page }) => {
    await app.openWith(BLANK);
    const atStart = async (): Promise<void> => {
        await app.selectButton.click();
        await expect(app.selectButton).toHaveAttribute('aria-pressed', 'true');
        await expect(app.drawButton).toHaveAttribute('aria-pressed', 'false');
        await expect(app.chosen).toHaveCount(0);
    };
    const was = await app.box('mado');
    await app.drawButton.click();
    await expect(app.selectButton).toHaveAttribute('aria-pressed', 'false');
    await app.clickPoints([[200, 400], [300, 400]]);
    await atStart();
    // Nothing of the line is left, and a drag takes hold of a shape again.
    await app.drag(app.shape('mado').locator('.card-paper'), -2, 0);
    await expect(app.freeLines).toHaveCount(0);
    expect((await app.box('mado')).x).toBe(was.x - 2);
    await expect(app.chosen).toHaveCount(1);
    await atStart();
    await app.tool('Turn sheet over');
    await expect(app.sheetBack).toBeVisible();
    await atStart();
    await expect(app.sheetBack).toHaveCount(0);
    // The panel's brush shows the same two, pressed alike.
    await app.tool('Draw');
    await expect(app.drawButton).toHaveAttribute('aria-pressed', 'true');
    await expect(app.toolButton('Draw')).toHaveAttribute('aria-pressed', 'true');
    await app.tool('Select');
    await atStart();
    await page.keyboard.press('Escape');
    await atStart();
});

test('a stylus draws while Select is pressed, and a tap with it chooses', async ({ app, page }) => {
    await app.openWith({ name: 'Sheet1', shapes: [shape('koma', 160, 160, undefined, { rows: 40, columns: 60 })] });
    const session = await page.context().newCDPSession(page);
    const pen = async (type: 'mousePressed' | 'mouseMoved' | 'mouseReleased', x: number, y: number): Promise<void> => {
        const [px, py] = await app.at(x, y);
        await session.send('Input.dispatchMouseEvent', { type, x: px, y: py, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, pointerType: 'pen' });
    };
    await pen('mousePressed', 300, 300);
    await pen('mouseReleased', 300, 300);
    await expect(app.chosen).toHaveCount(1);
    await expect(app.freeLines).toHaveCount(0);
    await pen('mousePressed', 200, 200);
    for (let x = 220; x <= 400; x += 20) await pen('mouseMoved', x, 200 + (x % 40));
    await pen('mouseReleased', 400, 200);
    await expect(app.freeLines).toHaveCount(1);
    await expect(app.drawButton).toHaveAttribute('aria-pressed', 'false');
});

test.describe('with a finger', () => {
    test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 800 } });
    test('a stroke is drawn, and the page under it stays', async ({ app, page }) => {
        await app.openWith(BLANK);
        await app.startDrawing();
        const before = await app.at(0, 0);
        // Draw was pressed in the panel, under the canvas: the page comes back in sight.
        expect(before[1]).toBeGreaterThan(0);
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
