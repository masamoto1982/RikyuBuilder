// RB-VER-026-A (docs/quality/TRACEABILITY_MATRIX.md)

import { describe, expect, it } from 'vitest';
import { cardRect, DEFAULT_ALIGN, DEFAULT_STYLE, duplicateCards, FULL_SMOOTHING, readSavedCards, resizeCard, saveCards, type Card } from './card-model';
import { toPixels, turnCards, type LineHolds, type Point } from './drawing';
import { betweenShapes, followShapes, letGo, movedOff, nearestOnOutline, shapesOfLine, takeEnds, takenEnds, turnsHolds, type Joining } from './line-ends';
import { readHolds } from './line-holds';
import { artOf } from './symbol-art';
import { brokenLink, symbolOf } from './symbols';

/** A shape of `columns` by `rows` squares. */
const box = (id: string, x: number, y: number, more: Partial<Card> = {}): Card =>
    ({ id, name: id, x, y, rows: 10, columns: 10, corners: 4, align: DEFAULT_ALIGN, style: DEFAULT_STYLE, cell: null, ...more });
/** A line through `points` of the page, its box from the page's corner to (800, 600). */
const line = (points: readonly Point[], on?: LineHolds, more: Partial<Card> = {}): Card =>
    box('line', 0, 0, { name: '', rows: 75, columns: 100, style: { ...DEFAULT_STYLE, fill: 'none', line: 'black' }, line: { points: points.map(([x, y]) => [x / 800, y / 600]), arrows: 'none', free: true, ...(on ? { on } : {}) }, ...more });
const runs = (card: Card): number[][] => toPixels([card.line!.points], cardRect(card))[0]!.map((point) => point.map((at) => Math.round(at * 10) / 10));
const near = (shapes: readonly Card[], more: Partial<Joining> = {}): Joining => ({ shapes, room: { x: 8, y: 8, width: 1000, height: 700 }, grid: { x: 0, y: 0 }, scale: 1, ...more });

describe('an end of a line near a shape', () => {
    const a = box('a', 80, 80);
    it('is taken onto its outline and held there; one further off stays free', () => {
        const made = takeEnds(line([[167, 121], [230, 150], [300, 131]]), near([a]));
        expect(runs(made)[0]).toEqual([160, 121]);
        expect(runs(made)[2]).toEqual([300, 131]);
        expect(made.line!.on).toEqual({ start: { shape: 'a', at: [1, 0.5125] } });
        const off = takeEnds(line([[171, 121], [230, 150], [300, 131]]), near([a]));
        expect(off.line).not.toHaveProperty('on');
        expect(runs(off)[0]).toEqual([171, 121]);
        // The reach is the screen's: a page drawn at half its size is reached over twice as many of its pixels.
        expect(takeEnds(line([[171, 121], [230, 150], [300, 131]]), near([a], { scale: 2 })).line!.on!.start!.shape).toBe('a');
    });

    it('is taken from inside it too, and onto the nearer of two, the one in front of two alike', () => {
        expect(takenEnds([[153, 121], [120, 100]], near([a])).start!.at).toEqual([160, 121]);
        const b = box('b', 170, 80);
        expect(takenEnds([[166, 121], [150, 300]], near([a, b])).start!.hold.shape).toBe('b');
        expect(takenEnds([[165, 121], [150, 300]], near([a, b])).start!.hold.shape).toBe('b');
        expect(takenEnds([[164, 121], [150, 300]], near([a, b])).start!.hold.shape).toBe('a');
    });

    it('stays level, upright or at 45 degrees where it was drawn so, and on the grid where it lies a square off', () => {
        const round = box('round', 80, 80, { corners: 1 });
        // A level run goes on level to the circle, not square to it.
        const { start } = takenEnds([[160, 104], [240, 104]], near([round]));
        expect(start!.at[1]).toBe(104);
        expect(Math.hypot(start!.at[0] - 120, start!.at[1] - 120)).toBeCloseTo(40, 1);
        expect(takenEnds([[168, 120], [240, 120]], near([a])).start).toBeNull();
        expect(takenEnds([[160, 120], [240, 120]], near([a])).start!.at).toEqual([160, 120]);
        // Along an edge beside it, it meets nothing; laid on the edge itself, it is on it.
        expect(takenEnds([[120, 75], [240, 75]], near([a])).start).toBeNull();
        expect(takenEnds([[120, 80], [240, 80]], near([a])).start!.hold.shape).toBe('a');
    });

    it('is not taken out of the room the line may run in, nor are both ends of a short one to one place', () => {
        expect(takenEnds([[92, 121], [140, 150]], near([a], { room: { x: 88, y: 88, width: 64, height: 64 } })).start).toBeNull();
        const short = takenEnds([[163, 120.5], [175, 131], [163, 122]], near([a]));
        expect([short.start === null, short.end === null]).toEqual([false, true]);
        expect(takenEnds([[163, 121]], near([a]))).toEqual({ start: null, end: null });
    });

    it('leads what is near it along, and leaves the rest where it was drawn', () => {
        const made = takeEnds(line([[166, 121], [184, 130], [300, 300]]), near([a]));
        expect(runs(made)[0]).toEqual([160, 121]);
        expect(runs(made)[1]![0]).toBeGreaterThan(178);
        expect(runs(made)[1]![0]).toBeLessThan(184);
        expect(runs(made)[2]).toEqual([300, 300]);
    });
});

