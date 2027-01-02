// RB-VER-022-A (docs/quality/TRACEABILITY_MATRIX.md)

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cardRect, DEFAULT_ALIGN, DEFAULT_STYLE, placeRect, readSavedBook, rectHolds, saveBook, SQUARE, type Card, type PlacedSymbol } from './card-model';
import { hasPatterns, paintDrawing, readDrawing } from './draw-items';
import { turnCards } from './drawing';
import type { GuestValue } from './guest-language';
import { pictureScale } from './picture-canvases';
import {
    artHasPatterns, artOf, draggedSymbol, FONT_STACKS, paintSymbol, placedPattern, pointPlaced, refitSymbol, symbolBox, symbolPlace, symbolScale, textLines, turnedSymbol, type SymbolArt
} from './symbol-art';
import {
    bringSymbols, brokenLink, DEFAULT_BASE, freshSymbolName, noSuchSymbol, placedCard, quotesName, readSymbols, renameSymbol, savedSymbolsOf, saveSymbols,
    symbolNamed, symbolNameProblem, symbolOf, symbolPage, symbolProblem, usedSymbols, usesOf, type CardSymbol
} from './symbols';
import { PATTERNS, type Pattern } from './tones';

let ids = 0;
const makeId = (): string => `id${(ids += 1)}`;
const BARE = { ...DEFAULT_STYLE, fill: 'none', line: 'none' };
const INKED = { ...DEFAULT_STYLE, fill: 'blue-1', line: 'none' };
const card = (name: string, x: number, y: number, more: Partial<Card> = {}): Card =>
    ({ id: `of-${name}`, name, x, y, rows: 4, columns: 4, corners: 4, align: DEFAULT_ALIGN, style: INKED, cell: null, ...more });
const free = (x: number, y: number, more: Partial<Card> = {}): Card =>
    card('', x, y, { id: `line-${x}-${y}`, style: { ...DEFAULT_STYLE, fill: 'none', line: 'black', lineWidth: 2 }, line: { points: [[0, 0], [1, 1]], arrows: 'none', free: true }, ...more });
/** A head of 4 by 4 squares on a body of 2 by 8: 32 pixels wide and 96 high. */
const figure = (): Card[] => [card('head', 100, 100, { corners: 1 }), card('body', 108, 132, { columns: 2, rows: 8 })];
const nagi = (): CardSymbol => symbolOf('nagi', DEFAULT_BASE, figure(), makeId);
const art = (symbol: CardSymbol): SymbolArt => artOf(symbol.cards, symbol.base)!;
const placed = (turn = 0, flip = false): PlacedSymbol => ({ name: 'nagi', turn, flip });
const room = placeRect('landscape');
const offset = { x: 0, y: 0 };

/** A canvas that keeps each point painted, where its transforms put it. */
const recording = () => {
    type Matrix = [number, number, number, number, number, number];
    let now: Matrix = [1, 0, 0, 1, 0, 0];
    const kept: Matrix[] = [];
    const points: [number, number][] = [];
    const calls: string[] = [];
    const by = ([a, b, c, d, e, f]: Matrix): void => {
        const [A, B, C, D, E, F] = now;
        now = [A * a + C * b, B * a + D * b, A * c + C * d, B * c + D * d, A * e + C * f + E, B * e + D * f + F];
    };
    const at = (x: number, y: number): [number, number] => [now[0] * x + now[2] * y + now[4], now[1] * x + now[3] * y + now[5]].map((n) => Math.round(n * 1e3) / 1e3) as [number, number];
    const point = (x: number, y: number): void => void points.push(at(x, y));
    const context = {
        save: () => kept.push([...now]), restore: () => (now = kept.pop()!),
        translate: (x: number, y: number) => by([1, 0, 0, 1, x, y]), scale: (x: number, y: number) => by([x, 0, 0, y, 0, 0]),
        rotate: (r: number) => by([Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0]),
        arc: (x: number, y: number) => calls.push(`dot ${at(x, y).join(' ')}`), fillRect: () => calls.push('ground'),
        beginPath: () => {}, closePath: () => {}, moveTo: point, lineTo: point, setLineDash: (dashes: number[]) => calls.push(`dash ${dashes.join(' ')}`),
        rect: (x: number, y: number) => calls.push(`rect ${at(x, y).join(' ')}`), clip: () => calls.push('clip'), fill: () => calls.push('fill'), stroke: () => calls.push('stroke'),
        drawImage: (_image: unknown, x: number, y: number, w: number, h: number) => calls.push(`image ${x} ${y} ${w} ${h}`),
        measureText: (text: string) => ({ width: text.length * 10 }),
        fillText: (text: string, x: number, y: number) => calls.push(`text ${text} ${at(x, y).join(' ')} ${now[0] > 0 ? 'readable' : 'mirrored'}`)
    };
    return { context: context as unknown as CanvasRenderingContext2D, points, calls };
};

