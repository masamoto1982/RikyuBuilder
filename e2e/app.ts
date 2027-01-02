// The app as the screen's tests work it: what a person sees and can take hold
// of, by the names the app gives it. Where a thing is in the page is known
// here alone, so that a change to the page's structure is followed here and
// the tests stay as they are. A shape is found by its name on any sheet drawn,
// however many are drawn at once, and its place is read on its sheet, not on
// the screen; so the tests give no two shapes of a workbook one name.

import { expect, test as base, type Locator, type Page } from '@playwright/test';

/** The grid's square, in the page's own pixels. */
export const SQUARE = 8;

export interface Shape {
    readonly name: string;
    readonly x: number;
    readonly y: number;
    readonly cell?: { readonly kind: string; readonly text: string; readonly [more: string]: unknown };
    readonly [more: string]: unknown;
}

export interface SheetOf {
    readonly name: string;
    readonly language?: string;
    /** Whether its page stands high rather than wide. */
    readonly high?: boolean;
    readonly presentOn?: 'wide' | 'high' | 'never';
    readonly presentSize?: 'large' | 'small';
    readonly shapes: readonly Shape[];
}

const formulas = (text: string): Shape['cell'] => ({ kind: 'formula', text });
/** A shape of 16 by 6 squares at (`x`, `y`) holding the formula or value `text`. */
export const shape = (name: string, x: number, y: number, text?: string, more: Partial<Shape> = {}): Shape =>
    ({ name, x, y, ...(text === undefined ? {} : { cell: formulas(text) }), ...more });

/** A line between the shapes `from` and `to`, as workbooks made before all lines were drawn by hand hold it. */
export const connector = (from: string, to: string): Shape =>
    ({ name: '', x: 0, y: 0, style: { fill: 'none', line: 'grey-2' }, line: { points: [[0, 0], [1, 1]], arrows: 'none', from, to } });

/** A symbol `name` as a workbook saves it: lines drawn by hand, each through points in hundredths of its box of 12 by 12 squares. */
export const symbolOf = (name: string, lines: readonly (readonly (readonly [number, number])[])[]): unknown => ({
    name, base: [0.5, 1],
    children: lines.map((points) => ({ name: '', x: 80, y: 80, rows: 12, columns: 12, corners: 4, cell: null, style: { fill: 'none', line: 'black' }, line: { points: points.map(([x, y]) => [x / 100, y / 100]), arrows: 'none', free: true } }))
});

/** A workbook file of `sheets`, the first of them shown. */
export const workbookFile = (sheets: readonly SheetOf[], symbols: readonly unknown[] = []): unknown => ({
    format: 'rikyu-builder-workbook',
    version: 2,
    book: {
        format: 2,
        grid: SQUARE,
        book: {
            ...(symbols.length > 0 ? { symbols } : {}),
            children: sheets.map(({ name, language, high, presentOn, presentSize, shapes }) => ({
                name, rows: high ? 138 : 98, columns: high ? 98 : 138, ...(language ? { language } : {}), ...(presentOn ? { presentOn } : {}), ...(presentSize ? { presentSize } : {}),
                children: shapes.map((each) => ({ rows: 6, columns: 16, corners: 4, cell: null, ...each }))
            }))
        },
        shown: [sheets[0]!.name]
    }
});

/** The menus' items the panel leaves to them and to the backs. */
const PAPER = /^(Show (grid|names|shapes|perspective)|Perspective|Turn sheet over|Go to sheet|Bind on the right|Ops mode|Undo|Redo)$/u;

export class App {
    constructor(readonly page: Page) {}

    /** Opens the app on `sheets`, a project named `shop`, as a Reference sample is opened. */
    async openWith(...sheets: readonly SheetOf[]): Promise<void> { await this.openWithSymbols([], ...sheets); }
    /** The same, the workbook holding `symbols`, as it saves them. */
    async openWithSymbols(symbols: readonly unknown[], ...sheets: readonly SheetOf[]): Promise<void> {
        await this.page.goto(`/#book=${encodeURIComponent(JSON.stringify(workbookFile(sheets, symbols)))}&name=shop`);
        await this.ready('shop');
    }

