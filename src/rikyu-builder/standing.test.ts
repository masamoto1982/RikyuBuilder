// RB-VER-027-B (docs/quality/TRACEABILITY_MATRIX.md)
//
// Symbols standing on the ground of a picture: as large as their foot is far
// from the horizon, moved or with the horizon moved; back as they were when
// put back; never at the horizon nor over it; the further off behind; and
// symbols like any other once there is no ground.

import { describe, expect, it } from 'vitest';
import { cardRect, DEFAULT_STYLE, innerTrim, newCard, readSavedCards, rectHolds, saveCards, type Card } from './card-model';
import { turnCards, type Point } from './drawing';
import { belowHorizon, type Perspective } from './perspective';
import { dragPoint, footOf, horizonRound, placePerspective } from './perspective-placing';
import { drivenStanding, keepStanding, movingStanding, setStanding, settleAll, settled, standingApart, standingOf, stoodAnew, stood, stretchedStanding, turnedStanding } from './standing';
import { artOf, pointPlaced, spotBox, symbolScale, turnedSymbol } from './symbol-art';

const shape = (name: string, x: number, y: number, columns: number, rows: number, parent?: string): Card =>
    Object.assign(newCard([], name), { id: name, name, x, y, columns, rows, ...(parent ? { parent } : {}) });
/** A figure 32 by 96, its foot the middle of its bottom edge. */
const ART = artOf([{ ...shape('body', 0, 0, 4, 12), style: { ...DEFAULT_STYLE, fill: 'blue-1', line: 'none' } }], [0.5, 1])!;
const artOfAll = (card: Card): typeof ART | null => (card.symbol ? ART : null);
const placed = (name: string, x: number, y: number, parent = 'koma'): Card => ({ ...shape(name, x, y, 4, 12, parent), symbol: { name: 'nagi', turn: 0, flip: false } });
const LEVEL: Perspective = { points: [[500, 200]], lines: 12 };
/** A frame 800 by 640 at (80, 80) with its horizon at 200, and figures in it, all standing. */
const scene = (figures: Card[], perspective: Perspective = LEVEL): Card[] => {
    const koma = shape('koma', 80, 80, 100, 80);
    const cards = [koma, ...figures];
    placePerspective(koma, cards, perspective);
    setStanding(figures, cards, artOfAll, true);
    return cards;
};
const scaleOf = (card: Card): number => card.symbol!.stands!.scale;
const named = (cards: readonly Card[], name: string): Card => cards.find((card) => card.name === name)!;
const moved = (cards: Card[], name: string, dx: number, dy: number): void => {
    const card = named(cards, name);
    card.x += dx;
    card.y += dy;
    settleAll(cards, artOfAll);
};
const roomOf = (cards: readonly Card[]) => (): ReturnType<typeof cardRect> => innerTrim(cardRect(named(cards, 'koma')));