describe('registering a symbol', () => {
    it('takes shapes, lines and text, and says what keeps any other from it', () => {
        expect(symbolProblem([...figure(), free(0, 0), card('sign', 0, 0, { cell: { kind: 'string', text: 'A' } }), card('word', 0, 0, { cell: { kind: 'text', text: 'B' } })])).toBeNull();
        const said = (more: Partial<Card>): string | null => symbolProblem([card('it', 0, 0, more)]);
        expect(said({ cell: { kind: 'formula', text: '1' } })).toBe('it holds a formula');
        expect(said({ cell: { kind: 'checkbox', text: '' } })).toBe('it is an input');
        expect(said({ cell: { kind: 'board', text: '', drawing: true } })).toBe('it is a drawing worked out by a formula');
        expect(said({ symbol: placed() })).toMatch(/symbol placed/u);
        expect(said({ showWhen: 'TRUE' })).toMatch(/formula of its own/u);
        expect(said({ rules: [{ when: '' }] as unknown as Card['rules'] })).toMatch(/formula of its own/u);
        expect(said({ effects: [{ when: '' }] as unknown as Card['effects'] })).toMatch(/formula of its own/u);
    });
    it('copies the shapes apart, in the middle of a page that holds them, with the lines between them and what is inside them', () => {
        const shapes = [card('a', 0, 0, { parent: 'elsewhere' }), card('b', 80, 0), card('inner', 8, 8, { columns: 1, rows: 1, parent: 'of-a' }),
            card('', 0, 0, { id: 'joins', line: { points: [[0, 0], [1, 1]], arrows: 'end', from: 'of-a', to: 'of-b' } })];
        const made = symbolOf('two', DEFAULT_BASE, shapes, makeId);
        const [a, b, inner, line] = made.cards as [Card, Card, Card, Card];
        expect(a.parent).toBeUndefined();
        expect(inner.parent).toBe(a.id);
        expect(line.line).toMatchObject({ from: a.id, to: b.id });
        expect(b.x - a.x).toBe(80);
        expect(shapes[0]!.x).toBe(0);
        expect(rectHolds(room, cardRect(a))).toBe(true);
        expect(symbolPage(made)).toBe('landscape');
        expect(symbolPage(symbolOf('tall', DEFAULT_BASE, [card('tall', 0, 0, { rows: 120 })], makeId))).toBe('portrait');
    });
    it('takes a name in any script, one to a workbook whatever its case', () => {
        const symbols = [nagi()];
        expect(symbolNameProblem('凪_走る', symbols)).toBeNull();
        expect(symbolNameProblem('NAGI', symbols)).toMatch(/has that name/u);
        expect(symbolNameProblem('Nagi', symbols, symbols[0])).toBeNull();
        for (const bad of ['', 'a b', "it's", 'x'.repeat(41)]) expect(symbolNameProblem(bad, symbols)).not.toBeNull();
        expect(freshSymbolName('nagi', symbols)).toBe('nagi2');
        expect(freshSymbolName('umi', symbols)).toBe('umi');
    });
    it('names the nearest where there is none of a name', () => {
        const symbols = ['nagi_run', 'nagi_sit', 'boat'].map((name) => ({ ...nagi(), name }));
        expect(noSuchSymbol('nagi_rum', symbols)).toBe("there is no symbol 'nagi_rum'; did you mean 'nagi_run' or 'nagi_sit'?");
        expect(noSuchSymbol('zzzzzzzzz', symbols)).toMatch(/the workbook has 'nagi_run', 'nagi_sit', 'boat'$/u);
        expect(noSuchSymbol('zzzzzzzzz', Array.from({ length: 6 }, (_, n) => ({ ...nagi(), name: `s${n}` })))).toMatch(/…$/u);
        expect(noSuchSymbol('a', [])).toMatch(/has none yet/u);
    });
});

