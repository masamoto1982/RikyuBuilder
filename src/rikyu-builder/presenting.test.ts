// RB-VER-020-A (docs/quality/TRACEABILITY_MATRIX.md)

import { describe, expect, it } from 'vitest';
import { openingOn, turnView } from './page-turning';
import { presentedSheets, presentKey, screenOf, standInFor, wayToward, WIDE_SCREEN, type PresentedOn } from './presenting';

describe('presenting the sheets', () => {
    it('reads its keys, and no other', () => {
        expect(['Escape', 'ArrowLeft', 'ArrowDown', 'ArrowUp', ' ', 'PageDown', 'a', 'constructor'].map((key) => presentKey(key)))
            .toEqual(['end', 'left', 'down', 'up', 'down', 'forward', null, null]);
    });

    it('reads Shift with Space alone, which then turns back', () => {
        expect([' ', 'ArrowDown', 'Escape'].map((key) => presentKey(key, true))).toEqual(['up', null, null]);
    });

    it('turns toward a side as the sheets run', () => {
        expect([wayToward('right', false), wayToward('left', false), wayToward('right', true), wayToward('left', true)]).toEqual([1, -1, -1, 1]);
    });
});

describe('which sheets are presented', () => {
    // A script, a book of three pages for a wide screen, and two for a phone.
    const on = (['never', 'wide', 'wide', 'wide', 'high', 'high', undefined] as const).map((presentOn): PresentedOn => (presentOn ? { presentOn } : {}));
    const HIGH = { high: true, small: false };

    it('are those for the screen, and those for any', () => {
        // Said of no size, they are the same on a large screen and a small one.
        for (const small of [false, true]) {
            expect(presentedSheets(on, { high: false, small })).toEqual([1, 2, 3, 6]);
            expect(presentedSheets(on, { high: true, small })).toEqual([4, 5, 6]);
        }
    });

    it('are every one, where none is for the screen', () => {
        expect(presentedSheets([{ presentOn: 'never' }, { presentOn: 'wide' }], HIGH)).toEqual([0, 1]);
    });

    it('are those for its size too: one workbook laid out for a computer, and a phone held either way', () => {
        const sheets: PresentedOn[] = [{ presentOn: 'wide', presentSize: 'large' }, { presentOn: 'high' }, { presentOn: 'wide', presentSize: 'small' }, { presentSize: 'large' }, {}, { presentOn: 'never', presentSize: 'small' }];
        expect([[1400, 1000], [390, 844], [844, 390]].map(([width, height]) => presentedSheets(sheets, screenOf(width!, height!)))).toEqual([[0, 3, 4], [1, 4], [2, 4]]);
    });

    it('are those for its way up, where none is for its size', () => {
        const sheets: PresentedOn[] = [{ presentOn: 'wide', presentSize: 'large' }, { presentOn: 'high', presentSize: 'large' }, { presentOn: 'never', presentSize: 'small' }];
        expect(presentedSheets(sheets, screenOf(844, 390))).toEqual([0]);
        expect(presentedSheets(sheets, screenOf(390, 844))).toEqual([1]);
        expect(presentedSheets(sheets.slice(1), WIDE_SCREEN)).toEqual([0, 1]);
    });

    it('call a screen small by its shorter side, 600 pixels or less', () => {
        expect(screenOf(600, 900)).toEqual({ high: true, small: true });
        expect(screenOf(900, 600)).toEqual({ high: false, small: true });
        expect(screenOf(601, 900)).toEqual({ high: true, small: false });
        expect(screenOf(900, 900)).toEqual(WIDE_SCREEN);
    });

    it('are bound as a book of their own, whatever stands high before them', () => {
        // The sheet at 0 is not presented: the one at 1 is the cover.
        const reading = { order: [1, 2, 3], book: [1, 2, 3], standing: Array.from({ length: 6 }, () => 'portrait' as const), alone: false };
        expect(openingOn(1, reading)).toEqual({ active: 1, beside: 0 });
        expect(turnView({ active: 1, beside: 0 }, 1, reading)).toEqual({ active: 2, beside: 1 });
        expect(turnView({ active: 2, beside: 1 }, 1, reading)).toBeNull();
        expect(turnView({ active: 2, beside: 1 }, -1, reading)).toEqual({ active: 1, beside: 0 });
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