describe('a symbol standing', () => {
    it('is stood as large as it is and where it is', () => {
        const cards = scene([placed('hito', 400, 304)]);
        const hito = named(cards, 'hito');
        expect(hito).toMatchObject({ x: 400, y: 304, columns: 4, rows: 12 });
        expect(hito.symbol!.stands).toEqual({ scale: 1, foot: [16, 96], from: { scale: 1, off: 200 } });
    });
    it('is as large as its foot is far from the horizon, exactly, its box only holding it', () => {
        const cards = scene([placed('hito', 400, 304)]);
        for (const [dy, off] of [[-40, 160], [-48, 112], [-8, 104], [200, 304]] as const) {
            moved(cards, 'hito', 0, dy);
            const hito = named(cards, 'hito');
            expect(footOf(hito)).toEqual([416, 200 + off]);
            expect(scaleOf(hito)).toBeCloseTo(off / 200, 12);
            const held = spotBox({ ...ART, edge: 0 }, { x: 416, y: 200 + off, anchor: ART.base, scale: off / 200, turn: 0, flip: false });
            expect(rectHolds(cardRect(hito), held)).toBe(true);
            expect([hito.x % 8, hito.y % 8]).toEqual([0, 0]);
            expect(hito.columns * 8 - held.width).toBeLessThan(16);
        }
    });
    it('is as it was, to the last bit, once back where it was, however it went', () => {
        const cards = scene([{ ...placed('hito', 408, 312), columns: 5, rows: 13 }]);
        const before = structuredClone(named(cards, 'hito'));
        let [x, y] = [0, 0];
        for (let n = 1; n < 60; n += 1) {
            const [dx, dy] = [8 * ((n * 7) % 11 - 5), 8 * ((n * 5) % 9 - 4)];
            if (y + dy < -150 || y + dy > 200) continue;
            [x, y] = [x + dx, y + dy];
            moved(cards, 'hito', dx, dy);
        }
        moved(cards, 'hito', -x, -y);
        expect(named(cards, 'hito')).toEqual(before);
    });
    it('goes by the horizon when that is moved, its foot staying, and stops it short of its foot', () => {
        const cards = scene([placed('hito', 400, 304)]);
        const koma = named(cards, 'koma');
        const to = (y: number): Card => {
            dragPoint(koma, cards, 0, [500, y], false);
            settleAll(cards, artOfAll);
            return named(cards, 'hito');
        };
        const before = structuredClone(named(cards, 'hito'));
        expect(scaleOf(to(300))).toBe(0.5);
        expect(footOf(to(100))).toEqual([416, 400]);
        expect(scaleOf(named(cards, 'hito'))).toBe(1.5);
        to(900);
        expect(horizonRound(named(cards, 'hito'), cards)!.through[1]).toBe(392);
        expect(scaleOf(named(cards, 'hito'))).toBeCloseTo(8 / 200, 12);
        expect(to(200)).toEqual(before);
    });
    it('hangs from above the horizon by the same rule, and by one that leans', () => {
        const cards = scene([placed('hang', 400, 88)], { points: [[500, 400]], lines: 12 });
        expect(scaleOf(named(cards, 'hang'))).toBe(1);
        moved(cards, 'hang', 0, 104);
        expect(scaleOf(named(cards, 'hang'))).toBeCloseTo(112 / 216, 12);
        // The horizon comes up no nearer its foot than it may come down to one standing.
        dragPoint(named(cards, 'koma'), cards, 0, [500, 90], false);
        expect(horizonRound(named(cards, 'hang'), cards)!.through[1]).toBe(296);
        const leaning = scene([placed('hito', 400, 404)], { points: [[500, 200]], lines: 12, tilt: 20 });
        const off = (card: Card): number => belowHorizon(horizonRound(card, leaning)!, footOf(card)!);
        const was = off(named(leaning, 'hito'));
        moved(leaning, 'hito', 80, -40);
        expect(scaleOf(named(leaning, 'hito'))).toBeCloseTo(off(named(leaning, 'hito')) / was, 12);
        expect(off(named(leaning, 'hito'))).toBeCloseTo(was - 40 * Math.cos(Math.PI / 9) - 80 * Math.sin(Math.PI / 9), 9);
    });
    it('is drawn behind those nearer, in the places they have among the shapes', () => {
        const cards = scene([placed('near', 600, 404), shape('hako', 200, 200, 4, 4, 'koma'), placed('far', 400, 204), placed('mid', 500, 304)]);
        expect(settleAll(cards, artOfAll)).toBe(true);
        expect(cards.map((card) => card.name)).toEqual(['koma', 'far', 'hako', 'mid', 'near']);
        expect(settleAll(cards, artOfAll)).toBe(false);
    });
    it('cannot be stood at the horizon, nor where there is none', () => {
        const cards = scene([placed('at', 400, 108), placed('off', 1200, 300, undefined)]);
        delete named(cards, 'off').parent;
        expect(named(cards, 'at').symbol!.stands).toBeUndefined();
        expect(setStanding([named(cards, 'at')], cards, artOfAll, true).map((card) => card.name)).toEqual(['at']);
        expect(standingOf([named(cards, 'off')], cards)).toBeNull();
        expect(standingOf([named(cards, 'at'), named(cards, 'off')], cards)).toMatchObject({ all: false, grounded: [{ name: 'at' }] });
        expect(stood(named(cards, 'off'), ART, cards)).toBeNull();
        const edges = scene([placed('hito', 400, 304)], { edges: [[200, 200], [400, 180], [200, 300], [400, 320]], lines: 8 });
        expect(standingOf(edges, edges)).toBeNull();
    });
    it('is a symbol as any other once its ground is gone, or it is told to be, as large as the grid has it', () => {
        const cards = scene([placed('hito', 400, 304)]);
        moved(cards, 'hito', 0, -100);
        expect(scaleOf(named(cards, 'hito'))).toBe(0.5);
        delete named(cards, 'koma').perspective;
        settleAll(cards, artOfAll);
        const hito = named(cards, 'hito');
        expect(hito.symbol).toEqual({ name: 'nagi', turn: 0, flip: false });
        expect(hito).toMatchObject({ columns: 2, rows: 6 });
        const [, y] = pointPlaced(ART, hito, hito.symbol!, ART.base);
        expect(Math.abs(y - 300)).toBeLessThanOrEqual(4);
        const again = scene([placed('hito', 400, 304)]);
        setStanding([named(again, 'hito')], again, artOfAll, false);
        expect(named(again, 'hito')).toMatchObject({ x: 400, y: 304, columns: 4, rows: 12, symbol: { name: 'nagi' } });
        expect(named(again, 'hito').symbol!.stands).toBeUndefined();
    });
});

