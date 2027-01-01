// RB-VER-016-B (docs/quality/TRACEABILITY_MATRIX.md)
//
// Projects on the screen: what is kept between visits, and that changing from
// one project to another never loses the changes of the one left.

import { readFile } from 'node:fs/promises';
import { expect, shape, test, workbookFile } from './app';

const STOCK = { name: 'Sheet1', shapes: [shape('zaiko', 80, 80, '7')] };

/** Makes the browser refuse to keep workbooks, as where there is no more room, until `allow`. */
const REFUSE = (): void => {
    const put = IDBObjectStore.prototype.put;
    Object.assign(window, { allow: () => { IDBObjectStore.prototype.put = put; } });
    IDBObjectStore.prototype.put = function (this: IDBObjectStore, ...record: Parameters<typeof put>) {
        if (this.name === 'books') throw new DOMException('No room is left.', 'QuotaExceededError');
        return put.apply(this, record);
    };
};

test('what is changed is there again after a reload, and the sample is not opened twice', async ({ app, page }) => {
    await app.openWith(STOCK);
    await app.write('zaiko', '8');
    await app.kept((workbook) => workbook.includes('"text":"8"'));
    await page.reload();
    await app.ready('shop');
    await expect(app.shown('zaiko')).toHaveText('8');
    await expect(app.projects()).toHaveCount(2);
});

test('a change made just before the page is left is kept', async ({ app, page }) => {
    await app.openWith(STOCK);
    await app.write('zaiko', '9');
    await page.reload();
    await app.ready('shop');
    await expect(app.shown('zaiko')).toHaveText('9');
});

test('a project made beside another starts blank, and each keeps its own shapes', async ({ app }) => {
    await app.openWith(STOCK);
    await app.write('zaiko', '8');
    await app.panel.getByRole('button', { name: 'New project' }).click();
    await expect(app.projects()).toHaveCount(3);
    await expect(app.shownProject()).not.toHaveText('shop');
    await expect(app.shape('zaiko')).toHaveCount(0);
    await app.openProject('shop');
    await app.ready('shop');
    await expect(app.shown('zaiko')).toHaveText('8');
});

test('a project is renamed, duplicated and deleted', async ({ app, page }) => {
    await app.openWith(STOCK);
    await app.panel.getByRole('button', { name: 'Rename project' }).click();
    await app.panel.getByRole('textbox', { name: 'Project name' }).fill('souko');
    await app.panel.getByRole('textbox', { name: 'Project name' }).press('Enter');
    await app.ready('souko');
    await app.panel.getByRole('button', { name: 'Duplicate project' }).click();
    await expect(app.projects().filter({ hasText: 'souko1' })).toHaveCount(1);
    await app.openProject('souko1');
    await app.ready('souko1');
    await app.write('zaiko', '1');
    page.once('dialog', (dialog) => void dialog.accept());
    await app.panel.getByRole('button', { name: 'Delete project' }).click();
    await expect(app.projects().filter({ hasText: 'souko1' })).toHaveCount(0);
    await app.openProject('souko');
    await app.ready('souko');
    await expect(app.shown('zaiko')).toHaveText('7');
});

test('a workbook saved to a file opens from it as a project of its own', async ({ app, page }) => {
    await app.openWith(STOCK);
    await app.tool('Turn sheet over');
    const downloading = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Save workbook…' }).click();
    const download = await downloading;
    expect(download.suggestedFilename()).toBe('shop.json');
    const file = JSON.parse(await readFile(await download.path(), 'utf8')) as { format: string };
    expect(file.format).toBe('rikyu-builder-workbook');
    const choosing = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Open workbook…' }).click();
    await (await choosing).setFiles({ name: 'tana.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) });
    await app.ready('tana');
    await expect(app.shown('zaiko')).toHaveText('7');
});

test.describe('when something cannot be kept or read', () => {
    test.use({ expectedErrors: /Failed to save the workbook|The project could not be opened/ });

    test('a project whose last changes cannot be kept stays open, and is kept once they can be', async ({ app, page }) => {
        await app.openWith(STOCK);
        const other = (await app.projects().allTextContents()).find((name) => name !== 'shop')!;
        await page.evaluate(REFUSE);
        await app.write('zaiko', '8');
        await expect(app.notice).toContainText('could not be saved');
        await app.openProject(other);
        await expect(app.notice).toContainText('so it stays open');
        await expect(app.shownProject()).toHaveText('shop');
        await page.evaluate(() => (window as unknown as { allow: () => void }).allow());
        await expect(app.notice).toBeHidden({ timeout: 10_000 });
        await app.openProject(other);
        await app.ready(other);
        await app.openProject('shop');
        await app.ready('shop');
        await expect(app.shown('zaiko')).toHaveText('8');
    });

    test('a file that is no workbook is refused, saying why, and the project shown stays', async ({ app, page }) => {
        await app.openWith(STOCK);
        await app.tool('Turn sheet over');
        for (const [text, why] of [['{', 'not JSON'], [JSON.stringify({ ...(workbookFile([STOCK]) as object), version: 3 }), 'newer Rikyu Builder']] as const) {
            const choosing = page.waitForEvent('filechooser');
            await page.getByRole('button', { name: 'Open workbook…' }).click();
            await (await choosing).setFiles({ name: 'tana.json', mimeType: 'application/json', buffer: Buffer.from(text) });
            await expect(page.locator('.toast')).toContainText(why);
        }
        await expect(app.shownProject()).toHaveText('shop');
    });
});
