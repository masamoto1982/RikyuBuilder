// RB-VER-020-B (docs/quality/TRACEABILITY_MATRIX.md)
//
// Presenting: the sheets alone on the screen, turned as slides or as a book
// opens, used and not changed.

import { expect, shape, test, type SheetOf } from './app';

const sheets = (high: boolean): { name: string; high: boolean; shapes: ReturnType<typeof shape>[] }[] =>
    ['hyoushi', 'migi', 'hidari'].map((name, index) => ({ name, high, shapes: [shape(`kazu${index + 1}`, 80, 80, `${index + 1}`)] }));

test('sheets standing high are presented as a book opens, and Escape goes back to making them', async ({ app, page }) => {
    await app.openWith(...sheets(true));
    await app.tool('Present');
    await expect(app.panel).toBeHidden();
    await expect(app.sheetsInSight).toHaveText('1/3');
    // What comes next is not seen before it is turned to.
    await expect(app.sheetsBeside).toHaveCount(0);
    await page.keyboard.press('ArrowRight');
    await expect(app.sheetsInSight).toHaveText('2–3/3');
    await expect(app.sheetsBeside).toHaveCount(1);
    // Nothing past the last, and none is added.
    await page.keyboard.press('ArrowRight');
    await expect(app.sheetsInSight).toHaveText('2–3/3');
    await page.keyboard.press('Escape');
    await expect(app.panel).toBeVisible();
    await expect(page.getByRole('button', { name: 'Dev mode' })).toBeVisible();
});

test('sheets lying wide are presented one at a time, and no shape of theirs moves', async ({ app, page }) => {
    await app.openWith(...sheets(false));
    await app.tool('Present');
    await app.drag(app.shape('kazu1').locator('.card-paper'), 10, 10);
    expect(await app.box('kazu1')).toMatchObject({ x: 10, y: 10 });
    await page.keyboard.press('PageDown');
    await expect(app.sheetsInSight).toHaveText('2/3');
    await expect(app.sheetsBeside).toHaveCount(0);
});

test('each screen is shown the sheets for it, and turning it keeps the place', async ({ app, page }) => {
    // Not the whole screen, which a test cannot turn.
    await page.addInitScript(() => { Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }); });
    const sheet = (name: string, presentOn: SheetOf['presentOn']): SheetOf => ({ name, high: true, presentOn, shapes: [shape(`${name}no`, 80, 80, '1')] });
    await app.openWith(sheet('genkou', 'never'), sheet('hon1', 'wide'), sheet('hon2', 'wide'), sheet('hon3', 'wide'), sheet('tate1', 'high'), sheet('tate2', 'high'));
    await app.tool('Present');
    await expect(app.sheetShown).toHaveText('hon1');
    await expect(app.sheetsInSight).toHaveText('1/3');
    await page.keyboard.press('PageDown');
    await expect(app.sheetsInSight).toHaveText('2–3/3');
    await page.setViewportSize({ width: 800, height: 1100 });
    await expect(app.sheetsInSight).toHaveText('2/2');
    await expect(app.sheetShown).toHaveText('tate2');
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(app.sheetsInSight).toHaveText('2–3/3');
});

test('one workbook holds the pages for a computer and for a phone held either way, each shown its own', async ({ app, page }) => {
    await page.addInitScript(() => { Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }); });
    await page.setViewportSize({ width: 1400, height: 1000 });
    const sheet = (name: string, high: boolean, presentOn: SheetOf['presentOn'], presentSize: SheetOf['presentSize']): SheetOf => ({ name, high, presentOn, presentSize, shapes: [shape(`${name}no`, 80, 80, '1')] });
    await app.openWith(
        ...['hon1', 'hon2', 'hon3'].map((name) => sheet(name, true, 'wide', 'large')),
        ...['tate1', 'tate2'].map((name) => sheet(name, true, 'high', 'small')),
        ...['yoko1', 'yoko2', 'yoko3', 'yoko4'].map((name) => sheet(name, false, 'wide', 'small'))
    );
    await app.tool('Present');
    await expect(app.sheetShown).toHaveText('hon1');
    await expect(app.sheetsInSight).toHaveText('1/3');
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(app.sheetShown).toHaveText(/tate1$/u);
    await expect(app.sheetsInSight).toHaveText('1/2');
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(app.sheetShown).toHaveText(/yoko1$/u);
    await expect(app.sheetsInSight).toHaveText('1/4');
    // Made larger and not turned, it shows those for its size, as far through.
    for (let n = 0; n < 3; n += 1) await page.keyboard.press('PageDown');
    await expect(app.sheetsInSight).toHaveText('4/4');
    await page.setViewportSize({ width: 1400, height: 1000 });
    await expect(app.sheetsInSight).toHaveText('2–3/3');
});