describe('a symbol standing, worked by hand', () => {
    it('is held off the horizon and, grown, within its frame, as it is moved', () => {
        const cards = scene([placed('hito', 400, 304)]);
        const move = movingStanding([named(cards, 'hito')], cards, artOfAll, roomOf(cards));
        expect(move([8, -40])).toMatchObject({ by: [8, -40] });
        expect(move([0, -400]).by).toEqual([0, -192]);
        expect(scaleOf(move([0, -400]).stood.get('hito')!)).toBeCloseTo(8 / 200, 12);
        // The frame's room ends at 712, and it is twice as tall 200 further down.
        const down = move([0, 800]);
        expect(down.by).toEqual([0, 312]);
        expect(rectHolds(roomOf(cards)(), cardRect(down.stood.get('hito')!))).toBe(true);
        const aside = move([1000, 0]);
        expect(aside.by[1]).toBe(0);
        expect(rectHolds(roomOf(cards)(), cardRect(aside.stood.get('hito')!))).toBe(true);
    });
    it('goes along with its frame, as large', () => {
        const cards = scene([placed('hito', 400, 304)]);
        const move = movingStanding(cards, cards, artOfAll, roomOf(cards));
        expect(move([16, 48])).toMatchObject({ by: [16, 48] });
        expect(scaleOf(move([16, 48]).stood.get('hito')!)).toBe(1);
    });
    it('stretched, is worked out from the size it is given', () => {
        const cards = scene([placed('hito', 400, 304)]);
        moved(cards, 'hito', 0, -100);
        const now = stretchedStanding(named(cards, 'hito'), ART, 'ne', 16, 0, cards)!;
        // Its foot goes with its box, the corner across from the handle staying put.
        expect(scaleOf(now)).toBe(1);
        expect(footOf(now)).toEqual([424, 300]);
        Object.assign(named(cards, 'hito'), now);
        expect(settleAll(cards, artOfAll)).toBe(false);
        moved(cards, 'hito', 0, 100);
        expect(scaleOf(named(cards, 'hito'))).toBe(2);
        for (const [at, dx, dy, scale] of [['e', 32, 0, 3], ['s', 0, 96, 3], ['w', 32, 0, 1], ['n', 0, 96, 1]] as const) {
            expect(scaleOf(stretchedStanding(named(cards, 'hito'), ART, at, dx, dy, cards)!)).toBeCloseTo(scale, 9);
        }
        expect(stretchedStanding(named(cards, 'hito'), ART, 's', 0, -191, cards)).toBeNull();
        expect(stretchedStanding(named(cards, 'hito'), ART, 's', 0, -900, cards)).toBeNull();
    });
    it('turned, by itself or with its frame, is as large as it was', () => {
        for (const how of [{ degrees: 30 }, { degrees: 180 }, { flip: 'vertical' }, { flip: 'horizontal' }] as const) {
            const cards = scene([placed('hito', 400, 304)]);
            moved(cards, 'hito', 0, -100);
            const hito = named(cards, 'hito');
            const middle = (card: Card): Point => pointPlaced(ART, card, card.symbol!, [ART.box.x + 16, ART.box.y + 48]);
            const before = middle(hito);
            turnCards([hito], how, (card, _middle, turn, move) => void Object.assign(card, turnedStanding(card, ART, turnedSymbol(card.symbol!, turn), move)));
            stoodAnew([hito], cards, artOfAll);
            settleAll(cards, artOfAll);
            expect(scaleOf(hito)).toBe(0.5);
            // About the middle of its box, which holds the picture to within a square.
            expect(Math.hypot(middle(hito)[0] - before[0], middle(hito)[1] - before[1])).toBeLessThan(12);
        }
    });
    it('moved by an effect is as large as it is there, and sized by one fills its box', () => {
        const cards = scene([placed('hito', 400, 304)]);
        const hito = named(cards, 'hito');
        expect(scaleOf(drivenStanding({ ...hito, y: 204 }, hito, ART, cards))).toBe(0.5);
        const sized = drivenStanding({ ...hito, rows: 24, columns: 8 }, hito, ART, cards);
        expect(symbolScale(ART, sized.symbol!, 64, 192)).toBe(2);
    });
});