    /** Waits until the project `name` is the one shown. */
    async ready(name: string): Promise<void> {
        await expect(this.shownProject()).toHaveText(name);
        await expect(this.page.getByRole('article', { name })).toBeVisible();
    }

    // ── Shapes ──

    shape(name: string): Locator {
        return this.page.locator('.card').filter({ has: this.page.locator('.card-name-tag', { hasText: new RegExp(`^${name}$`) }) });
    }

    /** The sheet the shape is on. */
    sheetOf(name: string): Locator {
        return this.shape(name).locator('xpath=ancestor::*[contains(@class, "canvas-surface")]');
    }

    /** What the shape shows. */
    shown(name: string): Locator {
        return this.shape(name).locator('.card-cell-value').first();
    }

    /** Takes hold of a shape by a press in its middle. */
    async choose(name: string, ...modifiers: ('Shift' | 'Control')[]): Promise<void> {
        await this.shape(name).locator('.card-paper').click({ modifiers });
    }

    /** Where the shape is on its sheet, and how large, in squares. */
    box(name: string): Promise<{ x: number; y: number; columns: number; rows: number }> {
        return this.placeOf(this.shape(name));
    }

    /** A handle of the shape chosen, by its compass point. */
    handle(at: string): Locator {
        return this.page.locator(`.card-handle[data-at="${at}"]`);
    }

    /** The names of the shapes, from the back to the front. */
    async order(): Promise<string[]> {
        return this.page.locator('.card > .card-name-tag').allTextContents();
    }

    /** Drags from the middle of `from` by `columns` and `rows` squares of the sheet. */
    async drag(from: Locator, columns: number, rows: number): Promise<void> {
        const box = (await from.boundingBox())!;
        const scale = await from.evaluate((element) => {
            const sheet = element.closest<HTMLElement>('.canvas-surface')!;
            return sheet.getBoundingClientRect().width / parseFloat(sheet.style.width);
        });
        const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
        await this.page.mouse.move(x, y);
        await this.page.mouse.down();
        await this.page.mouse.move(x + (columns * SQUARE * scale) / 2, y + (rows * SQUARE * scale) / 2, { steps: 4 });
        await this.page.mouse.move(x + columns * SQUARE * scale, y + rows * SQUARE * scale, { steps: 4 });
        await this.page.mouse.up();
    }

    // ── Fills ──

    /** The pattern the shape is filled with, drawn on it. */
    pattern(name: string): Locator { return this.shape(name).locator('.card-pattern'); }

    /** Opens the Fill menu of the shape, by a press in its middle or, where its outline leaves that out, `at` a place in its box. */
    async openFill(name: string, at?: { readonly x: number; readonly y: number }): Promise<Locator> {
        await this.shape(name).locator('.card-paper').click({ button: 'right', ...(at ? { position: at } : {}) });
        await this.page.getByRole('menuitem', { name: 'Fill', exact: true }).click();
        return this.page.getByRole('dialog', { name: 'Fill colour' });
    }

