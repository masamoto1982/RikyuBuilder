// RB-VER-021-D (docs/quality/TRACEABILITY_MATRIX.md)

import { describe, expect, it } from 'vitest';
import { DEFAULT_STYLE } from './card-model';
import { penLook } from './pen-look';

const OPEN = { ...DEFAULT_STYLE, fill: 'none', line: 'black' };

describe('RB-VER-021-D: what the pen draws with', () => {
    it('is the style of anything new until something is chosen', () => {
        const look = penLook();
        expect(look.styleOf(true)).toEqual(DEFAULT_STYLE);
        expect(look.styleOf(false)).toEqual(OPEN);
    });

    it('keeps what was chosen, each part by itself, for a shape and a line alike', () => {
        const look = penLook();
        look.keep('lineWidth', 3);
        expect(look.styleOf(true)).toEqual({ ...DEFAULT_STYLE, lineWidth: 3 });
        expect(look.styleOf(false)).toEqual({ ...OPEN, lineWidth: 3 });
        look.keep('line', 'blue-2');
        look.keep('lineStyle', 'dashed');
        look.keep('lineWidth', 2);
        expect(look.styleOf(true)).toEqual({ ...DEFAULT_STYLE, line: 'blue-2', lineStyle: 'dashed', lineWidth: 2 });
        expect(look.styleOf(false)).toEqual({ ...OPEN, line: 'blue-2', lineStyle: 'dashed', lineWidth: 2 });
    });

    it('fills shapes alone', () => {
        const look = penLook();
        look.keep('fill', 'blue-3');
        expect(look.styleOf(true).fill).toBe('blue-3');
        expect(look.styleOf(false)).toEqual(OPEN);
    });

    it('draws shapes with no line where that was chosen, and open lines still to be seen', () => {
        const look = penLook();
        look.keep('line', 'none');
        look.keep('lineWidth', 0);
        expect(look.styleOf(true)).toEqual({ ...DEFAULT_STYLE, line: 'none', lineWidth: 0 });
        expect(look.styleOf(false)).toEqual(OPEN);
    });

    it('keeps nothing of the text, and forgets all when the pen is turned off', () => {
        const look = penLook();
        look.keep('textSize', 4);
        expect(look.styleOf(true)).toEqual(DEFAULT_STYLE);
        look.keep('lineWidth', 3);
        look.forget();
        expect(look.styleOf(true)).toEqual(DEFAULT_STYLE);
        expect(look.styleOf(false)).toEqual(OPEN);
    });
});
