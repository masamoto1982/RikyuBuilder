// RB-VER-022-C (docs/quality/TRACEABILITY_MATRIX.md)
//
// Symbols on the screen: a figure drawn by hand registered once and shown in
// two places on the sheet and three in a drawing's formula; its original
// changed, and all five with it; kept, undone, printed; and its link broken,
// its name changed, itself deleted and carried to another project.

import { expect, shape, symbolOf, test, type App, type Shape } from './app';

const board = (name: string, x: number, y: number, text: string): Shape =>
    shape(name, x, y, undefined, { rows: 30, columns: 50, cell: { kind: 'board', drawing: true, text } });
const THREE = "{ use: 'nagi' at: [ [ 60 200 320 ] 200 ] size: [ 78 150 100 ] turn: [ 0 0 90 ] flip: [ FALSE TRUE FALSE ] }";
const SHEET = { name: 'Sheet1', shapes: [board('ekran', 600, 40, THREE), shape('kazu', 600, 480, '21 2 MUL')] };

/** Draws a figure of a round head and a body, and groups them. */
const drawFigure = async (app: App): Promise<void> => {
    await app.tool('Draw a line');
    await app.stroke(Array.from({ length: 25 }, (_, i) => [200 + 24 * Math.sin((Math.PI * i) / 12), 200 - 24 * Math.cos((Math.PI * i) / 12)] as const));
    await app.tool('Draw a line');
    await app.stroke([[200, 224], [200, 300], [170, 350]]);
    await app.page.keyboard.press('Escape');
    const [x, y] = await app.at(140, 140);
    const [right, foot] = await app.at(260, 380);
    await app.page.mouse.move(x, y);
    await app.page.mouse.down();
    await app.page.mouse.move(right, foot, { steps: 4 });
    await app.page.mouse.up();
    await app.tool('Group');
};
const figure = async (app: App): Promise<void> => {
    await app.openWith(SHEET);
    await drawFigure(app);
    await app.register('nagi');
    await expect(app.shape('nagi1')).toHaveCount(1);
};
const pictures = async (app: App): Promise<string[]> => [await app.picture('nagi1'), await app.picture('nagi2'), await app.picture('ekran')];

test('a figure registered once stands in five places, all changed by changing its original, kept and printed', async ({ app, page }) => {
    await figure(app);
    await expect(app.freeLines).toHaveCount(0);
    await app.placeSymbol('nagi');
    await expect(app.shape('nagi2')).toHaveCount(1);
    // Each its own way: this one larger, in its own proportions, turned and flipped.
    const was = await app.box('nagi2');
    await app.drag(app.handle('e'), 4, 0);
    const grown = await app.box('nagi2');
    expect(grown.columns).toBe(was.columns + 4);
    expect(grown.rows / grown.columns).toBeCloseTo(was.rows / was.columns, 0);
    await app.tool('Turn');
    await page.getByRole('menuitem', { name: 'Flip left to right' }).click();
    const before = await pictures(app);
    expect(before[0]).not.toBe(before[1]);

    await app.openSymbol('nagi1');
    await expect(app.sheetShown).toHaveText('Symbol nagi');
    await app.tool('Draw a line');
    await app.stroke([[520, 360], [600, 360]]);
    await app.symbolDone.click();
    await expect(app.sheetShown).toHaveText('Sheet1');
    const after = await pictures(app);
    after.forEach((picture, index) => expect(picture).not.toBe(before[index]));
    await expect(app.shown('kazu')).toHaveText('42');

    await app.kept((workbook) => workbook.includes('"symbols"') && workbook.includes('"nagi2"'));
    await page.goto('/');
    await app.ready('shop');
    await expect(app.shape('nagi2')).toHaveCount(1);
    expect(await pictures(app)).toEqual(after);
    expect(await app.printedPictures()).toEqual([true, true, true]);
});

test('registering, changing and deleting are each undone by one step', async ({ app, page }) => {
    await figure(app);
    const first = await app.picture('ekran');
    await app.openSymbol('nagi1');
    await app.tool('Draw a line');
    await app.stroke([[520, 360], [600, 360]]);
    await page.keyboard.press('Control+z');
    await app.symbolDone.click();
    expect(await app.picture('ekran')).toBe(first);

    await app.tool('Place a symbol');
    await app.symbolRow('nagi').getByRole('button', { name: 'Delete…' }).click();
    await expect(page.getByRole('dialog', { name: 'Symbols' })).toContainText('placed in 1 places');
    await page.getByRole('button', { name: 'Delete the symbol' }).click();
    await page.keyboard.press('Escape');
    await expect(app.shape('nagi1')).toHaveCount(0);
    await expect(app.freeLines).toHaveCount(1);
    await expect(app.drawProblem('ekran')).toBeVisible();
    await page.keyboard.press('Control+z');
    await expect(app.shape('nagi1')).toHaveCount(1);
    await expect(app.drawProblem('ekran')).toBeHidden();
    expect(await app.picture('ekran')).toBe(first);
    await page.keyboard.press('Control+z');
    await expect(app.shape('nagi1')).toHaveCount(0);
    await expect(app.freeLines).toHaveCount(1);
});