describe('saving symbols', () => {
    it('reads back what it saved, in the workbook with what places it', () => {
        const symbols = [nagi()];
        const book = saveBook([{ ...card('Sheet1', 0, 0, { rows: 98, columns: 138 }), children: [card('p', 80, 80, { symbol: placed(30, true) })] }], 0);
        const saved = JSON.parse(JSON.stringify({ ...book, book: { ...book.book, symbols: saveSymbols(symbols) } })) as unknown;
        const read = readSymbols(savedSymbolsOf(saved), makeId);
        expect(saveSymbols(read)).toEqual(saveSymbols(symbols));
        expect(readSavedBook(saved, makeId).sheets[0]!.children[0]!.symbol).toEqual(placed(30, true));
    });
    it('passes over what is not a symbol, and a workbook without any has none', () => {
        const [good] = saveSymbols([nagi()]);
        const read = readSymbols([null, 4, {}, { name: 'x' }, { name: 'a b', children: [] }, { name: 'bad', children: [3] }, { ...good, base: [0, 7] }, good,
            { name: 'sum', children: [{ name: 'f', cell: { kind: 'formula', text: '1' } }] }, { name: 'none', children: [] }], makeId);
        expect(read.map((each) => each.name)).toEqual(['nagi', 'none']);
        expect(read[0]!.base).toEqual(DEFAULT_BASE);
        expect(readSymbols(undefined, makeId)).toEqual([]);
        expect(savedSymbolsOf(null)).toBeUndefined();
        expect(savedSymbolsOf([])).toBeUndefined();
    });
    it('reads a symbol placed as one, holding no value and no outline of its own', () => {
        const book = (symbol: unknown): Card => readSavedBook({ format: 2, grid: 8, book: { children: [{ name: 'S', rows: 98, columns: 138, children: [{ name: 'p', symbol, cell: { kind: 'text', text: 'x' }, path: [[[0, 0], [1, 0], [1, 1]]] }] }] } }, makeId).sheets[0]!.children[0]!;
        expect(book({ name: 'nagi', turn: -90 })).toMatchObject({ symbol: { name: 'nagi', turn: 270, flip: false }, cell: null });
        expect(book({ name: 'nagi', turn: 'x' }).path).toBeUndefined();
        for (const bad of [null, 3, { name: '' }, {}]) expect(book(bad).symbol).toBeUndefined();
    });
});

