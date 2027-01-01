// RB-VER-019-B (docs/quality/TRACEABILITY_MATRIX.md)
//
// Turning the sheets: each opening under the one before, two sheets standing
// high that face each other side by side, and any other alone.

import { expect, shape, test, type SheetOf } from './app';

const page1 = { name: 'hyoushi', shapes: [shape('ichi', 80, 80, '3')] };
const page2 = { name: 'hidari', shapes: [shape('ni', 80, 80, 'hyoushi.ichi 2 MUL')] };
const page3 = { name: 'migi', shapes: [shape('san', 80, 80, 'hyoushi.ichi 3 MUL')] };
const high = { high: true };
const book = [page1, page2, page3].map((page) => ({ ...page, ...high }));
/** `count` sheets standing high, each with a shape of its number over the middle of it. */
const pages = (count: number): SheetOf[] =>
    Array.from({ length: count }, (_, index) => ({ name: `peji${index + 1}`, high: true, shapes: [shape(`kazu${index + 1}`, 8, 8, `${index + 1}`, { columns: 96, rows: 136 })] }));

test('sheets lying wide are turned one at a time, the one before above and the one after below', async ({ app }) => {
    await app.openWith(page1, page2, page3);
    await expect(app.sheetsInSight).toHaveText('1/3');
    await expect(app.sheetsBeside).toHaveCount(1);
    await app.turn('Next sheet');
    await expect(app.sheetsInSight).toHaveText('2/3');
    await expect(app.sheetsBeside).toHaveCount(2);
    const [own, ichi, san] = await Promise.all(['ni', 'ichi', 'san'].map(async (name) => (await app.sheetOf(name).boundingBox())!)) as [Box, Box, Box];
    expect([ichi.x, san.x]).toEqual([own.x, own.x]);
    expect(ichi.y + ichi.height).toBeLessThan(own.y);
    expect(san.y).toBeGreaterThan(own.y + own.height);
    // The next is seen to come: its top edge is in sight.
    const canvas = (await app.canvas.boundingBox())!;
    expect(san.y).toBeLessThan(canvas.y + canvas.height - 16);
});
type Box = { x: number; y: number; width: number; height: number };

test('sheets standing high are turned an opening at a time, as the bound book opens', async ({ app, page }) => {
    await app.openWith(...book);
    await expect(app.sheetsInSight).toHaveText('1/3');
    await app.turn('Next sheet');
    await expect(app.sheetsInSight).toHaveText('2–3/3');
    await page.keyboard.press('Control+PageUp');
    await expect(app.sheetsInSight).toHaveText('1/3');
});

test('a shape on the sheet beside is worked out, and moved by one drag with neither sheet moving', async ({ app }) => {
    await app.openWith(...book);
    await app.turn('Next sheet');
    await expect(app.sheetShown).toHaveText('hidari');
    await expect(app.shown('san')).toHaveText('9');
    await app.drag(app.shape('san').locator('.card-paper'), 6, 4);
    await expect(app.sheetShown).toHaveText('migi');
    await expect(app.sheetsInSight).toHaveText('2–3/3');
    expect(await app.box('san')).toMatchObject({ x: 16, y: 14 });
});

test('a press on the sheet below goes to it', async ({ app, page }) => {
    await app.openWith(page1, page2);
    const below = (await app.sheetsBeside.boundingBox())!;
    await page.mouse.click(below.x + below.width / 4, below.y + 6);
    await expect(app.sheetsInSight).toHaveText('2/2');
});

test('a workbook with no two sheets facing each other is not offered a side to bind on', async ({ app }) => {
    await app.openWith(page1, page2);
    await app.tool('Show names');
    await expect(app.panel.getByRole('button', { name: 'Bind on the right' })).toHaveCount(0);
});

test('bound on the right, the first of two facing sheets is at the right, the next ones still below, and the workbook keeps it', async ({ app }) => {
    await app.openWith(...pages(24));
    await app.turn('Next sheet');
    await app.tool('Bind on the right');
    await expect(app.sheetsInSight).toHaveText('2–3/24');
    const [second, third, fourth] = await Promise.all(['kazu2', 'kazu3', 'kazu4'].map(async (name) => (await app.sheetOf(name).boundingBox())!)) as [Box, Box, Box];
    expect(second.x).toBeGreaterThan(third.x);
    expect(second.y).toBe(third.y);
    expect(fourth.y).toBeGreaterThan(second.y + second.height);
    await app.kept((workbook) => workbook.includes('"rightBound":true'));
});

test('the wheel turns the sheets in the ops mode alone, one by one movement', async ({ app, page }) => {
    await app.openWith(...pages(7));
    await app.wheel(120);
    await page.waitForTimeout(300);
    await expect(app.sheetsInSight).toHaveText('1/7');
    await page.keyboard.press('Control+e');
    await app.wheel(120, 400, 900, 400, 120);
    await page.waitForTimeout(300);
    await expect(app.sheetsInSight).toHaveText('2–3/7');
    await app.wheel(120);
    await expect(app.sheetsInSight).toHaveText('4–5/7');
    await page.waitForTimeout(300);
    await app.wheel(-120);
    await expect(app.sheetsInSight).toHaveText('2–3/7');
});

test('a table under the pointer keeps the wheel, at its foot too', async ({ app, page }) => {
    const table = Array.from({ length: 60 }, (_, index) => [`gyou${index}`, `${index}`]);
    await app.openWith({ name: 'hyou', shapes: [shape('narabi', 80, 80, '', { columns: 110, rows: 70, cell: { kind: 'table', text: '', table } })] }, page2);
    await page.keyboard.press('Control+e');
    for (let time = 0; time < 2; time += 1) {
        await app.wheel(3000);
        await page.waitForTimeout(300);
        await expect(app.sheetsInSight).toHaveText('1/2');
    }
});

test.describe('on a touch screen', () => {
    test.use({ hasTouch: true });

    test('a swipe up and down turns in the ops mode, and only across in the dev mode', async ({ app, page }) => {
        await app.openWith(page1, page2, page3);
        await app.swipe(0, -300);
        await expect(app.sheetsInSight).toHaveText('1/3');
        await app.swipe(-300, 0);
        await expect(app.sheetsInSight).toHaveText('2/3');
        await page.keyboard.press('Control+e');
        await app.swipe(0, -300);
        await expect(app.sheetsInSight).toHaveText('3/3');
        await app.swipe(0, 300);
        await expect(app.sheetsInSight).toHaveText('2/3');
    });

    test('a slider keeps its drag, and a button swiped over is not pressed', async ({ app, page }) => {
        const slider = shape('kagen', 400, 200, '', { columns: 8, rows: 50, cell: { kind: 'slider', text: '' } });
        const button = shape('botan', 80, 200, '', { columns: 30, rows: 50, cell: { kind: 'button', text: 'osu' } });
        await app.openWith({ name: 'sousa', shapes: [slider, button] }, page2);
        await page.keyboard.press('Control+e');
        await app.swipe(0, -180, app.shape('kagen').locator('.card-range'));
        await expect(app.sheetsInSight).toHaveText('1/2');
        await app.swipe(0, -180, app.shape('botan').locator('.card-paper'));
        await expect(app.sheetsInSight).toHaveText('2/2');
    });

    test('a line drawn far across by a finger turns no sheet', async ({ app }) => {
        await app.openWith(page1, page2);
        await app.tool('Draw a line');
        await app.swipe(-300, 0);
        await expect(app.freeLines).toHaveCount(1);
        await expect(app.sheetsInSight).toHaveText('1/2');
    });
});