test('a link broken leaves shapes in one group; a symbol renamed takes what is placed along, and a formula says it is not found', async ({ app, page }) => {
    await figure(app);
    await app.placeSymbol('nagi');
    await app.tool('Break link');
    await expect(app.shape('nagi2')).toHaveCount(0);
    await expect(app.freeLines).toHaveCount(1);
    await expect(app.chosen).toHaveCount(2);

    await app.tool('Place a symbol');
    await app.symbolRow('nagi').getByRole('button', { name: 'Rename…' }).click();
    await page.getByRole('textbox', { name: 'Symbol name' }).fill('nagi_run');
    await page.keyboard.press('Enter');
    await expect(app.symbolRow('nagi_run')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(app.shape('nagi1').locator('canvas')).toHaveCount(1);
    await expect(app.drawProblem('ekran')).toHaveAttribute('title', "Item 1: there is no symbol 'nagi'; did you mean 'nagi_run'?");
});

test('a shape with a formula is not registered, nor taken into a symbol; what is typed there is text', async ({ app, page }) => {
    await figure(app);
    await app.choose('kazu');
    await expect(app.toolButton('Register as symbol…')).toBeDisabled();
    await expect(app.toolButton('Register as symbol…')).toHaveAttribute('title', /kazu holds a formula$/);
    await page.keyboard.press('Control+c');
    await app.openSymbol('nagi1');
    await page.keyboard.press('Control+v');
    await expect(app.toast).toContainText('kazu holds a formula');
    await expect(app.shape('kazu')).toHaveCount(0);
    await app.drawBox(400, 400, 16, 6);
    const made = (await app.order()).at(-1)!;
    await app.write(made, '1 2 ADD');
    await expect(app.shown(made)).toHaveText('1 2 ADD');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await expect(app.sheetShown).toHaveText('Sheet1');
});

test('a symbol placed and pasted into another project brings its original along', async ({ app, page }) => {
    await figure(app);
    const here = await app.picture('nagi1');
    await app.choose('nagi1');
    await page.keyboard.press('Control+c');
    await app.showProjects();
    await app.newProject();
    await app.page.locator('.canvas-scroll').focus();
    await page.keyboard.press('Control+v');
    await expect(app.shape('nagi1')).toHaveCount(1);
    expect(await app.picture('nagi1')).toBe(here);
    await app.tool('Place a symbol');
    await expect(app.symbolRow('nagi')).toBeVisible();
});

/** `count` symbols named kata000, kata001 and on, each of its own wavy lines. */
const many = (count: number): unknown[] => Array.from({ length: count }, (_, n) => symbolOf(`kata${String(n).padStart(3, '0')}`,
    Array.from({ length: 4 }, (_line, k) => Array.from({ length: 16 }, (_point, i) => [(i * 100) / 15, 10 + k * 25 + 10 * Math.sin(i + n)].map(Math.round) as [number, number]))));
const EMPTY = { name: 'Sheet1', shapes: [] };

test('of two hundred symbols, one is found by three letters of its name and placed by Enter', async ({ app, page }) => {
    await app.openWithSymbols(many(200), EMPTY);
    await app.tool('Place a symbol');
    await expect(app.findSymbol).toBeFocused();
    expect(await app.symbolsListed()).toHaveLength(200);
    // Side by side, on a window with room.
    const [first, second] = [await app.symbolRow('kata000').boundingBox(), await app.symbolRow('kata001').boundingBox()];
    expect(second!.y).toBe(first!.y);
    // Only the pictures in sight are drawn, the rest as they come to be.
    await expect.poll(() => app.symbolDrawn('kata001')).toBe(true);
    expect(await app.symbolDrawn('kata137')).toBe(false);
    await page.keyboard.type('13');
    expect(await app.symbolsListed()).toEqual(['kata013', 'kata113', ...Array.from({ length: 10 }, (_, n) => `kata13${n}`)]);
    // While several are left, or one is being composed, Enter places none.
    await page.keyboard.press('Enter');
    await expect(app.symbolList).toBeVisible();
    await page.keyboard.type('7');
    expect(await app.symbolsListed()).toEqual(['kata137']);
    await expect.poll(() => app.symbolDrawn('kata137')).toBe(true);
    await app.findSymbol.dispatchEvent('keydown', { key: 'Enter', isComposing: true });
    await expect(app.symbolList).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(app.symbolList).toHaveCount(0);
    await expect(app.shape('kata1')).toHaveCount(1);
});

test('the list keeps what was typed as a symbol is deleted, and says where no name has it', async ({ app, page }) => {
    await app.openWithSymbols(many(10), EMPTY);
    await app.tool('Place a symbol');
    await app.findSymbol.fill('KATA00');
    await app.symbolRow('kata003').getByRole('button', { name: 'Delete…' }).click();
    await page.getByRole('button', { name: 'Delete the symbol' }).click();
    await expect(app.findSymbol).toHaveValue('KATA00');
    expect(await app.symbolsListed()).toHaveLength(9);
    await app.findSymbol.fill('zz');
    expect(await app.symbolsListed()).toEqual([]);
    await expect(app.symbolList.getByRole('status')).toHaveText('No symbol has that in its name');
    // With eight left there is no field to find them by, and all are listed.
    await app.findSymbol.fill('5');
    await app.symbolRow('kata005').getByRole('button', { name: 'Delete…' }).click();
    await page.getByRole('button', { name: 'Delete the symbol' }).click();
    await expect(app.findSymbol).toHaveCount(0);
    expect(await app.symbolsListed()).toHaveLength(8);
});