describe('the picture of a symbol', () => {
    it('is measured by what is seen of it, and has its base point at the middle of its foot', () => {
        const it = art(nagi());
        expect(it.ink).toMatchObject({ width: 32, height: 96 });
        expect(it.box).toEqual(it.ink);
        expect(it.base).toEqual([it.ink.x + 16, it.ink.y + 96]);
        const lined = art(symbolOf('l', [0, 0], [free(0, 0)], makeId));
        expect(lined.edge).toBe(1);
        expect(lined.ink).toMatchObject({ width: 34, height: 34 });
        expect(artOf([card('unseen', 0, 0, { style: BARE })], DEFAULT_BASE)).toBeNull();
        expect(artOf([free(0, 0, { style: BARE })], DEFAULT_BASE)).toBeNull();
        expect(artOf([], DEFAULT_BASE)).toBeNull();
    });
    it('shows a shape inside another only within it', () => {
        const outer = card('outer', 0, 0);
        const inner = card('inner', 16, 16, { parent: outer.id });
        const it = artOf([outer, inner], DEFAULT_BASE)!;
        expect(it.ink).toMatchObject({ width: 32, height: 32 });
        const { context, calls } = recording();
        paintSymbol(context, it, { x: 0, y: 0, anchor: [0, 0], scale: 1, turn: 0, flip: false }, () => null);
        expect(calls).toContain('clip');
    });
    it('is painted flipped and then turned about its anchor, at its scale', () => {
        const it = artOf([card('s', 0, 0)], [0, 0])!;
        const corners = (turn: number, flip: boolean): [number, number][] => {
            const { context, points } = recording();
            paintSymbol(context, it, { x: 100, y: 100, anchor: it.base, scale: 2, turn, flip }, () => null);
            // From the first corner of a shape's outline, its top right, round clockwise.
            return [points[3]!, ...points.slice(0, 3)];
        };
        expect(corners(0, false)).toEqual([[100, 100], [164, 100], [164, 164], [100, 164]]);
        expect(corners(90, false)).toEqual([[100, 100], [100, 164], [36, 164], [36, 100]]);
        expect(corners(90, true)).toEqual([[100, 100], [100, 36], [36, 36], [36, 100]]);
    });
    it('paints lines with their dashes and heads, and an image once it is loaded', () => {
        const image = { src: 'data:x', fit: 'fit' as const, width: 64, height: 32 };
        const it = artOf([free(0, 0, { line: { points: [[0, 0], [1, 1]], arrows: 'both', free: true }, style: { ...DEFAULT_STYLE, line: 'black', lineStyle: 'dashed', lineWidth: 2 } }),
            ...(['fit', 'fill', 'stretch'] as const).map((fit, n) => card(`i${n}`, 0, 0, { style: BARE, image: { ...image, fit } }))], DEFAULT_BASE)!;
        const { context, calls } = recording();
        paintSymbol(context, it, { x: 0, y: 0, anchor: [0, 0], scale: 1, turn: 0, flip: false }, () => ({}) as CanvasImageSource);
        expect(calls).toEqual(expect.arrayContaining(['dash 8 6', 'image 0 8 32 16', 'image -16 0 64 32', 'image 0 0 32 32']));
        expect(calls.filter((each) => each === 'fill')).toHaveLength(2);
        const unloaded = recording();
        paintSymbol(unloaded.context, it, { x: 0, y: 0, anchor: [0, 0], scale: 1, turn: 0, flip: false }, () => null);
        expect(unloaded.calls.some((each) => each.startsWith('image'))).toBe(false);
    });
    it('sets text where the shape does, and keeps it readable flipped', () => {
        const sign = (across: 'left' | 'center' | 'right', down: 'top' | 'middle' | 'bottom', flip = false): string => {
            const it = artOf([card('s', 0, 0, { columns: 10, rows: 10, align: { across, down }, cell: { kind: 'string', text: 'AB' } })], [0, 0])!;
            const { context, calls } = recording();
            paintSymbol(context, it, { x: 0, y: 0, anchor: [0, 0], scale: 1, turn: 0, flip }, () => null);
            return calls.find((each) => each.startsWith('text'))!;
        };
        expect(sign('left', 'top')).toBe('text AB 8 20.32 readable');
        expect(sign('center', 'middle')).toBe('text AB 40 44.32 readable');
        expect(sign('right', 'bottom')).toBe('text AB 72 68.32 readable');
        expect(sign('left', 'top', true)).toBe('text AB -72 20.32 readable');
    });
    it('breaks text as a shape does', () => {
        const lines = (text: string, width: number): string[] => textLines(text, width, (each) => each.length);
        expect(lines('one two three', 7)).toEqual(['one two', 'three']);
        expect(lines('凪は走る', 2)).toEqual(['凪は', '走る']);
        expect(lines('abcdefg', 3)).toEqual(['abc', 'def', 'g']);
        expect(lines('a\n\nb', 9)).toEqual(['a', '', 'b']);
    });
    it('sets text in the fonts the style sheet gives', () => {
        const css = readFileSync(new URL('../styles/rikyu-builder.css', import.meta.url), 'utf8');
        for (const font of ['sans', 'serif', 'rounded'] as const) expect(css).toContain(`.font-${font} { font-family: ${FONT_STACKS[font]}; }`);
        expect(css).toContain(`--font-stack-mono: ${FONT_STACKS.mono};`);
    });
});