describe('a held line', () => {
    const between = (): { a: Card; b: Card; held: Card } => {
        const [a, b] = [box('a', 80, 80), box('b', 320, 240)];
        return { a, b, held: takeEnds(line([[160, 120], [360, 120], [360, 240]]), near([a, b])) };
    };

    it('goes where its shapes go, its level and upright runs staying so, and comes back with them', () => {
        const { a, b, held } = between();
        const was = structuredClone(held);
        expect(shapesOfLine(held)).toEqual(['a', 'b']);
        expect(followShapes([a, b, held])).toBe(false);
        a.y += 40;
        b.x += 80;
        expect(followShapes([a, b, held])).toBe(true);
        expect(runs(held)).toEqual([[160, 160], [440, 160], [440, 240]]);
        a.y -= 40;
        b.x -= 80;
        followShapes([a, b, held]);
        expect(runs(held)).toEqual(runs(was));
        // Both moved alike, it is moved as it is.
        for (const each of [a, b]) each.x += 16;
        followShapes([a, b, held]);
        expect(runs(held)).toEqual([[176, 120], [376, 120], [376, 240]]);
    });

    it('with one end held is brought along by it, its other end staying', () => {
        const a = box('a', 80, 80);
        const held = takeEnds(line([[160, 121], [250, 170], [400, 131]]), near([a]));
        a.x += 40;
        followShapes([a, held]);
        expect(runs(held)[0]).toEqual([200, 121]);
        expect(runs(held)[2]).toEqual([400, 131]);
        expect(runs(held)[1]![0]).toBeGreaterThan(250);
        // Level, with nothing upright to take it up, it slants.
        const flat = takeEnds(line([[200, 120], [400, 120]]), near([a]));
        a.y += 40;
        followShapes([a, flat]);
        expect(runs(flat)).toEqual([[200, 160], [400, 120]]);
    });

    it('stays at its place of a shape stretched, smoothed, or turned with others', () => {
        const { a, b, held } = between();
        resizeCard(b, 10, 20);
        followShapes([a, b, held]);
        expect(runs(held).at(-1)).toEqual([400, 240]);
        b.smooth = FULL_SMOOTHING;
        b.columns = 10;
        a.smooth = FULL_SMOOTHING;
        followShapes([a, b, held]);
        expect(Math.hypot(runs(held)[0]![0]! - 120, runs(held)[0]![1]! - 120)).toBeCloseTo(40, 0);
        const { a: c, b: d, held: turned } = between();
        const settle = turnsHolds([c, d, turned], [c], { degrees: 90 });
        turnCards([c], { degrees: 90 });
        settle();
        followShapes([c, d, turned]);
        // What was its right side is its foot.
        expect(runs(turned)[0]).toEqual([120, 160]);
        expect(runs(turned).at(-1)).toEqual([360, 240]);
        const whole = between();
        const all = [whole.a, whole.b, whole.held];
        const put = turnsHolds(all, all, { flip: 'horizontal' });
        turnCards(all, { flip: 'horizontal' });
        put();
        const flipped = runs(whole.held);
        followShapes(all);
        expect(runs(whole.held)).toEqual(flipped);
        expect(nearestOnOutline(whole.a, flipped[0] as unknown as Point)).toEqual(flipped[0]);
    });

    it('is let go of by a shape deleted, staying where it is, and by one it is moved off', () => {
        const { a, b, held } = between();
        const was = runs(held);
        expect(movedOff([held, a])).toEqual([]);
        expect(movedOff([held])).toEqual([held]);
        expect([betweenShapes(held, new Set(['a', 'b'])), betweenShapes(held, new Set(['a']))]).toEqual([true, false]);
        expect(followShapes([b, held])).toBe(true);
        expect(runs(held)).toEqual(was);
        expect(Object.keys(held.line!.on!)).toEqual(['end']);
        letGo(held);
        expect(held.line).not.toHaveProperty('on');
        expect(followShapes([a, held])).toBe(false);
    });

    it('is saved by its shapes\' names, and copied onto their copies, an end whose shape is not copied being free', () => {
        const { a, b, held } = between();
        let n = 0;
        const id = (): string => `id-${(n += 1)}`;
        const inner = { ...structuredClone(held), id: 'inner', parent: 'a', line: { ...held.line!, on: { start: { shape: 'b', at: [0, 0] as Point } } } };
        const saved = JSON.parse(JSON.stringify(saveCards([a, b, held, inner]))) as Record<string, unknown>[];
        const read = readSavedCards(saved, id);
        const named = (name: string): string => read.find((card) => card.name === name)!.id;
        const top = read.find((card) => card.line && !card.parent)!;
        expect(top.line!.on!.start!.shape).toBe(named('a'));
        expect(top.line!.on!.end!.shape).toBe(named('b'));
        // A line in one shape may be held by one outside it.
        expect(read.find((card) => card.line && card.parent)!.line!.on).toEqual({ start: { shape: named('b'), at: [0, 0] } });
        const copies = duplicateCards([a, b, held], [a, held], id, { x: 0, y: 0, width: 800, height: 600 })!;
        const copy = copies.find((card) => card.line)!;
        expect(copy.line!.on).toEqual({ start: { ...held.line!.on!.start, shape: copies.find((card) => !card.line)!.id } });
    });

    it('reads holds that are none as none', () => {
        for (const value of [undefined, 1, {}, { start: 'a' }, { start: { shape: 1, at: [0, 0] } }, { end: { shape: 'a', at: [0] } }, { end: { shape: 'a', at: [0, '1'] } }]) expect(readHolds(value)).toBeUndefined();
        expect(readHolds({ start: null, end: { shape: 'a', at: [-1, 2] } })).toEqual({ end: { shape: 'a', at: [0, 1] } });
    });

    it('is held by the same shapes in a symbol, and by theirs once its link is broken, however it was turned', () => {
        const { a, b, held } = between();
        held.smooth = 2;
        let n = 0;
        const id = (): string => `id-${(n += 1)}`;
        const symbol = symbolOf('kanji', [0.5, 1], [a, b, held], id);
        const own = symbol.cards.find((card) => card.line)!;
        expect(shapesOfLine(own)).toEqual([symbol.cards[0]!.id, symbol.cards[1]!.id]);
        const art = artOf(symbol.cards, symbol.base)!;
        const placed = box('placed', 80, 80, { rows: 40, columns: 40, symbol: { name: 'kanji', turn: 90, flip: false } });
        const apart = brokenLink(placed, symbol, art, 'g', id, (name) => name);
        const loose = apart.find((card) => card.line)!;
        const was = runs(loose);
        followShapes(apart);
        runs(loose).forEach((point, i) => point.forEach((at, axis) => expect(Math.abs(at - was[i]![axis]!)).toBeLessThan(1)));
        expect(shapesOfLine(loose)).toHaveLength(2);
        // At its own size it keeps its smoothing to be taken back; a line between shapes from before goes along, between theirs.
        const older = box('older', 160, 120, { name: '', line: { points: [[0, 0], [1, 1]], arrows: 'none', from: 'a', to: 'b' } });
        const mixed = symbolOf('kanji2', [0.5, 1], [a, b, held, older, line([[100, 300], [200, 340]])], id);
        const whole = artOf(mixed.cards, mixed.base)!;
        const same = brokenLink(box('same', 80, 80, { rows: whole.box.height / 8, columns: whole.box.width / 8, symbol: { name: 'kanji2', turn: 0, flip: false } }), mixed, whole, 'g', id, (name) => name);
        expect(same.filter((card) => card.line).map((card) => [card.smooth, shapesOfLine(card).length])).toEqual([[2, 2], [undefined, 2], [undefined, 0]]);
    });
});
