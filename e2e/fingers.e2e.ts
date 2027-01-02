// RB-VER-028-B (docs/quality/TRACEABILITY_MATRIX.md)
// A finger draws, scrolls or chooses, and two fingers take the paper.

import { expect, shape, test } from './app';

type At = readonly [number, number];
/** From `a` to `b` in `steps`. */
const line = (a: At, b: At, steps = 8): At[] => Array.from({ length: steps + 1 }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / steps, a[1] + ((b[1] - a[1]) * i) / steps] as const);
const SHEET = { name: 'kami', shapes: [shape('hako', 80, 80), shape('maru', 80, 240)] };

test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 800 } });

test('a line whose ends cross becomes a shape, what runs past cut off', async ({ app }) => {
    await app.openWith({ name: 'kami', shapes: [] });
    await app.startDrawing();
    const path: At[] = [];
    for (const [x, y] of [[200, 40], [220, 120], [210, 250], [160, 290], [100, 200], [60, 110], [140, 80], [320, 85]] as const) path.push(await app.at(x, y));
    await app.fingers(path);
    await expect(app.freeLines).toHaveCount(0);
    await expect(app.chosen).toHaveCount(1);
});

test('a finger over a shape not chosen scrolls; chosen by a tap, it is moved', async ({ app, page }) => {
    await app.openWith(SHEET);
    const was = await app.box('hako');
    const before = await app.at(0, 0);
    const over = await app.at(140, 100);
    await app.fingers(line(over, [over[0] - 60, over[1]]));
    expect(await app.box('hako')).toEqual(was);
    await expect(app.chosen).toHaveCount(0);
    expect((await app.at(0, 0))[0]).toBeLessThan(before[0] - 20);
    const on = await app.at(140, 100);
    await app.fingers([on]);
    await expect(app.chosen).toHaveCount(1);
    await page.waitForTimeout(50);
    await app.fingers(line(on, [on[0], on[1] + 40]));
    expect((await app.box('hako')).y).toBeGreaterThan(was.y);
});

test('while drawing, a tap chooses, two fingers move the paper, and their tap undoes', async ({ app }) => {
    await app.openWith(SHEET);
    await app.startDrawing();
    const on = await app.at(140, 100);
    await app.fingers([on]);
    await expect(app.chosen).toHaveCount(1);
    await app.fingers([await app.at(200, 400)]);
    await expect(app.chosen).toHaveCount(0);
    const before = await app.at(0, 0);
    await app.fingers(line([250, 400], [150, 400]), line([300, 400], [200, 400]));
    await expect(app.freeLines).toHaveCount(0);
    expect((await app.at(0, 0))[0]).toBeLessThan(before[0] - 40);
    const start = await app.at(150, 380);
    await app.fingers(line(start, [start[0] + 80, start[1] + 30]));
    await expect(app.freeLines).toHaveCount(1);
    await app.fingers([[150, 400]], [[250, 400]]);
    await expect(app.freeLines).toHaveCount(0);
    await app.fingers([[150, 400]], [[250, 400]], [[200, 300]]);
    await expect(app.freeLines).toHaveCount(1);
});

test('a pinch makes the chosen shape larger, and with none chosen the page', async ({ app }) => {
    await app.openWith(SHEET);
    const was = await app.box('hako');
    await app.fingers([await app.at(140, 100)]);
    await expect(app.chosen).toHaveCount(1);
    const size = (await app.sheetOf('hako').boundingBox())!.width;
    await app.fingers(line([180, 420], [130, 420]), line([230, 420], [280, 420]));
    expect((await app.box('hako')).columns).toBeGreaterThan(was.columns * 1.5);
    expect((await app.sheetOf('hako').boundingBox())!.width).toBeCloseTo(size, 0);
    await app.fingers([await app.at(40, 400)]);
    await expect(app.chosen).toHaveCount(0);
    const now = await app.box('hako');
    await app.fingers(line([180, 420], [150, 420]), line([230, 420], [260, 420]));
    expect((await app.sheetOf('hako').boundingBox())!.width).toBeGreaterThan(size * 1.2);
    expect(await app.box('hako')).toEqual(now);
});

