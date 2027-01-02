// RB-VER-026-C (docs/quality/TRACEABILITY_MATRIX.md)
//
// Joining shapes by lines drawn by hand: an end near a shape held by it and
// following it, one further off left free, and such a line smoothed, moved
// off, copied and deleted with its shapes.

import { connector, expect, shape, test, type App } from './app';

const TWO = { name: 'Sheet1', shapes: [shape('hidari', 200, 200, '2'), shape('migi', 480, 360, 'hidari 3 MUL')] };
/** A line from `hidari`'s right side to the top of `migi`, held straight, as a diagram's are. */
const join = async (app: App): Promise<void> => {
    await app.startDrawing();
    await app.page.keyboard.down('Shift');
    await app.stroke([[328, 224], [440, 224], [544, 224], [544, 300], [544, 360]]);
    await app.page.keyboard.up('Shift');
    await app.stopDrawing();
    expect(await app.lineEnds()).toEqual([[[328, 224], [544, 360]]]);
};

test('a line drawn from shape to shape follows both, as they are dragged and after, and one undo brings it back', async ({ app, page }) => {
    await app.openWith(TWO);
    await join(app);
    const box = (await app.shape('migi').boundingBox())!;
    await page.mouse.move(box.x + 20, box.y + 20);
    await page.mouse.down();
    await page.mouse.move(...await app.at(480 + 80 + 20, 360 + 40 + 20), { steps: 6 });
    const during = (await app.lineEnds())[0]!;
    expect(during[0]).toEqual([328, 224]);
    await page.mouse.up();
    const migi = await app.box('migi');
    expect((await app.lineEnds())[0]).toEqual([[328, 224], [migi.x * 8 + 64, migi.y * 8]]);
    expect(during[1]).toEqual([migi.x * 8 + 64, migi.y * 8]);
    await page.keyboard.press('Control+z');
    expect((await app.lineEnds())[0]).toEqual([[328, 224], [544, 360]]);
    await app.kept((workbook) => workbook.includes('"shape":"hidari"') && workbook.includes('"shape":"migi"'));
    await page.goto('/');
    await app.ready('shop');
    await app.drag(app.shape('hidari').locator('.card-paper'), 0, 5);
    expect((await app.lineEnds())[0]![0]).toEqual([328, 264]);
});

test('an end near a shape is marked and held by its outline; one drawn further off is free', async ({ app, page }) => {
    await app.openWith(TWO);
    await app.startDrawing();
    await app.stroke([[345, 226], [400, 300], [440, 372], [473, 381]], { hold: true });
    await expect(app.joinMarks).toHaveCount(1);
    await page.mouse.up();
    await app.stopDrawing();
    expect((await app.lineEnds())[0]).toEqual([[345, 226], [480, 381]]);
    await app.drag(app.shape('hidari').locator('.card-paper'), 0, -5);
    expect((await app.lineEnds())[0]).toEqual([[345, 226], [480, 381]]);
});

test('such a line is smoothed until it is straight, and given back', async ({ app, page }) => {
    await app.openWith(TWO);
    await join(app);
    const length = (): Promise<number> => app.freeLines.locator('.card-hit').evaluate((path) => (path as SVGPathElement).getTotalLength());
    const drawn = await length();
    await app.tool('Smoothing');
    await page.getByRole('button', { name: '64', exact: true }).click();
    const bent = await length();
    expect(bent).toBeLessThan(drawn - 20);
    await page.getByRole('button', { name: 'Straight', exact: true }).click();
    expect(await length()).toBeCloseTo(Math.hypot(216, 136), 0);
    await page.getByRole('button', { name: 'None', exact: true }).click();
    expect(await length()).toBeCloseTo(drawn, 3);
});

test('moved by itself it is let go of; copied and deleted with both its shapes, it goes with them', async ({ app, page }) => {
    await app.openWith(TWO);
    await join(app);
    await app.choose('hidari');
    await app.choose('migi', 'Control');
    await page.keyboard.press('Control+d');
    await expect(app.freeLines).toHaveCount(2);
    await page.keyboard.press('Delete');
    await expect(app.freeLines).toHaveCount(1);
    await page.mouse.move(...await app.at(440, 224));
    await page.mouse.down();
    await page.mouse.move(...await app.at(480, 144), { steps: 5 });
    await page.mouse.up();
    const moved = await app.lineEnds();
    expect(moved[0]).toEqual([[368, 144], [584, 280]]);
    await app.choose('hidari');
    await page.keyboard.press('Delete');
    expect(await app.lineEnds()).toEqual(moved);
});

test('a line between shapes in an older workbook still opens and follows them, and none is made anew', async ({ app }) => {
    await app.openWith({ name: 'Sheet1', shapes: [...TWO.shapes, connector('hidari', 'migi')] });
    await expect(app.connectors).toHaveCount(1);
    const was = await app.placeOf(app.connectors);
    await app.drag(app.shape('migi').locator('.card-paper'), 5, 5);
    expect(await app.placeOf(app.connectors)).not.toEqual(was);
    await app.tool('Show names');
    for (const gone of ['New line', '1 corner', '3 corners', '4 corners']) await expect(app.toolButton(gone)).toHaveCount(0);
});
