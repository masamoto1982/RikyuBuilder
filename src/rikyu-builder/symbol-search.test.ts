// RB-VER-022-D (docs/quality/TRACEABILITY_MATRIX.md)

import { describe, expect, it } from 'vitest';
import { nameHolds } from './symbol-search';

describe('RB-VER-022-D: finding a symbol by its name', () => {
    const names = ['nagi', 'Nagi_run', 'minato', '港の灯', '灯台'];
    const found = (typed: string): string[] => names.filter((name) => nameHolds(name, typed));

    it('finds the names that hold what is typed, anywhere in them and in any case', () => {
        expect(found('NAG')).toEqual(['nagi', 'Nagi_run']);
        expect(found('n')).toEqual(['nagi', 'Nagi_run', 'minato']);
        expect(found('_r')).toEqual(['Nagi_run']);
        expect(found('灯')).toEqual(['港の灯', '灯台']);
        expect(found('zz')).toEqual([]);
    });

    it('finds every one where nothing, or only space, is typed', () => {
        expect(found('')).toEqual(names);
        expect(found('　 ')).toEqual(names);
        expect(found(' run ')).toEqual(['Nagi_run']);
    });
});