describe('a symbol placed', () => {
    it('stands with its base point where it is put, at its own size, or as large as the page holds', () => {
        const symbol = nagi();
        const put = placedCard(symbol, 'p', 'p', [400, 400], room, offset)!;
        expect(put).toMatchObject({ rows: 12, columns: 4, symbol: placed() });
        expect(pointPlaced(art(symbol), put, put.symbol!, art(symbol).base)).toEqual([400, 400]);
        const edge = placedCard(symbol, 'p', 'p', [0, 0], room, offset)!;
        expect(rectHolds(room, cardRect(edge))).toBe(true);
        const small = placedCard(symbol, 'p', 'p', [20, 20], { x: 8, y: 8, width: 48, height: 48 }, offset)!;
        expect(small).toMatchObject({ rows: 6, columns: 2, x: 16, y: 8 });
        expect(placedCard({ ...symbol, cards: [] }, 'p', 'p', [0, 0], room, offset)).toBeNull();
    });
    it('keeps its proportions and its size however often it is laid out again', () => {
        const it = art(nagi());
        for (const turn of [0, 15, 45, 90, 200]) for (let scale = 0.2; scale < 5; scale += 0.37) {
            const box = symbolBox(it, placed(turn), scale);
            const now = symbolScale(it, placed(turn), box.columns * SQUARE, box.rows * SQUARE);
            expect(symbolBox(it, placed(turn), now)).toEqual(box);
            expect(Math.abs(now - scale) * 96).toBeLessThanOrEqual(SQUARE);
        }
    });
    it('turns and flips with the shapes chosen with it, four quarters and two flips giving it back', () => {
        const turned = (how: Parameters<typeof turnedSymbol>[1][], from = placed()): PlacedSymbol => how.reduce(turnedSymbol, from);
        expect(turned([{ degrees: 90 }, { degrees: -30 }])).toEqual(placed(60));
        expect(turned([{ flip: 'horizontal' }], placed(30))).toEqual(placed(330, true));
        expect(turned([{ flip: 'vertical' }], placed(30))).toEqual(placed(150, true));
        expect(turned([{ flip: 'vertical' }, { flip: 'horizontal' }])).toEqual(placed(180));
        const moved: unknown[] = [];
        const it = card('p', 0, 0, { symbol: placed() });
        expect(turnCards([it, card('q', 64, 0)], { flip: 'horizontal' }, (each, middle) => {
            moved.push(middle);
            each.symbol = placed(0, true);
        })).toBe(true);
        expect(moved).toEqual([[80, 16]]);
    });
    it('is stretched in its own proportions, the corner across from the handle staying put', () => {
        const it = art(nagi());
        const before = { x: 100, y: 100, width: 32, height: 96 };
        expect(draggedSymbol(it, placed(), before, { ...before, width: 64 }, 'e')).toEqual({ x: 100, y: 100, width: 64, height: 192 });
        expect(draggedSymbol(it, placed(), before, { ...before, y: 148, height: 48 }, 'n')).toEqual({ x: 100, y: 148, width: 16, height: 48 });
        expect(draggedSymbol(it, placed(), before, { x: 68, y: 90, width: 64, height: 106 }, 'nw')).toEqual({ x: 68, y: 4, width: 64, height: 192 });
    });
    it('stays as large, its figure where it was, when the original grows', () => {
        const symbol = nagi();
        const was = art(symbol);
        for (const turned of [placed(), placed(90), placed(0, true)]) {
            const size = symbolBox(was, turned, 2);
            const there = card('p', 400, 400, { ...size, symbol: turned });
            const foot = pointPlaced(was, there, turned, was.base);
            const now = artOf([...symbol.cards, card('hat', symbol.cards[0]!.x - 16, symbol.cards[0]!.y - 32)], symbol.base)!;
            const moved = { ...there, ...refitSymbol(there, turned, was, now, room, offset) };
            expect(pointPlaced(now, moved, turned, was.base)).toEqual(foot);
            expect(symbolScale(now, turned, moved.columns * SQUARE, moved.rows * SQUARE)).toBe(2);
            expect(refitSymbol(there, turned, was, was, room, offset)).toEqual({ x: 400, y: 400, ...size });
        }
        expect(symbolPlace(was, placed(), 100, [0, 0], room, offset).rows * SQUARE).toBeLessThanOrEqual(room.height);
    });
    it('is renamed with its symbol, a formula keeping what it is written with', () => {
        const symbol = nagi();
        const drawing = card('d', 0, 0, { cell: { kind: 'board', drawing: true, text: "{ use: 'Nagi' at: [ 1 2 ] }" } });
        const cards = [card('p', 0, 0, { symbol: placed(20) }), card('q', 0, 0, { symbol: { ...placed(), name: 'umi' } }), drawing];
        expect(quotesName(drawing, 'nagi')).toBe(true);
        expect(quotesName(drawing, 'nag')).toBe(false);
        expect(quotesName(card('s', 0, 0, { cell: { kind: 'formula', text: '(f "nagi")' } }), 'nagi')).toBe(true);
        renameSymbol(symbol, 'kaze', cards);
        expect(symbol.name).toBe('kaze');
        expect(cards.map((each) => each.symbol?.name)).toEqual(['kaze', 'umi', undefined]);
        expect(drawing.cell!.text).toContain("'Nagi'");
        expect(usesOf('KAZE', cards)).toHaveLength(1);
    });
});