test('the size of screen a sheet is for is chosen on its back, and the workbook keeps it', async ({ app, page }) => {
    await app.openWith(...sheets(false));
    await app.tool('Turn sheet over');
    const sizes = page.getByRole('group', { name: 'Screen size' });
    await expect(sizes.getByRole('button', { name: 'Any size' })).toHaveAttribute('aria-pressed', 'true');
    await sizes.getByRole('button', { name: 'Small' }).click();
    await expect(sizes.getByRole('button', { name: 'Small' })).toHaveAttribute('aria-pressed', 'true');
    await app.kept((workbook) => workbook.includes('"presentSize":"small"'));
    await page.getByRole('button', { name: 'Turn back over' }).click();
    await app.tool('Present');
    await expect(app.sheetShown).toHaveText('migi');
    await expect(app.sheetsInSight).toHaveText('1/2');
});

test('a sheet kept from being presented on its back is left out, and the workbook keeps it', async ({ app, page }) => {
    await app.openWith(...sheets(false));
    await app.tool('Turn sheet over');
    await page.getByRole('group', { name: 'Present on' }).getByRole('button', { name: 'Never' }).click();
    await expect(page.getByRole('group', { name: 'Present on' }).getByRole('button', { name: 'Never' })).toHaveAttribute('aria-pressed', 'true');
    await app.kept((workbook) => workbook.includes('"presentOn":"never"'));
    await page.getByRole('button', { name: 'Turn back over' }).click();
    await app.tool('Present');
    await expect(app.sheetShown).toHaveText('migi');
    await expect(app.sheetsInSight).toHaveText('1/2');
});

/** Five sheets standing high, each covered by a shape, as a manga's pages are. */
const manga = ['a', 'i', 'u', 'e', 'o'].map((name, index): SheetOf => ({ name: `peji${name}`, high: true, shapes: [shape(`koma${index + 1}`, 8, 8, `${index + 1}`, { columns: 96, rows: 136 })] }));

test('the arrows down and up and Space turn on and back, whichever side the book is bound on', async ({ app, page }) => {
    await app.openWith(...manga);
    await app.tool('Bind on the right');
    await app.tool('Present');
    const places: [string, string][] = [
        ['ArrowDown', '2–3/5'], ['Space', '4–5/5'], ['Space', '4–5/5'], ['Shift+Space', '2–3/5'], ['ArrowUp', '1/5'],
        // Across, toward the side the book runs to, as before.
        ['ArrowLeft', '2–3/5'], ['ArrowRight', '1/5']
    ];
    for (const [key, place] of places) {
        await page.keyboard.press(key);
        await expect(app.sheetsInSight).toHaveText(place);
    }
    // After a button is pressed by the pointer, the keys still turn.
    await app.turn('Next sheet');
    await page.keyboard.press('Shift+Space');
    await expect(app.sheetsInSight).toHaveText('1/5');
});

test('a page drawn larger is moved first, and turned by the movement after it came to its edge', async ({ app, page }) => {
    await app.openWith(...manga);
    await app.tool('Present');
    await page.keyboard.down('Control');
    await app.wheel(-300);
    await page.keyboard.up('Control');
    await expect.poll(() => app.canvas.evaluate((each) => each.scrollHeight - each.clientHeight)).toBeGreaterThan(300);
    await app.canvas.evaluate((each) => { each.scrollTop = each.scrollHeight - each.clientHeight - 60; });
    await app.wheel(200, 400);
    await page.waitForTimeout(300);
    await expect(app.sheetsInSight).toHaveText('1/5');
    await app.wheel(120);
    await expect(app.sheetsInSight).toHaveText('2–3/5');
});

test.describe('on a phone', () => {
    test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

    for (const bound of ['left', 'right']) {
        test(`a book bound on the ${bound} is read through by swiping up alone`, async ({ app, page }) => {
            await page.addInitScript(() => { Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }); });
            await app.openWith(...manga);
            if (bound === 'right') await app.tool('Bind on the right');
            await app.tool('Present');
            for (let place = 1; place <= 5; place += 1) {
                await expect(app.sheetsInSight).toHaveText(`${place}/5`);
                await app.swipe(0, -300);
            }
            await expect(app.sheetsInSight).toHaveText('5/5');
            await app.swipe(0, 300);
            await expect(app.sheetsInSight).toHaveText('4/5');
        });
    }

    test('a page drawn larger is moved by a finger on a shape, and not turned till it is at its edge', async ({ app, page }) => {
        await page.addInitScript(() => { Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }); });
        await app.openWith(...manga);
        await app.tool('Present');
        await page.keyboard.down('Control');
        await app.wheel(-400);
        await page.keyboard.up('Control');
        await app.canvas.evaluate((each) => { each.scrollTop = 20; });
        await app.swipe(0, -300);
        await expect.poll(() => app.canvas.evaluate((each) => each.scrollTop)).toBeGreaterThan(100);
        await expect(app.sheetsInSight).toHaveText('1/5');
        await app.canvas.evaluate((each) => { each.scrollTop = each.scrollHeight; });
        await app.swipe(0, -300);
        await expect(app.sheetsInSight).toHaveText('2/5');
    });
});
