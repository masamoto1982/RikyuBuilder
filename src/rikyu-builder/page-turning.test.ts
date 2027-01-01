// RB-VER-019-A (docs/quality/TRACEABILITY_MATRIX.md)

import { describe, expect, it } from 'vitest';
import { pageRect, type Orientation } from './card-model';
import { anyFacing, facesNext, layOut, openingOn, SHEET_GAP, turnView, type Reading, type SheetView } from './page-turning';

const alone = (active: number): SheetView => ({ active, beside: 0 });
const high = (count: number): Orientation[] => Array.from({ length: count }, () => 'portrait');
const reading = (standing: readonly Orientation[], more: Partial<Reading> = {}): Reading => {
    const all = standing.map((_, index) => index);
    return { order: all, book: all, standing, alone: false, ...more };
};
/** The openings from the first sheet on, each by the places of its sheets. */
const openings = (now: Reading): string[] => {
    const seen: string[] = [];
    for (let view: SheetView | null = openingOn(now.order[0]!, now); view; view = turnView(view, 1, now)) {
        seen.push(view.beside === 0 ? `${view.active}` : `${view.active}+${view.active + view.beside}`);
    }
    return seen;
};

describe('turning the sheets', () => {
    it('goes through sheets lying wide one at a time', () => {
        expect(openings(reading(['landscape', 'landscape', 'landscape']))).toEqual(['0', '1', '2']);
    });

    it('goes through sheets standing high as a bound book opens', () => {
        expect(openings(reading(high(5)))).toEqual(['0', '1+2', '3+4']);
        expect(openings(reading(high(4)))).toEqual(['0', '1+2', '3']);
        expect(openings(reading(['landscape', 'portrait', 'portrait', 'portrait', 'landscape']))).toEqual(['0', '1', '2+3', '4']);
        expect(openings(reading(high(24)))).toHaveLength(13);
    });

    it('shows each alone where two do not fit', () => {
        expect(openings(reading(high(3), { alone: true }))).toEqual(['0', '1', '2']);
    });

    it('turns to the first sheet of an opening, whichever is worked on', () => {
        const now = reading(high(5));
        expect(turnView({ active: 4, beside: -1 }, -1, now)).toEqual({ active: 1, beside: 1 });
        expect(turnView({ active: 3, beside: 1 }, -1, now)).toEqual({ active: 1, beside: 1 });
        expect(turnView({ active: 2, beside: -1 }, 1, now)).toEqual({ active: 3, beside: 1 });
    });

    it('goes nowhere past either end', () => {
        const now = reading(high(3));
        expect(turnView(alone(0), -1, now)).toBeNull();
        expect(turnView({ active: 2, beside: -1 }, 1, now)).toBeNull();
        expect(turnView(alone(0), 1, reading(high(1)))).toBeNull();
    });

    it('opens on the sheet worked on, with the one it faces', () => {
        expect(openingOn(2, reading(high(3)))).toEqual({ active: 2, beside: -1 });
        expect(openingOn(1, reading(high(3)))).toEqual({ active: 1, beside: 1 });
    });

    it('turns over the sheets not gone through, and pairs only sheets next to each other in the workbook', () => {
        const now = reading(high(5), { order: [0, 2, 4], book: [0, 2, 4] });
        expect(openings(now)).toEqual(['0', '2', '4']);
        expect(turnView(alone(4), -1, now)).toEqual(alone(2));
    });

    it('pairs the sheets worked on as the book presented is bound, a sheet out of it alone', () => {
        // A script, then a book of three, then two for a phone.
        expect(openings(reading(high(6), { book: [1, 2, 3] }))).toEqual(['0', '1', '2+3', '4', '5']);
    });

    it('asks which side the book is bound on only where two sheets face each other', () => {
        const facing = (standing: Orientation[]): boolean => anyFacing(reading(standing).book, standing);
        expect(facing(high(2))).toBe(false);
        expect(facing(high(3))).toBe(true);
        expect(facing(['portrait', 'landscape', 'portrait'])).toBe(false);
        expect(facing(['landscape', 'landscape'])).toBe(false);
    });
});

describe('the sheets that face each other', () => {
    it('leaves the first alone, then pairs them', () => {
        expect([0, 1, 2, 3, 4].map((index) => facesNext(high(5), index))).toEqual([false, true, false, true, false]);
    });

    it('counts no sheet lying wide, which faces none', () => {
        const standing: Orientation[] = ['landscape', 'portrait', 'portrait', 'portrait', 'landscape', 'portrait'];
        expect(standing.map((_, index) => facesNext(standing, index))).toEqual([false, false, true, false, false, false]);
    });
});

describe('laying the sheets out', () => {
    const [wide, tall] = [pageRect('landscape'), pageRect('portrait')];
    const lay = (index: number, standing: readonly Orientation[], rightBound = false, round = true) => {
        const now = reading(standing);
        return layOut(openingOn(index, now), now, (each) => pageRect(standing[each]!), rightBound, round);
    };
    const places = (...given: Parameters<typeof lay>): (readonly [number, number, number])[] => lay(...given).others.map(({ index, x, y }) => [index, x, y] as const);

    it('lays facing sheets touching side by side, the first at the right when bound on the right', () => {
        expect(lay(1, high(3), false, false)).toEqual({ sight: { x: 0, width: 2 * tall.width }, others: [{ index: 2, x: tall.width, y: 0, whole: true, width: tall.width, height: tall.height }] });
        expect(lay(1, high(3), true, false)).toMatchObject({ sight: { x: -tall.width, width: 2 * tall.width }, others: [{ index: 2, x: -tall.width, y: 0 }] });
        expect(lay(2, high(3), true, false)).toMatchObject({ sight: { x: 0, width: 2 * tall.width }, others: [{ index: 1, x: tall.width, y: 0 }] });
    });

    it('lays the opening before above and the one after below, whichever side the book is bound on', () => {
        const down = tall.height + SHEET_GAP;
        expect(places(3, high(7))).toEqual([[1, 0, -down], [2, tall.width, -down], [4, tall.width, 0], [5, 0, down], [6, tall.width, down]]);
        expect(places(3, high(7), true)).toEqual([[2, -tall.width, -down], [1, 0, -down], [4, -tall.width, 0], [6, -tall.width, down], [5, 0, down]]);
    });

    it('lays sheets of another size in the middle across', () => {
        expect(places(1, ['portrait', 'landscape', 'landscape'])).toEqual([
            [0, (wide.width - tall.width) / 2, -SHEET_GAP - tall.height], [2, 0, wide.height + SHEET_GAP]
        ]);
        // Under two that face each other, a sheet alone is under their joint.
        expect(places(1, high(4)).at(-1)).toEqual([3, tall.width / 2, tall.height + SHEET_GAP]);
    });

    it('lays nothing above and below what is presented', () => {
        expect(places(1, ['landscape', 'landscape', 'landscape'], false, false)).toEqual([]);
    });
});