describe('breaking the link', () => {
    const inkOf = (cards: readonly Card[]): unknown => {
        const { x, y, width, height } = artOf(cards, DEFAULT_BASE)!.ink;
        return [x, y, width, height].map((n) => Math.round(n * 10) / 10);
    };
    it('gives shapes of its own where the symbol shows them, in one group, at any size and turn', () => {
        const symbol = symbolOf('nagi', DEFAULT_BASE, [...figure(), free(100, 228)], makeId);
        for (const [turn, scale] of [[0, 1], [90, 1], [0, 0.5], [30, 2]] as const) {
            const it = art(symbol);
            const there = card('p', 400, 400, { ...symbolBox(it, placed(turn), scale), symbol: placed(turn), groups: ['outer'] });
            const shapes = brokenLink(there, symbol, it, 'g', makeId, (name) => `${name}_`);
            expect(shapes.map((each) => each.name)).toEqual(['head_', 'body_', '']);
            expect(shapes.every((each) => each.groups?.join() === 'outer,g' && !each.symbol)).toBe(true);
            // The line's end, and the body's corner, are where the symbol shows them.
            const line = shapes[2]!;
            const end = pointPlaced(it, there, placed(turn), [symbol.cards[2]!.x + 32, symbol.cards[2]!.y + 32]);
            expect(line.x + line.line!.points[1]![0] * line.columns * SQUARE).toBeCloseTo(end[0], 2);
            expect(line.y + line.line!.points[1]![1] * line.rows * SQUARE).toBeCloseTo(end[1], 2);
            expect(line.style.lineWidth).toBe(scale === 2 ? 4 : scale === 0.5 ? 1 : 2);
        }
    });
    it('leaves a rectangle and an ellipse so, unturned; what is inside a shape in it; and the lines between', () => {
        const symbol = symbolOf('two', DEFAULT_BASE, [card('a', 0, 0, { smooth: 1, groups: ['in'] }), card('b', 64, 0, { corners: 1 }), card('c', 0, 0, { columns: 1, rows: 1, parent: 'of-a' }),
            card('', 0, 0, { id: 'joins', line: { points: [[0, 0], [1, 1]], arrows: 'end', from: 'of-a', to: 'of-b' } })], makeId);
        const it = art(symbol);
        const broken = (scale: number): Card[] => brokenLink(card('p', 80, 80, { ...symbolBox(it, placed(), scale), symbol: placed(), parent: 'box' }), symbol, it, 'g', makeId, (name) => name);
        const [a, b, c, line] = broken(1) as [Card, Card, Card, Card];
        expect([a.path, b.path]).toEqual([undefined, undefined]);
        expect(a).toMatchObject({ x: 80, y: 80, smooth: 1, parent: 'box', groups: ['g', 'in-g'] });
        expect(c.parent).toBe(a.id);
        expect(line.line).toMatchObject({ from: a.id, to: b.id });
        // The original's vanishing points stay the original's.
        symbol.cards[0]!.perspective = { points: [[-900, 40]], lines: 12 };
        expect(broken(1)[0]!.perspective).toBeUndefined();
        expect(symbol.cards[0]!.perspective).toBeDefined();
        const [larger] = broken(3) as [Card];
        expect(larger.smooth).toBeUndefined();
        expect(larger.path![0]!.length).toBeGreaterThan(4);
        expect(inkOf([larger])).toEqual([80, 80, 96, 96]);
    });
});

describe('shapes pasted into another workbook', () => {
    it('bring the symbols they show, one of the same look once, one of another look named apart', () => {
        const home = [nagi(), { ...nagi(), name: 'boat' }];
        const pasted = (): Card[] => [card('p', 0, 0, { symbol: placed() }), card('d', 0, 0, { cell: { kind: 'board', drawing: true, text: "{ use: 'boat' }" } })];
        const brought = usedSymbols(pasted(), home);
        expect(brought.map((each) => each.name)).toEqual(['nagi', 'boat']);
        expect(usedSymbols([card('z', 0, 0)], home)).toEqual([]);
        const empty: CardSymbol[] = [];
        expect(bringSymbols(empty, brought, pasted())).toEqual([]);
        bringSymbols(empty, brought, pasted());
        expect(empty.map((each) => each.name)).toEqual(['nagi', 'boat']);
        const other: CardSymbol[] = ['nagi', 'boat'].map((name) => symbolOf(name, DEFAULT_BASE, [card('x', 0, 0)], makeId));
        for (let times = 0; times < 2; times += 1) {
            const cards = pasted();
            expect(bringSymbols(other, brought, cards)).toEqual(['boat']);
            expect(cards[0]!.symbol!.name).toBe('nagi2');
        }
        // The two look alike, so the first named apart is the other's too.
        expect(other.map((each) => each.name)).toEqual(['nagi', 'boat', 'nagi2']);
        expect(symbolNamed(other, 'NAGI2')).toBe(other[2]);
    });
});