test('a press held, then moved, chooses several, and taps add and take out', async ({ app, page }) => {
    await app.openWith({ name: 'kami', shapes: [shape('hako', 40, 40), shape('maru', 40, 120), shape('sumi', 40, 240)] });
    const [from, to] = [await app.at(20, 20), await app.at(220, 200)];
    const touch = await page.context().newCDPSession(page);
    const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', at?: At): Promise<unknown> => touch.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [{ x: at[0], y: at[1] }] : [] });
    await send('touchStart', from);
    await page.waitForTimeout(600);
    for (const at of line(from, to)) await send('touchMove', at);
    await send('touchEnd');
    await expect(app.chosen).toHaveCount(2);
    await app.fingers([await app.at(100, 260)]);
    await expect(app.chosen).toHaveCount(3);
    await page.waitForTimeout(600);
    await app.fingers([await app.at(100, 60)]);
    await expect(app.chosen).toHaveCount(2);
});

test('Draw pressed with a finger lays no note over the page', async ({ app, page }) => {
    await app.openWith(SHEET);
    await page.getByRole('button', { name: /^Turn over: brush/u }).tap();
    await page.getByRole('button', { name: /^Draw/u }).tap();
    await expect(app.selectButton).toBeVisible();
    await expect(app.toast).toBeEmpty();
});

test('no tooltip opens under a finger, no item of a menu looks chosen, and a toast is one line', async ({ app, page }) => {
    await app.openWith(SHEET);
    await expect(app.toast).not.toBeEmpty();
    expect((await app.toast.boundingBox())!.height).toBeLessThan(44);
    await app.toast.getByRole('button', { name: 'Whole note' }).tap();
    expect((await app.toast.boundingBox())!.height).toBeGreaterThan(44);
    const place = page.locator('.canvas-sheet-place');
    await place.tap();
    await expect(place).not.toHaveAttribute('title');
    await expect(place).toHaveAttribute('aria-description', /another sheet/u);
    await expect(page.getByRole('menu')).toBeFocused();
    await expect(page.locator('[role="menuitem"]:focus')).toHaveCount(0);
});

test.describe('on a tablet', () => {
    test.use({ viewport: { width: 1180, height: 820 }, isMobile: false });

    test('the same fingers do the same, and a hand on the screen disturbs no stylus', async ({ app, page }) => {
        await app.openWith(SHEET);
        const was = await app.box('hako');
        const on = await app.at(140, 100);
        await app.fingers(line(on, [on[0] + 60, on[1]]));
        expect(await app.box('hako')).toEqual(was);
        await app.fingers([on]);
        await expect(app.chosen).toHaveCount(1);
        await page.waitForTimeout(600);
        await app.fingers(line([700, 600], [650, 600]), line([760, 600], [810, 600]));
        expect((await app.box('hako')).columns).toBeGreaterThan(was.columns * 1.5);
        await app.fingers([[700, 500]], [[800, 500]]);
        expect(await app.box('hako')).toEqual(was);
        await app.fingers([await app.at(600, 600)]);
        await expect(app.chosen).toHaveCount(0);
        const size = (await app.sheetOf('hako').boundingBox())!.width;
        await app.fingers(line([700, 600], [640, 600]), line([760, 600], [820, 600]));
        const larger = (await app.sheetOf('hako').boundingBox())!;
        expect(larger.width).toBeGreaterThan(size * 2);
        // Two fingers move the page drawn larger, with Draw pressed too.
        await app.startDrawing();
        await app.fingers(line([800, 400], [700, 340]), line([860, 400], [760, 340]));
        const moved = (await app.sheetOf('hako').boundingBox())!;
        expect(moved.x).toBeLessThan(larger.x - 60);
        expect(moved.y).toBeLessThan(larger.y - 30);
        await expect(app.freeLines).toHaveCount(0);

        const session = await page.context().newCDPSession(page);
        const pen = (type: 'mousePressed' | 'mouseMoved' | 'mouseReleased', x: number, y: number): Promise<unknown> =>
            session.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, pointerType: 'pen' });
        await pen('mousePressed', 600, 500);
        for (let x = 620; x <= 700; x += 20) await pen('mouseMoved', x, 500 + (x % 40));
        await app.fingers(line([800, 700], [840, 740]), line([860, 700], [900, 740]));
        for (let x = 720; x <= 800; x += 20) await pen('mouseMoved', x, 500 + (x % 40));
        await pen('mouseReleased', 800, 500);
        await expect(app.freeLines).toHaveCount(1);
        expect((await app.sheetOf('hako').boundingBox())!.x).toBeCloseTo(moved.x, 0);
    });
});
