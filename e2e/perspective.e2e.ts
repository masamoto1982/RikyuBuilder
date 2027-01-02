// RB-VER-025-B (docs/quality/TRACEABILITY_MATRIX.md)
//
// Vanishing points on the screen: given to a shape, dragged off the sheet and
// out of sight, moved with the frame and not within it, on one horizon; edge
// lines; the lines all alike faint, and the shapes but the one chosen blurred
// for them; the layers shown and hidden; undone, kept, and never printed.

import { expect, shape, test, type App } from './app';

const SHEET = { name: 'Sheet1', shapes: [shape('koma', 168, 128, undefined, { rows: 60, columns: 96, children: [shape('hako', 400, 320, undefined, { rows: 12, columns: 20 })] })] };
/** Presses the frame's edge room, where nothing in it lies. */
const chooseFrame = async (app: App): Promise<void> => { await app.page.mouse.click(...await app.at(200, 560)); };

test('two vanishing points lie off the sheet, are dragged out of sight and back, and are undone and kept', async ({ app, page }) => {
    await app.openWith(SHEET);
    await chooseFrame(app);
    const bare = await app.ink('koma', [5, 5, 30, 40]);
    await app.perspective('2 vanishing points');
    await expect(app.vanishingPoints).toHaveCount(2);
    // Drawn on the shape, where nothing else is, chosen or not.
    expect(await app.ink('koma', [5, 5, 30, 40])).toBeGreaterThan(bare + 0.1);
    await page.mouse.click(...await app.at(60, 60));
    await expect(app.vanishingPoints).toHaveCount(0);
    expect(await app.ink('koma', [5, 5, 30, 40])).toBeGreaterThan(bare + 0.1);
    await chooseFrame(app);
    const [left, level] = await app.pointAt(app.vanishingPoints.first());
    expect(left).toBeLessThan(0);

    // Dragged to the canvas's edge and past it, a mark there says how far off it is.
    await app.dragPoint(app.vanishingPoints.first(), -400, 0);
    await expect(app.vanishingPoints.first()).toHaveClass(/is-off/);
    await expect(app.vanishingPoints.first()).toContainText('squares off');
    await app.dragPoint(app.vanishingPoints.first(), 380, 0);
    await expect(app.vanishingPoints.first()).not.toHaveClass(/is-off/);
    await page.keyboard.press('Control+z');
    await page.keyboard.press('Control+z');
    await chooseFrame(app);
    expect(await app.pointAt(app.vanishingPoints.first())).toEqual([left, level]);

    // Up or down it takes the horizon, the other point with it; held by Shift, it only slides along.
    await app.dragPoint(app.vanishingPoints.first(), 20, 40);
    const [, lower] = await app.pointAt(app.vanishingPoints.first());
    expect(lower).toBeGreaterThan(level);
    expect((await app.pointAt(app.vanishingPoints.nth(1)))[1]).toBe(lower);
    await app.dragPoint(app.vanishingPoints.first(), 20, 60, 'Shift');
    expect((await app.pointAt(app.vanishingPoints.first()))[1]).toBe(lower);

    const at = await app.pointAt(app.vanishingPoints.first());
    await app.kept((book) => book.includes('"perspective"'));
    expect(await app.printedPerspective()).toBe(0);
    await page.reload();
    await app.ready('shop');
    await chooseFrame(app);
    expect(await app.pointAt(app.vanishingPoints.first())).toEqual(at);
});

test('the points go with the frame, not with a thing moved in it, which shares its horizon', async ({ app, page }) => {
    await app.openWith(SHEET);
    await chooseFrame(app);
    await app.perspective('1 vanishing point');
    const frame = await app.pointAt(app.vanishingPoints);
    // A thing in the frame with no points of its own is drawn to the frame's.
    await app.choose('hako');
    expect(await app.pointAt(app.vanishingPoints)).toEqual(frame);
    await app.perspective('2 vanishing points');
    await expect(app.vanishingPoints).toHaveCount(2);
    const own = await app.pointAt(app.vanishingPoints.first());
    expect(own[1]).toBe(frame[1]);
    await app.drag(app.shape('hako').locator('.card-paper'), -5, 4);
    expect(await app.pointAt(app.vanishingPoints.first())).toEqual(own);

    // The frame, moved by its edge room and stretched from its corner.
    await chooseFrame(app);
    const [x, y] = await app.at(200, 560);
    const [toX, toY] = await app.at(200 - 16, 560 - 24);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(toX, toY, { steps: 4 });
    await page.mouse.up();
    expect(await app.pointAt(app.vanishingPoints)).toEqual([frame[0] - 16, frame[1] - 24]);
    await app.drag(app.handle('nw'), -3, -2);
    expect(await app.pointAt(app.vanishingPoints)).toEqual([frame[0] - 16, frame[1] - 24]);
    await app.choose('hako');
    expect(await app.pointAt(app.vanishingPoints.first())).toEqual([own[0] - 16, own[1] - 24]);
});

