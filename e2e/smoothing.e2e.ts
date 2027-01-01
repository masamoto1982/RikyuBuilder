// RB-VER-024-B (docs/quality/TRACEABILITY_MATRIX.md)
//
// Smoothing from the shape menu: a drawn shape made a circle and given back,
// each one change to undo; and shapes cut out of the one behind them.

import { expect, shape, test } from './app';

const jagged: [number, number][] = Array.from({ length: 41 }, (_, i) => {
    const reach = i === 40 || i % 2 === 0 ? 90 : 76;
    return [300 + reach * Math.sin((2 * Math.PI * i) / 40), 300 - reach * Math.cos((2 * Math.PI * i) / 40)];
});

test('a slider takes a drawn shape to a circle and back to the line as it was drawn', async ({ app, page }) => {
    await app.openWith({ name: 'Sheet1', shapes: [shape('mado', 800, 560)] });
    await app.tool('Draw a line');
    await app.stroke(jagged);
    const made = (await app.order()).find((name) => name !== 'mado')!;
    const drawn = await app.outlineOf(made);
    await app.tool('Smoothing');
    const slider = page.getByRole('slider', { name: 'Smoothing' });
    await slider.press('End');
    const circle = await app.outlineOf(made);
    expect(circle).not.toBe(drawn);
    await app.kept((workbook) => workbook.includes('"smooth":128'));
    await page.getByRole('button', { name: '16', exact: true }).click();
    const between = await app.outlineOf(made);
    expect([drawn, circle]).not.toContain(between);
    await page.getByRole('button', { name: 'None', exact: true }).click();
    expect(await app.outlineOf(made)).toBe(drawn);
    await page.keyboard.press('Escape');
    await page.keyboard.press('Control+z');
    expect(await app.outlineOf(made)).toBe(between);
});

test('the shapes in front are cut out of the one behind, which keeps its name', async ({ app, page }) => {
    await app.openWith({ name: 'Sheet1', shapes: [shape('waku', 200, 200, undefined, { rows: 20, columns: 20 }), shape('ana', 240, 240, undefined, { rows: 8, columns: 8, smooth: 128 })] });
    await app.choose('ana');
    await app.shape('waku').locator('.card-paper').click({ modifiers: ['Control'], position: { x: 12, y: 12 } });
    await app.tool('Cut from the back one');
    expect(await app.order()).toEqual(['waku']);
    await page.keyboard.press('Control+z');
    expect(await app.order()).toEqual(['waku', 'ana']);
});