describe('a symbol standing, copied', () => {
    /** `names` copied as Duplicate lays them: on the sheet, in no shape. */
    const copied = (cards: Card[], ...names: string[]): Card[] => {
        const originals = names.map((name) => named(cards, name));
        const copies = originals.map(({ parent: _parent, ...card }): Card => ({ ...card, id: `${card.id}2`, name: `${card.name}2`, x: 0, y: 0 }));
        const stood = standingApart(originals, cards);
        cards.push(...copies);
        keepStanding(stood, originals, copies, cards, artOfAll, roomOf(cards));
        return copies;
    };
    it('stays in its shape, beside it, as large, and grows and shrinks as it does', () => {
        const cards = scene([placed('hito', 400, 304)]);
        const [copy] = copied(cards, 'hito');
        expect(copy).toMatchObject({ x: 432, y: 304, columns: 4, rows: 12, parent: 'koma', symbol: named(cards, 'hito').symbol });
        expect(settleAll(cards, artOfAll)).toBe(false);
        moved(cards, 'hito2', 0, -100);
        expect(scaleOf(copy!)).toBe(0.5);
        expect(cards.map((card) => card.name)).toEqual(['koma', 'hito2', 'hito']);
    });
    it('is laid clear of the others, on the left where the right has no room, and behind what is before them', () => {
        const cards = scene([placed('hito', 832, 304), placed('tomo', 800, 304)]);
        cards.push(shape('kotoba', 400, 100, 4, 4, 'koma'));
        expect(copied(cards, 'hito')[0]).toMatchObject({ x: 768, parent: 'koma' });
        expect(cards.at(-1)!.name).toBe('kotoba');
    });
    it('goes with the others copied, as far apart', () => {
        const cards = scene([placed('hito', 400, 304), placed('tomo', 440, 320)]);
        expect(copied(cards, 'hito', 'tomo').map(({ x, y }) => [x, y])).toEqual([[472, 304], [512, 320]]);
    });
    it('lies over the others where there is no clear place, a square off', () => {
        const cards = scene([placed('hito', 400, 304)]);
        Object.assign(named(cards, 'koma'), { x: 376, columns: 10 });
        expect(copied(cards, 'hito')[0]).toMatchObject({ x: 408, parent: 'koma' });
    });
    it('is laid as any shape is when nothing beside it is in the room, its shape is copied too, or it does not stand', () => {
        const tight = scene([placed('hito', 400, 304)]);
        Object.assign(named(tight, 'koma'), { x: 392, columns: 6 });
        expect(copied(tight, 'hito')[0]!.parent).toBeUndefined();
        const whole = scene([placed('hito', 400, 304)]);
        expect(copied(whole, 'koma', 'hito')[1]).toMatchObject({ x: 0, y: 0 });
        const flat = scene([placed('hito', 400, 304)]);
        setStanding([named(flat, 'hito')], flat, artOfAll, false);
        expect(copied(flat, 'hito')[0]!.parent).toBeUndefined();
    });
});

