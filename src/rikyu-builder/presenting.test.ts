// RB-VER-020-A (docs/quality/TRACEABILITY_MATRIX.md)

import { describe, expect, it } from 'vitest';
import { openingOn, turnView } from './page-turning';
import { presentedSheets, presentKey, standInFor, wayToward } from './presenting';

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
    const on = ['never', 'wide', 'wide', 'wide', 'high', 'high', undefined] as const;

    it('are those for the screen, and those for any', () => {
        expect(presentedSheets(on, false)).toEqual([1, 2, 3, 6]);
        expect(presentedSheets(on, true)).toEqual([4, 5, 6]);
    });

    it('are every one, where none is for the screen', () => {
        expect(presentedSheets(['never', 'wide'], true)).toEqual([0, 1]);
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