test('two edge lines give the point they meet in, and only the ends take a press', async ({ app }) => {
    await app.openWith(SHEET);
    await chooseFrame(app);
    await app.perspective('From two edge lines');
    await expect(app.edgeEnds).toHaveCount(4);
    await expect(app.perspectiveLines).toHaveCount(9);
    await app.perspective('16 parts');
    await expect(app.perspectiveLines).toHaveCount(17);
    const before = await app.pointAt(app.edgeEnds.nth(1));
    await app.dragPoint(app.edgeEnds.nth(1), 0, -30);
    const after = await app.pointAt(app.edgeEnds.nth(1));
    expect(after[0]).toBe(before[0]);
    expect(after[1]).toBeLessThan(before[1]);
    // The lines lie over the thing in the frame, and a press goes through them to it.
    await app.choose('hako');
    await expect(app.nameBox).toHaveValue('hako');
    await chooseFrame(app);
    await app.perspective('None');
    await expect(app.perspectiveLines).toHaveCount(0);
});

test('its lines are faint alike in the shape and out of it, and the other shapes blur', async ({ app, page }) => {
    const [koma] = SHEET.shapes;
    await app.openWith({ name: 'Sheet1', shapes: [
        { ...koma!, children: [shape('hako', 400, 320, undefined, { rows: 12, columns: 20 }), shape('mado', 640, 320)] },
        shape('soto', 168, 660, '2'), shape('yomi', 400, 660, 'soto 1 +')
    ] });
    // With no perspective, only what is not connected blurs.
    await app.choose('hako');
    expect(await app.blurred()).toEqual([]);
    await chooseFrame(app);
    await app.perspective('2 vanishing points');
    await expect.poll(() => app.blurred()).toEqual(['soto', 'yomi']);
    const strengths = await app.perspectiveStrengths();
    expect(strengths).toHaveLength(1);
    expect(strengths[0]).toBeLessThan(0.3);
    await app.choose('hako');
    await expect.poll(() => app.blurred()).toEqual(['koma', 'mado', 'soto', 'yomi']);
    // A shape drawn in no perspective is as before: what it is connected with stays sharp.
    await app.choose('soto');
    await expect.poll(() => app.blurred()).toEqual(['koma', 'hako', 'mado']);

    // Drawn with the frame chosen, the lines stay by it and what is drawn stays sharp.
    await chooseFrame(app);
    await app.startDrawing();
    await expect(app.vanishingPoints).toHaveCount(0);
    await expect.poll(() => app.blurred()).toEqual(['soto', 'yomi']);
    await app.stroke([[300, 300], [500, 340]]);
    await app.stopDrawing();
    await expect(app.freeLines).toHaveCount(1);
    await expect.poll(() => app.blurred()).toEqual([]);
    await chooseFrame(app);
    await expect.poll(() => app.blurred()).toEqual(['soto', 'yomi']);
    await app.choose('hako');
    await expect.poll(() => app.blurred()).toEqual(['koma', 'mado', 'soto', 'yomi', 'line']);
    await chooseFrame(app);
    await app.tool('Show perspective');
    await expect.poll(() => app.blurred()).toEqual([]);
    await page.keyboard.press('Escape');
});

test('the layers are shown and hidden, and a line is drawn with the perspective in sight', async ({ app, page }) => {
    await app.openWith(SHEET);
    await chooseFrame(app);
    await app.perspective('3 vanishing points');
    await app.tool('Show shapes');
    await expect(app.shape('koma')).toBeHidden();
    await expect(app.perspectiveLines).not.toHaveCount(0);
    await app.tool('Show shapes');
    await expect(app.shape('koma')).toBeVisible();
    // Hidden, they can be shown again even with the perspective taken away.
    await app.tool('Show shapes');
    await page.keyboard.press('Control+z');
    await expect(app.perspectiveLines).toHaveCount(0);
    await app.tool('Show shapes');
    await expect(app.shape('koma')).toBeVisible();
    await page.keyboard.press('Control+y');

    // Nothing chosen, the lines stay and the points go, so none is in the pen's way.
    await app.startDrawing();
    await expect(app.vanishingPoints).toHaveCount(0);
    await expect(app.perspectiveLines).not.toHaveCount(0);
    await app.stroke([[300, 300], [500, 340]]);
    await expect(app.freeLines).toHaveCount(1);

    await app.tool('Show perspective');
    await expect(app.perspectiveLines).toHaveCount(0);
    await app.kept((book) => book.includes('"showPerspective":false'));
    await page.reload();
    await app.ready('shop');
    await expect(app.perspectiveLines).toHaveCount(0);
    await app.tool('Show perspective');
    await expect(app.perspectiveLines).not.toHaveCount(0);

    // In the ops mode the workbook shows none of it.
    await app.tool('Ops mode');
    await expect(app.perspectiveLines).toHaveCount(0);
});

test('what is of the paper is set on the backs: the sheet\'s underlay, and a shape\'s perspective', async ({ app, page }) => {
    await app.openWith(SHEET);
    await chooseFrame(app);
    await app.tool('Turn over');
    await app.backChoice('2 vanishing points').click();
    await expect(app.backChoice('2 vanishing points')).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Escape');
    await expect(app.sheetBack).toHaveCount(0);
    await expect(app.perspectiveLines).not.toHaveCount(0);
    await app.tool('Turn sheet over');
    await expect(app.backChoice('Show perspective')).toHaveAttribute('aria-pressed', 'true');
    await app.backChoice('Show perspective').click();
    await app.backChoice('Show grid').click();
    await expect(app.backChoice('Show grid')).toHaveAttribute('aria-pressed', 'true');
    await app.sheetBack.click();
    await expect(app.sheetBack).toHaveCount(0);
    await expect(app.perspectiveLines).toHaveCount(0);
});
