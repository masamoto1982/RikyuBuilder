// RB-VER-019-B (docs/quality/TRACEABILITY_MATRIX.md)
//
// Turning the sheets: those standing high as the pages of a book, and those
// lying wide, as a new one does, one at a time as if there were no pages.

import { expect, shape, test } from './app';

const page1 = { name: 'hyoushi', shapes: [shape('ichi', 80, 80, '3')] };
const page2 = { name: 'hidari', shapes: [shape('ni', 80, 80, 'hyoushi.ichi 2 MUL')] };
const page3 = { name: 'migi', shapes: [shape('san', 80, 80, 'hyoushi.ichi 3 MUL')] };
const high = { high: true };

test('sheets lying wide are turned one at a time, with nothing beside them', async ({ app }) => {
    await app.openWith(page1, page2, page3);
    await expect(app.sheetsInSight).toHaveText('1/3');
    await expect(app.sheetsBeside).toHaveCount(0);
    await app.turn('Next sheet');
    await expect(app.sheetsInSight).toHaveText('2/3');
    await expect(app.sheetsBeside).toHaveCount(0);
});

test('sheets standing high are turned half a sheet at a time', async ({ app, page }) => {
    await app.openWith({ ...page1, ...high }, { ...page2, ...high }, { ...page3, ...high });
    for (const place of ['1/3', '1–2/3', '2/3', '2–3/3']) {
        await expect(app.sheetsInSight).toHaveText(place);
        await app.turn('Next sheet');
    }
    await expect(app.sheetsInSight).toHaveText('3/3');
    await page.keyboard.press('Control+PageUp');
    await expect(app.sheetsInSight).toHaveText('2–3/3');
});

test('a shape on the sheet beside is worked out, and moved by one drag with neither sheet moving', async ({ app }) => {
    await app.openWith({ ...page1, ...high }, { ...page2, ...high });
    await app.turn('Next sheet');
    await expect(app.sheetShown).toHaveText('hyoushi');
    await expect(app.shown('ni')).toHaveText('6');
    await app.drag(app.shape('ni').locator('.card-paper'), 6, 4);
    await expect(app.sheetShown).toHaveText('hidari');
    await expect(app.sheetsInSight).toHaveText('1–2/2');
    expect(await app.box('ni')).toMatchObject({ x: 16, y: 14 });
});

test('a workbook of sheets lying wide is not offered a side to bind on', async ({ app }) => {
    await app.openWith(page1, page2);
    await app.tool('Show names');
    await expect(app.panel.getByRole('button', { name: 'Bind on the right' })).toHaveCount(0);
});

test('bound on the right, the sheets run to the left, and the workbook keeps it', async ({ app }) => {
    await app.openWith({ ...page1, ...high }, { ...page2, ...high });
    await app.tool('Bind on the right');
    const beside = (await app.sheetsBeside.boundingBox())!;
    const own = (await app.shape('ichi').locator('xpath=ancestor::section').boundingBox())!;
    expect(beside.x).toBeLessThan(own.x);
    await app.kept((workbook) => workbook.includes('"rightBound":true'));
});