describe('a symbol standing, pasted', () => {
    /** What Copy takes of `hito`, and Paste then lays. */
    const copiedOf = (cards: Card[]): (() => Card) => {
        const taken = [named(cards, 'hito')];
        const stood = structuredClone(standingApart(taken, cards));
        const originals = structuredClone(taken);
        let count = 0;
        return () => {
            count += 1;
            const { parent: _parent, ...card } = originals[0]!;
            const copy: Card = { ...card, id: `p${count}`, name: `p${count}`, x: 0, y: 0 };
            cards.push(copy);
            keepStanding(stood, originals, [copy], cards, artOfAll, roomOf(cards));
            return copy;
        };
    };
    it('stands where it stood once cut, in its own place among the others, and the next one beside it', () => {
        const cards = scene([placed('hito', 400, 304), placed('tomo', 600, 304)]);
        cards.push(shape('kotoba', 400, 100, 4, 4, 'koma'));
        const paste = copiedOf(cards);
        cards.splice(cards.indexOf(named(cards, 'hito')), 1);
        expect(paste()).toMatchObject({ x: 400, y: 304, parent: 'koma' });
        expect(cards.at(-1)!.name).toBe('kotoba');
        expect(paste()).toMatchObject({ x: 432, y: 304, parent: 'koma' });
        cards.splice(0, cards.length, named(cards, 'koma'), named(cards, 'kotoba'));
        expect(paste()).toMatchObject({ x: 400, parent: 'koma' });
        expect(cards.at(-1)!.name).toBe('p3');
    });
    it('goes along with its shape moved since, and is as large as the horizon then has it', () => {
        const cards = scene([placed('hito', 400, 304)]);
        const paste = copiedOf(cards);
        const koma = named(cards, 'koma');
        cards.splice(cards.indexOf(named(cards, 'hito')), 1);
        Object.assign(koma, { x: koma.x + 80, y: koma.y + 16 });
        placePerspective(koma, cards, { points: [[500, 316]], lines: 12 });
        const copy = paste();
        expect(footOf(copy)).toEqual([496, 416]);
        expect(scaleOf(copy)).toBe(0.5);
    });
    it('is laid whole in its shape where that is smaller since, and as any shape where its shape is gone or its foot is over the horizon', () => {
        const small = scene([placed('hito', 400, 304)]);
        const paste = copiedOf(small);
        named(small, 'koma').columns = 30;
        expect(paste()).toMatchObject({ x: 280, parent: 'koma' });
        small.splice(small.indexOf(named(small, 'koma')), 1);
        expect(paste().parent).toBeUndefined();
        const high = scene([placed('hito', 400, 304)]);
        const over = copiedOf(high);
        high.splice(high.indexOf(named(high, 'hito')), 1);
        placePerspective(named(high, 'koma'), high, { points: [[500, 600]], lines: 12 });
        expect(over().parent).toBeUndefined();
    });
    it('is as it was laid where its symbol is not there', () => {
        const cards = scene([placed('hito', 400, 304)]);
        const taken = [named(cards, 'hito')];
        const copy: Card = { ...shape('p1', 0, 0, 4, 12), symbol: taken[0]!.symbol };
        keepStanding(standingApart(taken, cards), taken, [copy], [...cards, copy], () => null, roomOf(cards));
        expect(copy).toMatchObject({ x: 0, y: 0 });
        expect(copy.parent).toBeUndefined();
    });
    it('grown out of the room of its shape is laid beside it all the same', () => {
        const cards = scene([placed('hito', 400, 304)]);
        placePerspective(named(cards, 'koma'), cards, { points: [[500, -1000]], lines: 12 });
        settleAll(cards, artOfAll);
        expect(rectHolds(roomOf(cards)(), cardRect(named(cards, 'hito')))).toBe(false);
        expect(copiedOf(cards)()).toMatchObject({ parent: 'koma', rows: named(cards, 'hito').rows });
    });
});

describe('a symbol standing, kept', () => {
    it('is read back as it was, grown out of its frame too', () => {
        const cards = scene([placed('hito', 88, 304)]);
        dragPoint(named(cards, 'koma'), cards, 0, [500, 60], false);
        dragPoint(named(cards, 'koma'), cards, 0, [500, -900], false);
        settleAll(cards, artOfAll);
        expect(named(cards, 'hito').y).toBeLessThan(80);
        const back = readSavedCards(JSON.parse(JSON.stringify(saveCards(cards))), () => 'new');
        const { x, y, rows, columns, symbol } = named(cards, 'hito');
        expect(named(back, 'hito')).toMatchObject({ x, y, rows, columns, symbol });
    });
    it('is read as one that does not stand where how it stands is not said whole', () => {
        const saved = JSON.parse(JSON.stringify(saveCards([placed('hito', 88, 304, undefined)]))) as { symbol: Record<string, unknown> }[];
        const whole = { scale: 1, foot: [1, 2], from: { scale: 1, off: 3 } };
        const read = (stands: unknown): unknown => readSavedCards([{ ...saved[0], symbol: { ...saved[0]!.symbol, stands } }], () => 'new')[0]!.symbol;
        expect(read(whole)).toMatchObject({ stands: whole });
        for (const broken of [null, 3, {}, { ...whole, scale: 0 }, { ...whole, scale: 'a' }, { ...whole, foot: [1] }, { ...whole, foot: [1, null] }, { ...whole, from: null }, { ...whole, from: { scale: 1, off: 0 } }, { ...whole, from: { scale: -1, off: 1 } }]) {
            expect(read(broken)).toEqual({ name: 'nagi', turn: 0, flip: false });
        }
    });
    it('whose symbol is not there is left as it is', () => {
        const cards = scene([placed('hito', 400, 304)]);
        named(cards, 'hito').y -= 40;
        expect(settleAll(cards, () => null)).toBe(false);
        expect(settled(named(cards, 'hito'), ART, cards).symbol!.stands!.scale).toBeCloseTo(0.8, 12);
    });
});