    /** How much of a part of the shape, as it is seen, is dark, in percent; the part in hundredths of its box: from the left, the top, its width and its height. */
    async ink(name: string, [x, y, width, height]: readonly [number, number, number, number]): Promise<number> {
        const box = (await this.shape(name).boundingBox())!;
        const clip = { x: box.x + (box.width * x) / 100, y: box.y + (box.height * y) / 100, width: (box.width * width) / 100, height: (box.height * height) / 100 };
        const seen = (await this.page.screenshot({ clip })).toString('base64');
        return this.page.evaluate(async (data) => {
            const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
            const context = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height }).getContext('2d')!;
            context.drawImage(image, 0, 0);
            const { data: pixels } = context.getImageData(0, 0, image.width, image.height);
            let dark = 0;
            for (let at = 0; at < pixels.length; at += 4) dark += 1 - pixels[at]! / 255;
            return (400 * dark) / pixels.length;
        }, seen);
    }

    // ── Lines ──

    get freeLines(): Locator { return this.page.locator('.canvas-surface:not(.canvas-neighbour) .card.is-line.is-free'); }
    get connectors(): Locator { return this.page.locator('.canvas-surface:not(.canvas-neighbour) .card.is-line:not(.is-free)'); }
    /** The two buttons over the canvas that say what a press on the page does. */
    /** Select over the canvas, seen only while lines are drawn. */
    get selectButton(): Locator { return this.page.getByRole('main').locator('.canvas-pen').getByRole('button', { name: 'Select', exact: true }); }
    /** Starts drawing, line after line, by the button in the panel. */
    async startDrawing(): Promise<void> {
        await this.tool('Draw');
        await expect(this.selectButton).toBeVisible();
    }
    /** Stops drawing with the keyboard, which leaves what was drawn chosen. */
    async stopDrawing(): Promise<void> {
        await this.page.keyboard.press('Escape');
        await expect(this.selectButton).toBeHidden();
    }
    /** Draws one line through `points` in one stroke, and stops drawing. */
    async drawLine(points: readonly (readonly [number, number])[]): Promise<void> {
        await this.startDrawing();
        await this.stroke(points);
        await this.stopDrawing();
    }
    /** The colour and the width each line drawn by hand is seen in, from the back to the front. */
    lineLooks(): Promise<string[]> {
        return this.freeLines.evaluateAll((lines) => lines.map((line) => {
            const path = line.querySelector('path[stroke-width]:not(.card-hit)')!;
            return `${getComputedStyle(path).stroke} ${path.getAttribute('stroke-width')}`;
        }));
    }
    /** Chooses `title` among what the tool `name` offers for what is chosen. */
    async restyle(name: string, title: string): Promise<void> {
        await this.tool(name);
        await this.page.getByRole('dialog').getByRole('button', { name: title, exact: true }).click();
    }
    /** The outline the shape `name` is cut to, as the page has it. */
    outlineOf(name: string): Promise<string> { return this.shape(name).locator('.card-shade-edge').evaluate((edge) => (edge as HTMLElement).style.clipPath); }
    get closingMark(): Locator { return this.page.locator('.canvas-stroke.is-closing'); }

    /** Where the point (`x`, `y`) of the sheet, in the page's own pixels, is on the screen. */
    at(x: number, y: number): Promise<[number, number]> {
        return this.page.locator('section.canvas-surface').evaluate((sheet, [px, py]) => {
            const box = sheet.getBoundingClientRect();
            const scale = box.width / parseFloat((sheet as HTMLElement).style.width);
            return [box.left + px * scale, box.top + py * scale] as [number, number];
        }, [x, y] as const);
    }

    /** Where `card` is on its sheet, and how large, in squares. */
    placeOf(card: Locator): Promise<{ x: number; y: number; columns: number; rows: number }> {
        return card.evaluate((element, square) => {
            const { left, top, width, height } = (element as HTMLElement).style;
            const [x, y, columns, rows] = [left, top, width, height].map((each) => parseFloat(each) / square) as [number, number, number, number];
            return { x, y, columns, rows };
        }, SQUARE);
    }

    /** Draws through `points` of the sheet in one stroke, left pressed at its end with `hold`. */
    async stroke(points: readonly (readonly [number, number])[], { hold = false } = {}): Promise<void> {
        const [first, ...rest] = points;
        await this.page.mouse.move(...await this.at(...first!));
        await this.page.mouse.down();
        for (const point of rest) await this.page.mouse.move(...await this.at(...point));
        if (!hold) await this.page.mouse.up();
    }

    /** Draws a rectangle of `columns` by `rows` squares in one stroke held straight. */
    async drawBox(x: number, y: number, columns: number, rows: number): Promise<void> {
        const [right, foot] = [x + columns * SQUARE, y + rows * SQUARE];
        await this.startDrawing();
        await this.page.keyboard.down('Shift');
        await this.stroke([[x, y], [right, y], [right, foot], [x, foot], [x, y]]);
        await this.page.keyboard.up('Shift');
        await this.stopDrawing();
    }

    /** Where the ends of the lines drawn by hand are, in pixels of the sheet. */
    lineEnds(): Promise<(readonly [number, number])[][]> {
        return this.freeLines.evaluateAll((lines) => lines.map((line) => {
            const { left, top } = (line as HTMLElement).style;
            const path = line.querySelector<SVGPathElement>('.card-hit')!;
            return [0, path.getTotalLength()].map((at) => {
                const { x, y } = path.getPointAtLength(at);
                return [Math.round(parseFloat(left) + x), Math.round(parseFloat(top) + y)] as const;
            });
        }));
    }
    /** The marks where a shape would hold an end of the line being drawn. */
    get joinMarks(): Locator { return this.page.locator('.canvas-stroke g circle'); }

    /** Clicks each of `points` of the sheet in turn. */
    async clickPoints(points: readonly (readonly [number, number])[]): Promise<void> {
        for (const point of points) await this.page.mouse.click(...await this.at(...point));
    }

    /** An item of the menu that is open. */
    menuItem(name: string): Locator { return this.page.getByRole('menuitem', { name, exact: true }); }

    // ── Symbols ──

    /** A symbol's row in the list it is placed from. */
    symbolRow(name: string): Locator { return this.page.getByRole('dialog', { name: 'Symbols' }).getByRole('group', { name, exact: true }); }
    /** Registers what is chosen as the symbol `name`. */
    async register(name: string): Promise<void> {
        await this.tool('Symbol');
        await this.menuItem('Register as symbol…').click();
        await this.page.getByRole('textbox', { name: 'Symbol name' }).fill(name);
        await this.page.keyboard.press('Enter');
    }
    get symbolList(): Locator { return this.page.getByRole('dialog', { name: 'Symbols' }); }
    /** The names of the symbols the list shows. */
    async symbolsListed(): Promise<string[]> {
        return this.symbolList.getByRole('group').evaluateAll((rows) => rows.filter((row) => row.checkVisibility()).map((row) => row.getAttribute('aria-label')!));
    }
    /** Whether the small picture of the symbol `name` in the list is drawn. */
    async symbolDrawn(name: string): Promise<boolean> {
        return this.symbolRow(name).locator('canvas').evaluate((canvas) => {
            const { width, height } = canvas as HTMLCanvasElement;
            return (canvas as HTMLCanvasElement).getContext('2d')!.getImageData(0, 0, width, height).data.some((value) => value !== 0);
        });
    }
    get findSymbol(): Locator { return this.symbolList.getByRole('textbox', { name: 'Find by name' }); }
    /** Opens the list a symbol is placed from. */
    async openSymbols(): Promise<void> {
        await this.tool('Symbol');
        await this.menuItem('Place a symbol').click();
    }
    async placeSymbol(name: string): Promise<void> {
        await this.openSymbols();
        await this.symbolRow(name).getByTitle(`Places ${name}`).click();
    }
    /** The shapes and lines chosen. */
    get chosen(): Locator { return this.page.locator('.card.is-active'); }
    /** The orange corner of a shape whose drawing cannot be drawn whole, why in its title. */
    drawProblem(name: string): Locator { return this.shape(name).locator('.card-draw-mark'); }
    get toast(): Locator { return this.page.locator('.toast'); }
    /** Opens the original of the symbol the shape `name` shows. */
    async openSymbol(name: string): Promise<void> {
        // A double-click just after a drag is part of it, so it is given again until it opens.
        await expect(async () => {
            await this.shape(name).locator('.card-paper').dblclick();
            await expect(this.symbolDone).toBeVisible({ timeout: 300 });
        }).toPass({ timeout: 5_000 });
    }
    get symbolDone(): Locator { return this.page.getByRole('button', { name: 'Done', exact: true }); }
    /** What the shape draws: its picture, as the screen has it. */
    async picture(name: string): Promise<string> {
        return this.shape(name).locator('canvas').evaluate((canvas) => (canvas as HTMLCanvasElement).toDataURL());
    }
    /** The share of the page's printed copy's pictures with anything drawn in them, in their order. */
    async printedPictures(): Promise<boolean[]> {
        return this.page.evaluate(() => {
            window.dispatchEvent(new Event('beforeprint'));
            const drawn = [...document.querySelectorAll<HTMLCanvasElement>('.print-page canvas')].map((canvas) =>
                canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data.some((value) => value !== 0));
            window.dispatchEvent(new Event('afterprint'));
            return drawn;
        });
    }

    // ── Perspective ──

    /** Gives the shape chosen, or takes, a perspective by its name in the menu. */
    async perspective(choice: string): Promise<void> {
        await this.tool('Perspective');
        await this.page.getByRole('menuitem', { name: choice, exact: true }).click();
    }
    /** The vanishing points shown, or the marks of those out of sight, in their order. */
    get vanishingPoints(): Locator { return this.page.locator('.perspective-point'); }
    get edgeEnds(): Locator { return this.page.locator('.perspective-end'); }
    get perspectiveLines(): Locator { return this.page.locator('.perspective-line'); }
    /** How strong each line of the perspective layer is drawn, the strengths that differ alone. */
    async perspectiveStrengths(): Promise<number[]> {
        return this.page.locator('.canvas-perspective line').evaluateAll((lines) => [...new Set(lines.map((line) => Number(getComputedStyle(line).opacity) * parseFloat(getComputedStyle(line).strokeWidth)))]);
    }
    /** The names of the shapes blurred, a line drawn free as `line`. */
    async blurred(): Promise<string[]> {
        return this.page.locator('section.canvas-surface .card').evaluateAll((cards) => cards
            .filter((card) => [...card.children].some((part) => getComputedStyle(part).filter.includes('blur')))
            .map((card) => (card.classList.contains('is-free') ? 'line' : card.querySelector('.card-name-tag')?.textContent ?? '')));
    }
    /** Where a vanishing point or an end of an edge line is, in pixels of the sheet. */
    async pointAt(point: Locator): Promise<[number, number]> {
        const box = (await point.locator('.perspective-reach').boundingBox())!;
        return this.page.locator('section.canvas-surface').evaluate((sheet, [x, y]) => {
            const page = sheet.getBoundingClientRect();
            const scale = page.width / parseFloat((sheet as HTMLElement).style.width);
            return [Math.round((x! - page.left) / scale), Math.round((y! - page.top) / scale)] as [number, number];
        }, [box.x + box.width / 2, box.y + box.height / 2]);
    }
    /** Drags a point by (`dx`, `dy`) pixels of the screen. */
    async dragPoint(point: Locator, dx: number, dy: number, held?: 'Shift'): Promise<void> {
        const box = (await point.locator('.perspective-reach').boundingBox())!;
        const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
        await this.page.mouse.move(x, y);
        if (held) await this.page.keyboard.down(held);
        await this.page.mouse.down();
        await this.page.mouse.move(x + dx, y + dy, { steps: 4 });
        await this.page.mouse.up();
        if (held) await this.page.keyboard.up(held);
    }
    /** How many parts of the perspective layer the printed copy holds. */
    async printedPerspective(): Promise<number> {
        return this.page.evaluate(() => {
            window.dispatchEvent(new Event('beforeprint'));
            const found = document.querySelectorAll('.print-page [class*="perspective"]').length;
            window.dispatchEvent(new Event('afterprint'));
            return found;
        });
    }

    // ── The formula bar ──

    get formula(): Locator { return this.page.getByRole('textbox', { name: 'Formula', exact: true }); }
    get nameBox(): Locator { return this.page.getByRole('textbox', { name: 'Shape name' }); }

    /** Puts `text` in the shape by the formula bar. */
    async write(name: string, text: string): Promise<void> {
        await this.choose(name);
        await this.formula.fill(text);
        await this.formula.press('Enter');
    }

    async rename(from: string, to: string): Promise<void> {
        await this.choose(from);
        await this.nameBox.fill(to);
        await this.nameBox.press('Enter');
    }

    // ── The panel ──

    get panel(): Locator { return this.page.getByRole('complementary', { name: 'Panel' }); }
    get notice(): Locator { return this.panel.getByRole('status'); }
    shownProject(): Locator { return this.panel.locator('.project-open[aria-current="true"] .project-name'); }
    projects(): Locator { return this.panel.locator('.project-name'); }

    async openProject(name: string): Promise<void> {
        // By its name alone: its row also says when it was changed, and `shop` at 14:30 reads `shop14:30`.
        await this.panel.locator('.project-open').filter({ has: this.page.locator('.project-name', { hasText: new RegExp(`^${name}$`) }) }).click();
    }

    /** Uses a button of the panel, whose face that holds it is turned up for it: the sheets' are on the paper, the rest on the brush. */
    async tool(name: string): Promise<void> {
        if (PAPER.test(name)) return this.paper(name);
        await this.turnPanel('brush');
        await this.toolButton(name).click();
    }
    /** What is of the paper, from the right-click menu: of the shape chosen, or beside the page. */
    async paper(name: string): Promise<void> {
        // The header's button, as a back has no such menu.
        if (name === 'Ops mode') return this.page.getByRole('button', { name }).click();
        if (name === 'Perspective') {
            const { x, y } = (await this.chosen.first().boundingBox())!;
            await this.page.mouse.click(x + 6, y + 6, { button: 'right' });
        } else await this.openCanvasMenu();
        const item = name === 'Turn sheet over' ? this.page.getByRole('menuitem', { name: /^Turn .+ over$/u }) : this.page.getByRole('menuitem', { name: new RegExp(`^${name}( ✓)?( ?Ctrl\\+.| ?(None|.+ vanishing points?|From two edge lines))?$`, 'u') });
        await item.click();
    }
    /** Opens the empty canvas's menu, beside the page. */
    async openCanvasMenu(): Promise<void> {
        const { x, y, height } = (await this.page.locator('.canvas-scroll').boundingBox())!;
        await this.page.mouse.click(x + 4, y + height / 2, { button: 'right' });
    }
    async turnPanel(face: 'projects' | 'brush'): Promise<void> {
        const turn = this.panel.getByRole('button', { name: `Turn over: ${face}` });
        if (await turn.isVisible()) await turn.click();
    }
    /** Puts what is chosen in front of or behind the rest. */
    async restack(way: string): Promise<void> {
        await this.tool('Order');
        await this.page.getByRole('menuitem', { name: way }).click();
    }
    /** Opens the choices of the menus' language, in the panel's heading. */
    async menuLanguage(): Promise<void> { await this.panel.getByRole('button', { name: 'Menu language' }).click(); }
    /** Starts the ops mode by the header's button, and ends it by the one over the sheets. */
    async startUsing(): Promise<void> { await this.page.getByRole('banner').getByRole('button', { name: 'Ops mode' }).click(); }
    async endUsing(): Promise<void> { await this.page.getByRole('main').getByRole('button', { name: 'Dev mode' }).click(); }
    toolButton(name: string): Locator { return this.panel.getByRole('group', { name: 'Tools' }).getByRole('button', { name, exact: true }); }

    /** Turns the panel back to its list of projects. */
    async showProjects(): Promise<void> { await this.turnPanel('projects'); }
    /** Starts a project of its own, beside the one shown. */
    async newProject(): Promise<void> {
        const was = await this.shownProject().textContent();
        await this.panel.getByRole('button', { name: 'New project' }).click();
        await expect(this.shownProject()).not.toHaveText(was!);
    }

    // ── Sheets ──

    get canvas(): Locator { return this.page.locator('.canvas-scroll'); }

    /** The name of the sheet shown, and its place among them. */
    get sheetShown(): Locator { return this.page.locator('.canvas-sheet-place-name'); }

    /** Which sheets are whole in sight, of how many: `1/3`, or `1–2/3` for two. */
    get sheetsInSight(): Locator { return this.page.locator('.canvas-sheet-place-count'); }
    /** The pages drawn round the one worked on. */
    get sheetsBeside(): Locator { return this.page.locator('.canvas-neighbour'); }

    /** What stands on a sheet's back alone, while it is turned over. */
    /** A choice on the back of the sheet or of a shape. */
    backChoice(name: string): Locator { return this.page.locator('.sheet-back').getByRole('button', { name, exact: true }); }
    get sheetBack(): Locator { return this.page.getByRole('button', { name: 'Turn back over', exact: true }).and(this.page.locator('.sheet-back-btn')); }

    async turn(way: 'Next sheet' | 'Previous sheet'): Promise<void> {
        await this.page.getByRole('button', { name: way, exact: true }).click();
    }

    /** Swipes with a finger by `dx` and `dy` pixels of the screen, across its middle or from `from`, as a touch screen does. */
    async swipe(dx: number, dy: number, from?: Locator): Promise<void> {
        const box = await (from ?? this.canvas).boundingBox();
        const [x, y] = [box!.x + box!.width / 2 - dx / 2, box!.y + box!.height / 2 - dy / 2];
        const touch = await this.page.context().newCDPSession(this.page);
        const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', part: number): Promise<unknown> =>
            touch.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: x + dx * part, y: y + dy * part }] });
        await send('touchStart', 0);
        for (let step = 1; step <= 8; step += 1) await send('touchMove', step / 8);
        await send('touchEnd', 1);
        await touch.detach();
    }

    /** Puts fingers down on the screen at once, one on each path, and takes them along it. */
    async fingers(...paths: readonly (readonly (readonly [number, number])[])[]): Promise<void> {
        const touch = await this.page.context().newCDPSession(this.page);
        const points = (step: number): { x: number; y: number; id: number }[] =>
            paths.map((path, id) => ({ x: path[Math.min(step, path.length - 1)]![0], y: path[Math.min(step, path.length - 1)]![1], id }));
        // One after another, as fingers come down.
        for (let count = 1; count <= paths.length; count += 1) await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points(0).slice(0, count) });
        for (let step = 1; step < Math.max(...paths.map((path) => path.length)); step += 1) await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: points(step) });
        await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await touch.detach();
    }

    /** Rolls the wheel over the middle of the canvas: one movement of `notches`. */
    async wheel(...notches: readonly number[]): Promise<void> {
        const box = (await this.canvas.boundingBox())!;
        await this.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        await Promise.all(notches.map((dy) => this.page.mouse.wheel(0, dy)));
    }

    async goToSheet(name: string): Promise<void> {
        await this.page.locator('.canvas-sheet-place').click();
        await this.page.getByRole('menu').getByText(name).click();
        await expect(this.sheetShown).toHaveText(name);
    }

    /** Waits until the store has kept what `holds` is true of, for the project shown, and no sooner. */
    async kept(holds: (workbook: string) => boolean): Promise<void> {
        await expect.poll(async () => holds(await this.page.evaluate((name) => new Promise<string>((resolve, reject) => {
            const opening = indexedDB.open('RikyuBuilderDB');
            opening.onerror = () => reject(opening.error);
            opening.onsuccess = () => {
                const all = opening.result.transaction(['books']).objectStore('books').getAll();
                all.onsuccess = () => {
                    opening.result.close();
                    resolve(JSON.stringify((all.result as { name: string; book: unknown }[]).find((each) => each.name === name)?.book ?? null));
                };
            };
        }), await this.shownProject().textContent()))).toBe(true);
    }
}

/** A test with the app, which fails too where the page throws or reports an error the test did not say it expects. */
export const test = base.extend<{ app: App; expectedErrors: RegExp | null }>({
    expectedErrors: async ({}, use) => use(null),
    app: async ({ page, expectedErrors }, use) => {
        const errors: string[] = [];
        page.on('pageerror', (error) => errors.push(String(error)));
        page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
        await use(new App(page));
        expect(errors.filter((text) => !expectedErrors?.test(text))).toEqual([]);
    }
});
export { expect };
