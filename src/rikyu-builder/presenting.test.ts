// RB-VER-020-A (docs/quality/TRACEABILITY_MATRIX.md)

import { describe, expect, it } from 'vitest';
import type { Orientation } from './card-model';
import { openingOn, turnOpening } from './page-turning';
import { presentKey, wayToward } from './presenting';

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