describe('use, in a drawing', () => {
    const num = (n: number): GuestValue => ({ t: 'num', n: String(n), d: '1' });
    const str = (v: string): GuestValue => ({ t: 'str', v });
    const bool = (v: boolean): GuestValue => ({ t: 'bool', v });
    const list = (...items: GuestValue[]): GuestValue => ({ t: 'list', items });
    const use = (entries: Record<string, GuestValue>): GuestValue => ({ t: 'record', entries: Object.entries(entries).map(([key, value]) => [str(key), value] as const) });
    const symbols = [nagi(), { ...nagi(), name: 'empty', cards: [] }];
    const read = (entries: Record<string, GuestValue>): ReturnType<typeof readDrawing> => readDrawing(use(entries), (value) => JSON.stringify(value), (name) => {
        const symbol = symbolNamed(symbols, name);
        return symbol ? artOf(symbol.cards, symbol.base) : { problem: noSuchSymbol(name, symbols) };
    });
    it('names a symbol, one or as many as its Lists hold', () => {
        const one = read({ use: str('Nagi'), at: list(num(48), num(92)) })!;
        expect(one.problems).toEqual([]);
        expect(one.items).toMatchObject([{ kind: 'use', x: 48, y: 92, size: 96, turn: 0, flip: false }]);
        const many = read({ use: str('nagi'), at: list(list(num(1), num(2)), num(9)), size: num(78), turn: list(num(0), num(90)), flip: list(bool(false), bool(true)), clip: list(num(0), num(0), num(5), num(5)) })!;
        expect(many.items).toMatchObject([{ x: 1, size: 78, turn: 0, flip: false, clip: [0, 0, 5, 5] }, { x: 2, size: 78, turn: 90, flip: true }]);
        expect(read({ use: list(str('nagi'), { t: 'nil' }, str('empty')), at: list(num(1), num(2)), flip: { t: 'nil' } })!.items).toHaveLength(1);
    });
    it('is as wide as across says, whatever the proportions of its picture come to be, and within both where its height is told too', () => {
        const at = list(num(1), num(2));
        const wide = (entries: Record<string, GuestValue>): number[] =>
            read({ use: str('nagi'), at, ...entries })!.items.flatMap((item) => (item.kind === 'use' ? [(item.size * item.art.ink.width) / item.art.ink.height] : []));
        const { width, height } = art(symbols[0]!)!.ink;
        expect(wide({ across: num(480) })).toEqual([480]);
        expect(wide({ across: list(num(10), num(20), num(0)) })).toEqual([10, 20, 0]);
        // The height told is the lesser of the two, then the width is.
        expect(wide({ across: num(480), size: num(height) })).toEqual([width]);
        expect(wide({ across: num(width), size: num(height * 9) })).toEqual([width]);
        const before = symbols[0]!;
        symbols[0] = { ...before, cards: [card('low', 0, 0, { rows: 3, columns: 40 })] };
        expect(art(symbols[0]).ink.width).not.toBe(width);
        expect(wide({ across: num(480) })).toEqual([480]);
        symbols[0] = before;
        expect(read({ use: str('nagi'), at, across: num(-1) })!.problems).toEqual(['Item 1: across is how wide the symbol is drawn, not below 0']);
        expect(read({ use: str('nagi'), at, across: list(num(1), num(2)), size: list(num(1), num(2), num(3)) })!.problems.join()).toMatch(/different lengths/u);
    });
    it('says what is wrong with one, and draws the rest', () => {
        const at = list(num(1), num(2));
        const said = (entries: Record<string, GuestValue>): string => read(entries)!.problems.join();
        expect(said({ use: str('nagj'), at })).toBe("Item 1: there is no symbol 'nagj'; did you mean 'nagi'?");
        expect(said({ use: str('nagi') })).toBe('Item 1: use needs at: [ x y ]');
        expect(said({ use: num(3), at })).toMatch(/symbol's name in quotes/u);
        expect(said({ use: str('nagi'), at, flip: num(1) })).toMatch(/flip is TRUE or FALSE/u);
        expect(said({ use: str('nagi'), at, size: num(-1) })).toMatch(/not below 0/u);
        expect(said({ use: str('nagi'), at, turn: str('a') })).toMatch(/turn must be a number/u);
        expect(readDrawing(use({ use: str('nagi'), at }), () => '')!.problems).toEqual(["Item 1: there is no symbol 'nagi'"]);
    });
    it('paints it as high as it says, its foot at its point, in its own proportions in a stretched view', () => {
        const drawing = readDrawing(list(use({ view: list(num(100), num(100)) }), use({ use: str('nagi'), at: list(num(50), num(90)), size: num(48) })), () => '', () => art(symbols[0]!))!;
        const { context, points } = recording();
        paintDrawing(context, drawing, 400, 200);
        const xs = points.map(([x]) => x);
        const ys = points.map(([, y]) => y);
        expect([Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]).toEqual([184, 216, 84, 180]);
    });
});

describe('a pattern in a symbol', () => {
    const toned = (fill: Pattern): Card => card('sky', 0, 0, { style: { ...DEFAULT_STYLE, fill, line: 'none' } });
    const asIs = (point: readonly [number, number]): readonly [number, number] => point;
    it('is painted in the outline, as large and turned as the symbol is', () => {
        const it = artOf([toned({ ...PATTERNS.dots, angle: 0 })], [0, 0])!;
        const dots = (scale: number, turn: number): string[] => {
            const { context, calls } = recording();
            paintSymbol(context, it, { x: 0, y: 0, anchor: it.base, scale, turn, flip: false }, () => null);
            expect(calls.indexOf('clip')).toBeLessThan(calls.indexOf('ground'));
            return calls.filter((each) => each.startsWith('dot'));
        };
        expect(dots(1, 0)).toContain('dot 8 16');
        expect(dots(2, 0)).toContain('dot 16 32');
        expect(dots(2, 90)).toContain('dot -32 16');
    });
    it('makes the symbol, and a drawing that uses it, one to be drawn as large as it is shown', () => {
        const [plain, patterned] = [artOf([card('s', 0, 0)], [0, 0])!, artOf([toned(PATTERNS.focus)], [0, 0])!];
        expect([plain, patterned].map(artHasPatterns)).toEqual([false, true]);
        const uses = (it: SymbolArt): boolean => hasPatterns({ view: null, problems: [], items: [{ kind: 'use', art: it, x: 0, y: 0, size: 9, turn: 0, flip: false }] });
        expect([plain, patterned].map(uses)).toEqual([false, true]);
        expect(pictureScale({ width: 100, height: 100 }, 6)).toBe(6);
        expect(pictureScale({ width: 4000, height: 2000 }, 6)).toBeCloseTo(Math.SQRT2);
        expect(pictureScale({ width: 8000, height: 8000 }, 6)).toBe(1);
    });
    it('is flipped, turned and scaled with a link broken, within what a pattern may be', () => {
        expect(placedPattern(PATTERNS.lines, { turn: 30, flip: false }, 2, asIs)).toEqual({ ...PATTERNS.lines, pitch: 16, angle: 75 });
        expect(placedPattern(PATTERNS.lines, { turn: 0, flip: true }, 0.1, asIs)).toEqual({ ...PATTERNS.lines, pitch: 4, angle: 135 });
        expect(placedPattern(PATTERNS.gradient, { turn: 90, flip: false }, 1, asIs)).toMatchObject({ angle: 135, toward: 180 });
        expect(placedPattern(PATTERNS.speed, { turn: 300, flip: true }, 1, asIs)).toMatchObject({ angle: 120 });
        const symbol = symbolOf('nagi', DEFAULT_BASE, [toned({ ...PATTERNS.focus, at: [0, 0] })], makeId);
        const it = art(symbol);
        const there = card('p', 400, 400, { ...symbolBox(it, placed(90), 2), symbol: placed(90) });
        expect(brokenLink(there, symbol, it, 'g', makeId, (name) => name)[0]!.style.fill).toMatchObject({ lines: 'focus', at: [100, 0] });
        const plain = nagi();
        expect(brokenLink({ ...there, symbol: placed() }, plain, art(plain), 'g', makeId, (name) => name)[0]!.style.fill).toBe('blue-1');
    });
});
