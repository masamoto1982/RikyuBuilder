// RB-VER-021-A (docs/quality/TRACEABILITY_MATRIX.md)

import { describe, expect, it } from 'vitest';
import { DEFAULT_ALIGN, DEFAULT_STYLE, duplicateCards, makeSheet, readSavedCards, saveCards, treeOrder, type Card } from './card-model';
import { dropLooseLines, isConnector, joinsTwo, routeLine, routeLines, turnCards, type Point } from './drawing';
import { clickStroke, closesRound, crossedRing, simplifyStroke, strokeFigure, withinRoom } from './stroke';

const card = (id: string, x: number, y: number, more: Partial<Card> = {}): Card =>
    ({ id, name: id, x, y, rows: 4, columns: 4, corners: 4, align: DEFAULT_ALIGN, style: DEFAULT_STYLE, cell: null, ...more });
const freeLine = (id: string, x: number, y: number, more: Partial<Card> = {}): Card =>
    card(id, x, y, { name: '', line: { points: [[0, 0], [0.5, 1], [1, 0]], arrows: 'end', free: true }, ...more });
const connector = (id: string, from: string, to: string): Card =>
    card(id, 0, 0, { name: '', line: { points: [[0, 0.5], [1, 0.5]], arrows: 'none', from, to } });

const grid = { x: 0, y: 0 };
const room = { x: 8, y: 8, width: 800, height: 600 };
const circle = (part = 1, r = 40): Point[] =>
    Array.from({ length: 101 }, (_, i) => [200 + r * Math.cos((2 * Math.PI * part * i) / 100), 200 + r * Math.sin((2 * Math.PI * part * i) / 100)] as const);
/** The figure's points back on the page. */
const onPage = (figure: NonNullable<ReturnType<typeof strokeFigure>>): Point[] =>
    figure.points.map(([x, y]) => [figure.x + x * figure.columns * 8, figure.y + y * figure.rows * 8] as const);

