// RB-VER-001-A, RB-VER-002-A and RB-VER-003-A — MC/DC of the decisions the
// engine, the notation and the file reader turn on: for each condition, a
// pair of cases that differ in that condition alone (as far as the ones
// before it let it be reached) and in what comes out.

import { describe, expect, it } from 'vitest';
import type { GuestLanguage, GuestValue } from './guest-language';
import { readWorkbookFile, WORKBOOK_FILE_FORMAT } from './book-store';
import { readSavedCards } from './card-model';
import { SheetEngine, type EngineShape } from './sheet-engine';
import { showRational } from './value-display';

const num = (n: number): GuestValue => ({ t: 'num', n: String(n), d: '1' });

/** Names and whole numbers, added; a name it is given no value for fails. */
const adder = (caseSensitive: boolean): GuestLanguage => ({
    name: 'Adder',
    ...(caseSensitive ? { caseSensitive: true } : {}),
    read: (text) => ({ names: text.split(' ').filter((word) => !/^\d+$/u.test(word)), plain: false }),
    evaluate: (text, values) => {
        let sum = 0;
        for (const word of text.split(' ')) {
            const value = /^\d+$/u.test(word) ? num(Number(word)) : values[word];
            if (!value) return { error: `Unknown: ${word}` };
            sum += value.t === 'num' ? Number(value.n) : 1000;
        }
        return num(sum);
    },
    rename: (text) => text,
    reserved: () => false
});
const formula = (name: string, text: string, more: Partial<EngineShape> = {}): EngineShape =>
    ({ id: name, name, sheet: 'S', cell: { kind: 'formula', text }, ...more });

describe('RB-VER-001-A: SheetEngine.update, whether a shape is worked out again', () => {
    //  again = A: it has no result yet || B: its cell or references changed || C: a value it reads changed
    //  outcome: how many formulas the guest is asked for
    const asked = (before: EngineShape[], after: EngineShape[]): number => {
        const engine = new SheetEngine(adder(false));
        engine.update(before);
        const already = engine.evaluations;
        engine.update(after);
        return engine.evaluations - already;
    };
    const a = formula('a', '1');
    const b = formula('b', 'a 1');

    it.each([
        ['none: nothing is asked', [a, b], [a, b], 0],
        ['A alone: a new shape is asked for', [a], [a, b], 1],
        ['B alone: a rewritten one is, and stops there', [a, b], [a, formula('b', 'a 2')], 1],
        ['C alone: with the source rewritten, its reader is asked for too', [a, b], [formula('a', '2'), b], 2],
        ['C false though its source was worked out again, to the same value', [a, b], [formula('a', '1 0'), b], 1]
    ])('%s', (_case, before, after, count) => {
        expect(asked(before, after)).toBe(count);
    });
});

describe('RB-VER-001-A: SheetEngine.update, whether an extra formula is worked out again', () => {
    //  fresh = A: none kept || B: its text changed || C: its references changed || D: a value it reads changed
    //       || (E: the workbook's own values changed && F: it reads one) || G: its seed changed
    const state = (next: string, seed = 1): EngineShape => ({ ...formula('s', '0', { seed, extras: [['next', next]] }) });
    const asked = (before: EngineShape[], after: EngineShape[], trigger: [number, number] = [1, 1], moving = [true, true]): number => {
        const engine = new SheetEngine(adder(false));
        const next = (on: boolean | undefined): ReadonlySet<string> => new Set(on ? ['s'] : []);
        engine.update(before, { TRIGGER: num(trigger[0]) }, next(moving[0]));
        const already = engine.evaluations;
        engine.update(after, { TRIGGER: num(trigger[1]) }, next(moving[1]));
        return engine.evaluations - already;
    };
    const [a, b] = [formula('a', '1'), formula('b', '1')];

    it('none: nothing is asked', () => expect(asked([a, state('a 1')], [a, state('a 1')])).toBe(0));
    it('A alone: it was not asked for before', () => expect(asked([a, state('a 1')], [a, state('a 1')], [1, 1], [false, true])).toBe(1));
    it('B alone: its text', () => expect(asked([a, state('a 1')], [a, state('a 2')])).toBe(1));
    it('C alone: the same text reads another shape of the same value', () => {
        expect(asked([a, b, state('a 1')], [{ ...a, name: 'z' }, { ...b, name: 'a' }, state('a 1')])).toBe(1);
    });
    it('D alone: the value it reads', () => expect(asked([a, state('a 1')], [formula('a', '2'), state('a 1')])).toBe(2));
    it('E and F: the trigger changed, and it reads it', () => expect(asked([state('TRIGGER')], [state('TRIGGER')], [1, 2])).toBe(1));
    it('E without F: it changed, unread', () => expect(asked([state('1')], [state('1')], [1, 2])).toBe(0));
    it('F without E: it is read, unchanged', () => expect(asked([state('TRIGGER')], [state('TRIGGER')])).toBe(0));
    it('G alone: its seed', () => expect(asked([state('1')], [state('1', 2)])).toBe(1));
});

