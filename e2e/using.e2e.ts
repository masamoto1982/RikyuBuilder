// RB-VER-016-C (docs/quality/TRACEABILITY_MATRIX.md)
//
// A workbook used as an app: its inputs worked, nothing of it moved; its
// sheets gone between, and each in the language it is written in.

import { expect, shape, test } from './app';

const input = (name: string, y: number, kind: string, text = ''): ReturnType<typeof shape> => ({ ...shape(name, 80, y), cell: { kind, text } });

test('the ops mode moves and deletes nothing, and values are still typed in', async ({ app, page }) => {
    await app.openWith({ name: 'Sheet1', shapes: [shape('kazu', 80, 80, '3'), shape('bai', 80, 160, 'kazu 2 MUL')] });
    await app.startUsing();
    await expect(app.panel).toBeHidden();
    await app.drag(app.shape('kazu'), 20, 4);
    expect(await app.box('kazu')).toMatchObject({ x: 10, y: 10 });
    await app.choose('bai');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Delete');
    expect(await app.box('bai')).toMatchObject({ x: 10, y: 20 });
    await expect(app.shown('bai')).toHaveText('6');
    await app.choose('kazu');
    await page.keyboard.type('5');
    await page.keyboard.press('Enter');
    await expect(app.shown('bai')).toHaveText('10');
    await page.keyboard.press('Control+e');
    await expect(app.panel).toBeVisible();
});

test('the ops mode starts from a sheet\'s back too, ends by its button, and is not kept with the workbook', async ({ app, page }) => {
    await app.openWith({ name: 'Sheet1', shapes: [shape('kazu', 80, 80, '3')] });
    await app.tool('Turn sheet over');
    await expect(page.getByRole('button', { name: 'Turn back over' }).first()).toBeVisible();
    await app.startUsing();
    await expect(app.shape('kazu')).toBeVisible();
    await expect(app.panel).toBeHidden();
    await app.endUsing();
    await expect(app.panel).toBeVisible();
    await app.write('kazu', '4');
    await app.kept((workbook) => workbook.includes('"4"'));
    await app.startUsing();
    await page.reload();
    await app.ready('shop');
    await expect(app.panel).toBeVisible();
});

test('what is being typed outlives the whole screen, given back by the browser', async ({ app, page }) => {
    await app.openWith({ name: 'Sheet1', shapes: [shape('kazu', 80, 80, '3')] });
    await app.startUsing();
    await expect.poll(() => page.evaluate(() => document.fullscreenElement !== null)).toBe(true);
    await app.choose('kazu');
    await page.keyboard.type('12');
    await page.evaluate(() => document.exitFullscreen());
    await expect.poll(() => page.evaluate(() => document.fullscreenElement === null)).toBe(true);
    await expect(app.panel).toBeHidden();
    await page.keyboard.type('5');
    await page.keyboard.press('Enter');
    await expect(app.shown('kazu')).toHaveText('125');
});

test('a button, a checkbox and a slider give their values to the formulas that read them', async ({ app, page }) => {
    await app.openWith({
        name: 'Sheet1',
        shapes: [
            input('botan', 80, 'button'), input('shirushi', 160, 'checkbox'), input('tsumami', 240, 'slider', '[ 0 10 1 ]'),
            shape('yomu1', 320, 80, 'botan'), shape('yomu2', 320, 160, 'shirushi'), shape('yomu3', 320, 240, 'tsumami')
        ]
    });
    await page.keyboard.press('Control+e');
    await expect(app.shown('yomu1')).toHaveText('0');
    await app.shape('botan').getByRole('button').click();
    await app.shape('botan').getByRole('button').click();
    await expect(app.shown('yomu1')).toHaveText('2');
    await expect(app.shown('yomu2')).toHaveText('FALSE');
    await app.shape('shirushi').getByRole('checkbox').click();
    await expect(app.shown('yomu2')).toHaveText('TRUE');
    await app.choose('tsumami');
    await page.keyboard.press('Home');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await expect(app.shown('yomu3')).toHaveText('2');
});

test('a formula reads a shape of another sheet, and each sheet is gone to by its name', async ({ app }) => {
    await app.openWith(
        { name: 'Uriage', shapes: [shape('kei', 80, 80, 'Zaiko.nokori 2 MUL')] },
        { name: 'Zaiko', shapes: [shape('nokori', 80, 80, '7')] }
    );
    await expect(app.shown('kei')).toHaveText('14');
    await app.goToSheet('Zaiko');
    await app.write('nokori', '8');
    await app.goToSheet('Uriage');
    await expect(app.shown('kei')).toHaveText('16');
});

for (const [language, formula] of [['Lua', 'kazu * 2 + 1'], ['Scheme', '(+ (* kazu 2) 1)']] as const) {
    test(`a sheet in ${language} starts the language and works its formulas out`, async ({ app, page }) => {
        await app.openWith({ name: 'Sheet1', language, shapes: [shape('kazu', 80, 80, '3'), shape('kotae', 80, 160, formula)] });
        await expect(app.shown('kotae')).toHaveText('7', { timeout: 15_000 });
        await expect(page.getByRole('button', { name: `${language} editor` })).toBeVisible();
        await app.write('kazu', '4');
        await expect(app.shown('kotae')).toHaveText('9');
    });
}