describe('a stroke', () => {
    it('begun along a side of what it goes round has no corner there', () => {
        const figure = strokeFigure([[100, 40], [200, 40], [200, 120], [40, 120], [40, 40], [100, 40]], { grid, room })!;
        expect(figure.closed).toBe(true);
        expect(figure.points).toHaveLength(4);
    });

    it('is kept without a hand\'s tremor, its ends and its turns as they were', () => {
        const shaky: Point[] = Array.from({ length: 50 }, (_, i) => [i * 4, 100 + (i % 2)] as const);
        expect(simplifyStroke(shaky)).toEqual([shaky[0], shaky[49]]);
        expect(simplifyStroke([[0, 0], [50, 0], [50, 50]])).toHaveLength(3);
        // Doubling back along itself is a turn.
        expect(simplifyStroke([[0, 0], [100, 0], [40, 0]])).toEqual([[0, 0], [100, 0], [40, 0]]);
        expect(simplifyStroke([[0, 0], [30, 0], [0, 0]])).toHaveLength(3);
    });

    it('closes within 10 pixels of its start, once it has gone round an area', () => {
        expect(closesRound([[0, 0], [60, 0], [60, 60], [0, 10]])).toBe(true);
        expect(closesRound([[0, 0], [60, 0], [60, 60], [0, 11]])).toBe(false);
        expect(closesRound([[0, 0], [60, 0], [60, 60], [0, 11]], 20)).toBe(true);
        // There and back again is round nothing, as is a press that hardly moved.
        expect(closesRound([[0, 0], [60, 0], [2, 0]])).toBe(false);
        expect(closesRound([[0, 0], [3, 0], [3, 3], [0, 3]])).toBe(false);
        expect(closesRound([[0, 0], [60, 60]])).toBe(false);
    });

    it('whose ends cross is the shape they go round, what runs past cut off', () => {
        // As drawn on a phone: begun over the top, round, and ended past where it began.
        const crossed: Point[] = [[200, 40], [220, 120], [210, 250], [160, 290], [100, 200], [60, 110], [140, 80], [340, 85]];
        const figure = strokeFigure(crossed, { grid, room })!;
        expect(figure.closed).toBe(true);
        const points = onPage(figure);
        expect(points).toHaveLength(7);
        expect(Math.max(...points.map(([x]) => x))).toBeCloseTo(220, 2);
        expect(Math.min(...points.map(([, y]) => y))).toBeGreaterThan(78);
    });

    it('with a curl in it stays a line, and an 8 keeps both its rounds', () => {
        const curl: Point[] = [[0, 100], [200, 100], [240, 60], [200, 20], [160, 60], [200, 110], [400, 110]];
        expect(crossedRing(curl)).toBeNull();
        expect(strokeFigure(curl, { grid, room })!.closed).toBe(false);
        const eight: Point[] = [[100, 40], [140, 80], [60, 200], [100, 260], [140, 200], [60, 80], [98, 42]];
        expect(crossedRing(eight)).toBeNull();
        expect(strokeFigure(eight, { grid, room })!.closed).toBe(true);
        expect(onPage(strokeFigure(eight, { grid, room })!)).toHaveLength(6);
    });

    it('whose ends cross near its start loses the overshoot, cutting the least it can', () => {
        const over: Point[] = [[100, 92], [100, 200], [200, 200], [200, 100], [94, 100]];
        expect(crossedRing(over)).toEqual([[100, 100], [100, 200], [200, 200], [200, 100]]);
        // Crossing at a corner of its own, it has that corner once.
        expect(crossedRing([[100, 92], [100, 200], [200, 200], [200, 100], [100, 100], [94, 100]])).toEqual([[100, 100], [100, 200], [200, 200], [200, 100]]);
        // Too small to be round anything, or only touching along itself, it is not cut.
        expect(crossedRing([[0, 0], [5, 0], [5, 5], [2, 5], [2, -3]])).toBeNull();
        expect(crossedRing([[0, 0], [100, 0], [40, 0]])).toBeNull();
    });

    it('makes a shape closed, its box on the grid and its start given once', () => {
        const figure = strokeFigure(circle(), { grid, room })!;
        expect(figure.closed).toBe(true);
        expect([figure.x, figure.y, figure.columns, figure.rows]).toEqual([160, 160, 10, 10]);
        const points = onPage(figure);
        expect(Math.hypot(points[0]![0] - points.at(-1)![0], points[0]![1] - points.at(-1)![1])).toBeGreaterThan(5);
        for (const [x, y] of points) expect(Math.abs(Math.hypot(x - 200, y - 200) - 40)).toBeLessThan(0.1);
    });

    it('makes a line left open, ending where it was ended', () => {
        const drawn = circle(0.7);
        const figure = strokeFigure(drawn, { grid, room })!;
        expect(figure.closed).toBe(false);
        const points = onPage(figure);
        for (const [is, was] of [[points[0]!, drawn[0]!], [points.at(-1)!, drawn.at(-1)!]] as const) {
            expect(is[0]).toBeCloseTo(was[0], 2);
            expect(is[1]).toBeCloseTo(was[1], 2);
        }
        // A sliver has no area to be a shape of.
        expect(strokeFigure([[100, 100], [200, 101], [100, 100]], { grid, room })!.closed).toBe(false);
    });

    it('makes nothing of a press, and stays within its room, on its grid', () => {
        expect(strokeFigure([], { grid, room })).toBeNull();
        expect(strokeFigure([[100, 100], [101, 100]], { grid, room })).toBeNull();
        expect(withinRoom({ x: -5, y: 900 }, room)).toEqual([8, 608]);
        // A level line along the room's foot is given the square inside it.
        const level = strokeFigure([[100, 608], [300, 608]], { grid, room })!;
        expect([level.y, level.rows]).toEqual([600, 1]);
        expect(onPage(level).map(([x, y]) => [Math.round(x), y])).toEqual([[100, 608], [300, 608]]);
        const off = strokeFigure([[100, 100], [300, 200]], { grid: { x: 4, y: 4 }, room })!;
        expect([off.x % 8, off.y % 8]).toEqual([4, 4]);
    });

    it('is laid by clicks on the grid, until one on the last point or on its start', () => {
        let points: readonly Point[] = [];
        for (const at of [[101, 99], [203, 101], [200, 197]] as const) {
            const next = clickStroke(points, at, grid);
            expect(next.done).toBe(false);
            points = next.points;
        }
        expect(points).toEqual([[104, 96], [200, 104], [200, 200]]);
        expect(clickStroke(points, [201, 199], grid)).toEqual({ points, done: true });
        expect(clickStroke(points, [110, 100], grid)).toEqual({ points: [...points, points[0]], done: true });
        // One point is no line yet, and two do not close.
        expect(clickStroke([[104, 96]], [104, 96], grid).done).toBe(false);
        expect(clickStroke([[104, 96], [200, 96]], [104, 96], grid).done).toBe(false);
    });
});

