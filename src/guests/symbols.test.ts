// RB-VER-022-B (docs/quality/TRACEABILITY_MATRIX.md)
//
// A drawing's `use` written in each of the three languages gives the same
// drawing, and a symbol changed changes what is drawn with no formula worked
// out again.

import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { DEFAULT_ALIGN, DEFAULT_STYLE, type Card } from '../rikyu-builder/card-model';
import { readDrawing, type Drawing } from '../rikyu-builder/draw-items';
import { isGuestError, type GuestLanguage, type GuestValue } from '../rikyu-builder/guest-language';
import { artOf } from '../rikyu-builder/symbol-art';
import { DEFAULT_BASE, noSuchSymbol, quotesName, symbolNamed, symbolOf } from '../rikyu-builder/symbols';
import { showValue } from '../rikyu-builder/value-display';
import * as wasm from '../wasm/generated/ajisai_core.js';
import type { AjisaiInterpreter } from '../wasm-interpreter-types';
import { ajisaiGuest } from './ajisai/ajisai-guest';
import { loadLuaGuest } from './lua/lua-guest';
import { loadSchemeGuest } from './scheme/scheme-guest';

wasm.initSync({ module: readFileSync(new URL('../wasm/generated/ajisai_core_bg.wasm', import.meta.url)) });

/** One symbol in three places: of three sizes, one turned and one flipped, cut to a box. */
const THREE = {
    Ajisai: "{ use: 'nagi_run' at: [ [ 48 120 200 ] 92 ] size: [ 78 40 60 ] turn: [ 0 90 0 ] flip: [ FALSE FALSE TRUE ] clip: [ 0 0 240 100 ] }",
    Lua: '{ use = "nagi_run", at = {{48, 120, 200}, 92}, size = {78, 40, 60}, turn = {0, 90, 0}, flip = {false, false, true}, clip = {0, 0, 240, 100} }',
    Scheme: "(record 'use \"nagi_run\" 'at (list (list 48 120 200) 92) 'size (list 78 40 60) 'turn (list 0 90 0) 'flip (list #f #f #t) 'clip (list 0 0 240 100))"
};
/** The same, as wide as told. */
const WIDE = {
    Ajisai: "{ use: 'nagi_run' at: [ 240 600 ] across: [ 480 16 ] size: [ 900 16 ] }",
    Lua: '{ use = "nagi_run", at = {240, 600}, across = {480, 16}, size = {900, 16} }',
    Scheme: "(record 'use \"nagi_run\" 'at (list 240 600) 'across (list 480 16) 'size (list 900 16))"
};
type Language = keyof typeof THREE;
const LANGUAGES = Object.keys(THREE) as Language[];

let guests: Record<Language, GuestLanguage>;
beforeAll(async () => {
    const [Lua, Scheme] = await Promise.all([loadLuaGuest(), loadSchemeGuest()]);
    guests = { Ajisai: ajisaiGuest(new wasm.AjisaiInterpreter() as unknown as AjisaiInterpreter), Lua, Scheme };
});
const worked = (language: Language, written = THREE): GuestValue => {
    const got = guests[language].evaluate(written[language], {});
    if (isGuestError(got)) throw new Error(`${language}: ${got.error}`);
    return got;
};

const shape = (rows: number): Card => ({ id: 's', name: 's', x: 0, y: 0, rows, columns: 4, corners: 4, align: DEFAULT_ALIGN, style: DEFAULT_STYLE, cell: null });
const symbols = [symbolOf('nagi_run', DEFAULT_BASE, [shape(4)], () => 'a')];
const drawn = (value: GuestValue): Drawing => readDrawing(value, (each) => showValue(each), (name) => {
    const symbol = symbolNamed(symbols, name);
    return symbol ? artOf(symbol.cards, symbol.base) : { problem: noSuchSymbol(name, symbols) };
})!;

describe('use in Ajisai, Lua and Scheme', () => {
    it('gives one and the same drawing', () => {
        const [first, ...others] = LANGUAGES.map((language) => drawn(worked(language)));
        expect(first!.problems).toEqual([]);
        expect(first!.items).toMatchObject([
            { kind: 'use', x: 48, y: 92, size: 78, turn: 0, flip: false, clip: [0, 0, 240, 100] },
            { x: 120, size: 40, turn: 90, flip: false },
            { x: 200, size: 60, turn: 0, flip: true }
        ]);
        for (const other of others) expect(other).toEqual(first);
    });
    it('is as wide as across says in each', () => {
        const [first, ...others] = LANGUAGES.map((language) => drawn(worked(language, WIDE)));
        expect(first!.problems).toEqual([]);
        // The picture is a square: 480 wide is 480 high, within 900.
        expect(first!.items).toMatchObject([{ x: 240, y: 600, size: 480 }, { size: 16 }]);
        for (const other of others) expect(other).toEqual(first);
    });
    it('is drawn anew from the value it had once its symbol changes', () => {
        const value = worked('Ajisai');
        const before = drawn(value).items;
        symbols[0] = { ...symbols[0]!, cards: [shape(8)] };
        const after = drawn(value).items;
        expect(before.map((item) => item.kind === 'use' && item.art.box.height)).toEqual([32, 32, 32]);
        expect(after.map((item) => item.kind === 'use' && item.art.box.height)).toEqual([64, 64, 64]);
    });
    it('is found by its name in the text of any of them', () => {
        for (const language of LANGUAGES) expect(quotesName({ ...shape(1), cell: { kind: 'board', drawing: true, text: THREE[language] } }, 'nagi_run')).toBe(true);
    });
});