describe('RB-VER-001-A: what a formula reading a deleted name says', () => {
    //  A: no shape has the name && B: no sheet has it && (C: a sheet deleted && D: read through a point
    //  || E: a shape deleted && F: read alone)
    const said = (text: string, gone: [string, 'sheet' | 'shape'][], more: EngineShape[] = []): string | undefined => {
        const engine = new SheetEngine(adder(false));
        engine.gone = new Map(gone);
        return engine.update([formula('reader', text), ...more]).results.get('reader')!.error;
    };
    const other = formula('x', '1', { id: 'other', sheet: 'Old' });

    it.each([
        ['A B C D', 'Old.x', [['OLD', 'sheet']], [], 'The sheet Old was deleted; this formula reads Old.x'],
        ['not C', 'Old.x', [], [], 'Unknown: Old.x'],
        ['not D', 'Old', [['OLD', 'sheet']], [], 'Unknown: Old'],
        ['A B E F', 'cost', [['COST', 'shape']], [], 'The shape cost was deleted; this formula reads it'],
        ['not E', 'cost', [], [], 'Unknown: cost'],
        ['not F', 'cost.x', [['COST', 'shape']], [], 'Unknown: cost.x'],
        ['not A: a shape has taken the name again', 'cost', [['COST', 'shape']], [formula('cost', '1')], undefined],
        ['not B: a sheet has taken the name again', 'Old.x', [['OLD', 'sheet']], [other], undefined]
    ] as [string, string, [string, 'sheet' | 'shape'][], EngineShape[], string | undefined][])('%s', (_case, text, gone, more, error) => {
        expect(said(text, gone, more)).toBe(error);
    });
});

describe('RB-VER-001-A: which names are the workbook\'s own values', () => {
    //  A: the language tells case apart ? B: written in capitals && C: the workbook has it : D: it has it in any case
    const next = (text: string, caseSensitive: boolean): string | undefined => new SheetEngine(adder(caseSensitive))
        .update([formula('s', '0', { extras: [['next', text]] })], { TRIGGER: num(1) }, new Set(['s'])).extras.get('s')!.get('next')!.error;
    it.each([
        ['A B C', 'TRIGGER', true, undefined],
        ['A, not B', 'trigger', true, 'Unknown: trigger'],
        ['A B, not C', 'OTHER', true, 'Unknown: OTHER'],
        ['not A, D (the pair of "A, not B" for A)', 'trigger', false, undefined],
        ['not A, not D', 'other', false, 'Unknown: other']
    ])('%s', (_case, text, caseSensitive, error) => {
        expect(next(text, caseSensitive)).toBe(error);
    });
});

describe('RB-VER-002-A: showRational, whether a number is written in full', () => {
    //  exact = A: it is a decimal && B: at most 15 significant digits && C: its exponent >= -6 && D: its exponent <= 14
    //  (an exponent is null only for a number whose denominator was already too great to come here)
    it.each([
        ['A B C D, at every limit', 123456789012345n, 1n, '123456789012345'],
        ['not A', 1n, 3n, '≈0.3333333333'],
        ['not B: 16 digits', 1234567890123456n, 10n, '≈123456789012346'],
        ['C at its limit', 1n, 10n ** 6n, '0.000001'],
        ['not C', 1n, 10n ** 7n, '≈1e-7'],
        ['D at its limit', 10n ** 14n, 1n, '100000000000000'],
        ['not D', 10n ** 15n, 1n, '≈1e15']
    ])('%s', (_case, n, d, text) => {
        expect(showRational(n, d)).toBe(text);
    });
});

describe('RB-VER-003-A: readWorkbookFile, whether a file is a workbook', () => {
    const sheet = { name: 'Sheet1', cards: [] };
    const file = (more: Record<string, unknown> = {}): unknown => ({ format: WORKBOOK_FILE_FORMAT, version: 2, book: { sheets: [sheet] }, ...more });
    const none = 'The file holds no workbook.';
    const newer = 'The workbook was saved by a newer Rikyu Builder.';
    it.each([
        ['a workbook of before, by its sheets', file(), null],
        ['one of today, by its children', file({ book: { format: 2, book: { children: [sheet] } } }), null],
        ['nothing', null, none],
        ['no object', 5, none],
        ['another format', file({ format: 'other' }), 'The file is not a Rikyu Builder workbook.'],
        ['a version that is no number', file({ version: '2' }), newer],
        ['a later version', file({ version: 3 }), newer],
        ['no book', file({ book: null }), none],
        ['a book that is no object', file({ book: 'x' }), none],
        ['neither sheets nor children', file({ book: {} }), none],
        ['sheets, but none that can be read', file({ book: { sheets: [{}] } }), none]
    ])('%s', (_case, value, error) => {
        const read = readWorkbookFile(JSON.stringify(value));
        expect('error' in read ? read.error : null).toBe(error);
    });
    it('text that is not JSON', () => expect(readWorkbookFile('{')).toEqual({ error: 'The file is not JSON.' }));
});

describe('RB-VER-003-A: a saved shape, whether it places a symbol, and how far turned', () => {
    //  read as placed = it is not null && an object && its name is a String && not an empty one;
    //  turned = its turn is a number && a finite one
    const read = (symbol: unknown): unknown => readSavedCards([{ name: 'p', x: 0, y: 0, rows: 4, columns: 4, symbol }], () => 'id')[0]!.symbol;
    it.each([
        ['every condition met', { name: 'nagi', turn: 30, flip: true }, { name: 'nagi', turn: 30, flip: true }],
        ['null', null, undefined],
        ['no object', 'nagi', undefined],
        ['a name that is no String', { name: 5, turn: 30 }, undefined],
        ['an empty name', { name: '', turn: 30 }, undefined],
        ['a turn that is no number', { name: 'nagi', turn: '30' }, { name: 'nagi', turn: 0, flip: false }],
        ['a turn that is not finite', { name: 'nagi', turn: Infinity }, { name: 'nagi', turn: 0, flip: false }]
    ])('%s', (_case, symbol, placed) => {
        expect(read(symbol)).toEqual(placed);
    });
});