describe('a free line', () => {
    it('that no shape holds joins none: no shape moved lays it again, and no shape deleted drops it', () => {
        const [a, b] = [card('a', 0, 0), card('b', 200, 0)];
        const [line, free] = [connector('l', 'a', 'b'), freeLine('f', 40, 40)];
        const all = [a, b, line, free];
        expect(all.map((each) => isConnector(each))).toEqual([false, false, true, false]);
        expect(joinsTwo(free, all)).toBe(false);
        const was = structuredClone(free);
        a.x = 400;
        expect(routeLine(free, all)).toBe(false);
        routeLines(all);
        expect(free).toEqual(was);
        expect(dropLooseLines([b, line, free])).toEqual([b, free]);
        // Even one that names shapes, as no free line does, is on none of them.
        const naming = freeLine('n', 0, 0, { line: { points: [[0, 0], [1, 1]], arrows: 'none', from: 'a', to: 'b', free: true } });
        expect(routeLine(naming, [...all, naming])).toBe(false);
    });

    it('is saved and read back, inside a shape too, and a line of neither sort is not', () => {
        const box = card('box', 80, 80, { rows: 20, columns: 20 });
        const inside = freeLine('f2', 96, 96, { parent: 'box', groups: ['g1'] });
        const saved = JSON.parse(JSON.stringify(saveCards([box, freeLine('f1', 40, 40), inside]))) as Record<string, unknown>[];
        saved.push({ ...saved[1], line: { points: [[0, 0], [1, 1]], arrows: 'none', free: 'yes' } });
        let n = 0;
        const read = readSavedCards(saved, () => `id-${(n += 1)}`);
        expect(read.filter((each) => each.line)).toHaveLength(2);
        const [within, alone] = [read.find((each) => each.line && each.parent)!, read.find((each) => each.line && !each.parent)!];
        expect(alone).toMatchObject({ x: 40, y: 40, name: '', line: { points: [[0, 0], [0.5, 1], [1, 0]], arrows: 'end', free: true } });
        expect(within).toMatchObject({ x: 96, y: 96, parent: read.find((each) => each.name === 'box')!.id, groups: ['g1'] });
        expect(treeOrder([...read]).find((each) => each.id === within.id)!.parent).toBe(within.parent);
    });

    it('is copied alone, and with its group as a group of its own', () => {
        const a = card('a', 0, 0, { groups: ['g'] });
        const free = freeLine('f', 40, 0, { groups: ['g'] });
        let n = 0;
        const copy = (chosen: Card[]): Card[] => duplicateCards([a, free], chosen, () => `copy-${(n += 1)}`, { x: 0, y: 0, width: 800, height: 600 })!;
        expect(copy([free])).toMatchObject([{ name: '', line: free.line }]);
        const both = copy([a, free]);
        expect(both).toHaveLength(2);
        expect(both[1]!.groups).toEqual(both[0]!.groups);
        expect(both[1]!.groups).not.toEqual(['g']);
    });

    it('is turned and flipped as a shape is', () => {
        const free = freeLine('f', 40, 40);
        expect(turnCards([free], { flip: 'vertical' })).toBe(true);
        expect(free.line).toEqual({ points: [[0, 1], [0.5, 0], [1, 1]], arrows: 'end', free: true });
        expect(makeSheet('s', 'Sheet1', 'landscape', [free]).children).toEqual([free]);
    });
});
