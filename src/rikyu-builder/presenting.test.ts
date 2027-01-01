// RB-VER-020-A (docs/quality/TRACEABILITY_MATRIX.md)

import { describe, expect, it } from 'vitest';
import type { Orientation } from './card-model';
import { openingOn as openingOf, presentedSheets, presentKey, standInFor, turnOpening as turnOf, wayToward } from './presenting';

type Standing = readonly Orientation[];
const all = (standing: Standing): number[] => standing.map((_, index) => index);
const openingOn = (index: number, standing: Standing, alone: boolean): ReturnType<typeof openingOf> => openingOf(index, all(standing), standing, alone);
const turnOpening = (view: Parameters<typeof turnOf>[0], way: -1 | 1, standing: Standing, alone: boolean): ReturnType<typeof turnOf> =>
    turnOf(view, way, all(standing), standing, alone);
const high = (count: number): Orientation[] => Array.from({ length: count }, () => 'portrait');
const places = (standing: readonly Orientation[], alone = false): string[] => {
    const seen: string[] = [];
    for (let view = openingOn(0, standing, alone), next: typeof view | null = view; next; next = turnOpening(view, 1, standing, alone)) {
        view = next;
        seen.push(view.beside === 0 ? `${view.active}` : [view.active, view.active + view.beside].join('+'));
    }
    return seen;
};

describe('presenting the sheets', () => {
    it('shows sheets lying wide one at a time, as slides', () => {
        expect(places(['landscape', 'landscape', 'landscape'])).toEqual(['0', '1', '2']);
    });

    it('shows sheets standing high as a bound book opens', () => {
        expect(places(high(5))).toEqual(['0', '1+2', '3+4']);
        expect(places(high(4))).toEqual(['0', '1+2', '3']);
        expect(places(['landscape', 'portrait', 'portrait', 'portrait', 'landscape'])).toEqual(['0', '1', '2+3', '4']);
    });

    it('shows each alone where two do not fit', () => {
        expect(places(high(3), true)).toEqual(['0', '1', '2']);
    });

    it('turns back to the first sheet of the opening before, whichever is worked on', () => {
        expect(turnOpening({ active: 4, beside: -1 }, -1, high(5), false)).toEqual({ active: 1, beside: 1 });
        expect(turnOpening({ active: 3, beside: 1 }, -1, high(5), false)).toEqual({ active: 1, beside: 1 });
        expect(turnOpening({ active: 1, beside: 1 }, 1, high(5), false)).toEqual({ active: 3, beside: 1 });
    });

    it('goes nowhere past either end, and adds no sheet', () => {
        expect(turnOpening(openingOn(0, high(3), false), -1, high(3), false)).toBeNull();
        expect(turnOpening(openingOn(2, high(3), false), 1, high(3), false)).toBeNull();
    });

    it('opens on the sheet worked on, with the one it faces', () => {
        expect(openingOn(2, high(3), false)).toEqual({ active: 2, beside: -1 });
        expect(openingOn(1, high(3), false)).toEqual({ active: 1, beside: 1 });
    });

    it('reads its keys, and no other', () => {
        expect(['Escape', 'ArrowLeft', 'PageDown', 'a', 'constructor'].map(presentKey)).toEqual(['end', 'left', 'forward', null, null]);
    });

    it('turns toward a side as the sheets run', () => {
        expect([wayToward('right', false), wayToward('left', false), wayToward('right', true), wayToward('left', true)]).toEqual([1, -1, -1, 1]);
    });
});

describe('which sheets are presented', () => {
    // A script, a book of three pages for a wide screen, and two for a phone.
    const on = ['never', 'wide', 'wide', 'wide', 'high', 'high', undefined] as const;

    it('are those for the screen, and those for any', () => {
        expect(presentedSheets(on, false)).toEqual([1, 2, 3, 6]);
        expect(presentedSheets(on, true)).toEqual([4, 5, 6]);
    });

    it('are every one, where none is for the screen', () => {
        expect(presentedSheets(['never', 'wide'], true)).toEqual([0, 1]);
    });

    it('are bound as a book of their own, whatever stands high before them', () => {
        const standing = high(6);
        // The sheet at 0 is not presented: the one at 1 is the cover.
        expect(openingOf(1, [1, 2, 3], standing, false)).toEqual({ active: 1, beside: 0 });
        expect(turnOf({ active: 1, beside: 0 }, 1, [1, 2, 3], standing, false)).toEqual({ active: 2, beside: 1 });
        expect(turnOf({ active: 2, beside: 1 }, 1, [1, 2, 3], standing, false)).toBeNull();
        expect(turnOf({ active: 2, beside: 1 }, -1, [1, 2, 3], standing, false)).toEqual({ active: 1, beside: 0 });
    });

    it('are turned over those between them, and face only one next to them in the workbook', () => {
        expect(turnOf({ active: 0, beside: 0 }, 1, [0, 2, 4], high(5), false)).toEqual({ active: 2, beside: 0 });
        expect(turnOf({ active: 4, beside: 0 }, -1, [0, 2, 4], high(5), false)).toEqual({ active: 2, beside: 0 });
    });

    it('start at the next one from a sheet not among them, or the last', () => {
        expect(standInFor(0, [], [1, 2, 3])).toBe(1);
        expect(standInFor(2, [], [1, 2, 3])).toBe(2);
        expect(standInFor(5, [], [1, 2, 3])).toBe(3);
    });

    it('keep the place as far through when the screen is turned', () => {
        const [wide, tall] = [[1, 2, 3, 4, 5], [6, 7, 8]];
        expect([1, 3, 5].map((index) => standInFor(index, wide, tall))).toEqual([6, 7, 8]);
        expect([6, 7, 8].map((index) => standInFor(index, tall, wide))).toEqual([1, 3, 5]);
        expect(standInFor(1, [1], tall)).toBe(6);
    });
});
