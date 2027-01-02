// RB-VER-023-C (docs/quality/TRACEABILITY_MATRIX.md)
//
// Filling shapes with tones and lines: chosen and changed in the menu, kept
// and undone, cut to the outline, and the same picture from a formula.

import { expect, shape, test } from './app';

const plain = (fill: unknown) => ({ fill, line: 'none', lineWidth: 0 });
const DOTS = { tone: 'dots', density: 30 };
const large = { rows: 20, columns: 20 };
const drawing = (text: string) => ({ cell: { kind: 'board', text, pick: null, checkered: false, drawing: true } });

test('a tone chosen from the menu is changed there, kept, and undone a change at a time', async ({ app, page }) => {
    await app.openWith({ name: 'Sheet1', shapes: [shape('koma', 80, 80, undefined, large)] });
    const menu = await app.openFill('koma');
    await menu.getByRole('button', { name: 'Dots', exact: true }).click();
    await expect(app.pattern('koma')).toHaveCount(1);
    const pale = await app.pattern('koma').locator('path').getAttribute('d');
    await menu.getByLabel('Density (%)').fill('60');
    await menu.getByLabel('Density (%)').press('Enter');
    await expect(app.pattern('koma').locator('path')).not.toHaveAttribute('d', pale!);
    // One it cannot be is put back.
    await menu.getByLabel('Density (%)').fill('400');
    await menu.getByLabel('Density (%)').press('Enter');
    await expect(menu.getByLabel('Density (%)')).toHaveValue('60');
    await app.kept((workbook) => workbook.includes('"density":60'));
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await app.choose('koma');
    await page.keyboard.press('Control+z');
    await expect(app.pattern('koma').locator('path')).toHaveAttribute('d', pale!);
    await page.keyboard.press('Control+z');
    await expect(app.pattern('koma')).toHaveCount(0);
});

test('a pattern is cut to its outline, and is the same from a shape and from a drawing', async ({ app }) => {
    await app.openWith({
        name: 'Sheet1',
        shapes: [
            shape('sankaku', 80, 80, undefined, { ...large, path: [[[0, 0], [1, 1], [0, 1]]], style: plain({ tone: 'dots', density: 90 }) }),
            shape('ami', 320, 80, undefined, { ...large, style: plain(DOTS) }),
            shape('zu', 560, 80, undefined, { ...large, style: plain('white'), ...drawing("{ rect: [ 0 0 160 160 ] fill: { tone: 'dots' density: 30 } }") })
        ]
    });
    await expect(app.shape('zu').locator('canvas')).toBeVisible();
    await expect.poll(() => app.ink('sankaku', [10, 55, 30, 30])).toBeGreaterThan(80);
    expect(await app.ink('sankaku', [60, 5, 30, 30])).toBeLessThan(1);
    const [ami, zu] = [await app.ink('ami', [10, 10, 80, 80]), await app.ink('zu', [10, 10, 80, 80])];
    expect(Math.abs(ami - 30)).toBeLessThan(3);
    expect(Math.abs(ami - zu)).toBeLessThan(2);
});

test('dark and running dots are the same from a shape, drawn whole, and from a drawing, painted a part at a time', async ({ app }) => {
    const tones = [['koi', { tone: 'dots', density: 90, angle: 30 }, "{ tone: 'dots' density: 90 angle: 30 }"], ['nagare', { tone: 'dots', density: [0, 100], toward: 90 }, "{ tone: 'dots' density: [ 0 100 ] }"]] as const;
    await app.openWith({
        name: 'Sheet1',
        shapes: tones.flatMap(([name, fill, text], index) => [
            shape(name, 80, 80 + 240 * index, undefined, { ...large, style: plain(fill) }),
            shape(`${name}zu`, 320, 80 + 240 * index, undefined, { ...large, style: plain('white'), ...drawing(`{ rect: [ 0 0 160 160 ] fill: ${text} }`) })
        ])
    });
    for (const [name] of tones) {
        await expect(app.shape(`${name}zu`).locator('canvas')).toBeVisible();
        for (const top of [10, 40, 70]) {
            const where = [10, top, 80, 20] as const;
            await expect.poll(async () => Math.abs(await app.ink(name, [...where]) - await app.ink(`${name}zu`, [...where]))).toBeLessThan(3);
        }
    }
});

test('a shape moved keeps to the page\'s lattice, and an effect fills another shape', async ({ app }) => {
    await app.openWith({
        name: 'Sheet1',
        shapes: [
            shape('ami', 80, 80, undefined, { ...large, style: plain({ ...DOTS, pitch: 20, angle: 0 }) }),
            shape('kaze', 320, 80, "{ lines: 'speed' }", { effects: [{ target: 'Sheet1.mado', item: 'fill', when: 'kaze' }] }),
            shape('mado', 320, 200, undefined, large)
        ]
    });
    await expect(app.pattern('mado')).toHaveCount(1);
    await expect(app.pattern('ami')).toHaveAttribute('viewBox', '0 0 160 160');
    await app.drag(app.shape('ami'), 1, 2);
    // At 88, 96 the lattice of 20 pixels is 8 and 16 pixels on.
    await expect(app.pattern('ami')).toHaveAttribute('viewBox', /^(8|7\.9\d+|8\.0\d+) (16|15\.9\d+|16\.0\d+) 160 160$/);
});

test('a shape drawn by hand and closed takes dots and focus lines, none of them past its outline', async ({ app, page }) => {
    await app.openWith({ name: 'Sheet1', shapes: [shape('kei', 800, 600)] });
    await app.startDrawing();
    // A triangle, its right angle at the bottom left, drawn in one stroke back to its start.
    const corners = [[200, 160], [440, 400], [200, 400], [200, 160]] as const;
    await app.stroke(corners.slice(0, -1).flatMap(([x, y], side) => {
        const [toX, toY] = corners[side + 1]!;
        return Array.from({ length: 13 }, (_, step) => [x + ((toX - x) * step) / 12, y + ((toY - y) * step) / 12] as const);
    }));
    await app.stopDrawing();
    const drawn = (await app.order()).find((name) => name !== 'kei')!;
    for (const [pattern, part, value] of [['Dots', 'Density (%)', '90'], ['Focus lines', 'Clear middle (%)', '0']] as const) {
        const menu = await app.openFill(drawn, { x: 30, y: 110 });
        await menu.getByRole('button', { name: pattern, exact: true }).click();
        await menu.getByLabel(part).fill(value);
        await menu.getByLabel(part).press('Enter');
        await page.keyboard.press('Escape');
        await page.keyboard.press('Escape');
        await expect.poll(() => app.ink(drawn, [10, 55, 30, 30])).toBeGreaterThan(pattern === 'Dots' ? 80 : 20);
        expect(await app.ink(drawn, [60, 5, 30, 30])).toBeLessThan(1);
    }
});
