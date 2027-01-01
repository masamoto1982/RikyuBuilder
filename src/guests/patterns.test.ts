// RB-VER-023-B (docs/quality/TRACEABILITY_MATRIX.md)
//
// A pattern is one Record of the same keys in every language, and fills the
// same way from each, in a drawing and by an effect.

import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import * as wasm from '../wasm/generated/ajisai_core.js';
import type { AjisaiInterpreter } from '../wasm-interpreter-types';
import { isGuestError, type GuestLanguage, type GuestValue } from '../rikyu-builder/guest-language';
import { readDrawing } from '../rikyu-builder/draw-items';
import { readDrive } from '../rikyu-builder/effects';
import { PATTERNS, type Pattern } from '../rikyu-builder/tones';
import { showValue } from '../rikyu-builder/value-display';
import { ajisaiGuest } from './ajisai/ajisai-guest';
import { loadLuaGuest } from './lua/lua-guest';
import { loadSchemeGuest } from './scheme/scheme-guest';

type Language = 'Ajisai' | 'Lua' | 'Scheme';
let guests: Record<Language, GuestLanguage>;
beforeAll(async () => {
    wasm.initSync({ module: readFileSync(new URL('../wasm/generated/ajisai_core_bg.wasm', import.meta.url)) });
    guests = { Ajisai: ajisaiGuest(new wasm.AjisaiInterpreter() as unknown as AjisaiInterpreter), Lua: await loadLuaGuest(), Scheme: await loadSchemeGuest() };
});
const value = (language: Language, formula: string): GuestValue => {
    const got = guests[language].evaluate(formula, {});
    if (isGuestError(got)) throw new Error(got.error);
    return got;
};

const FILLS: readonly (Record<Language, string> & { readonly is: Pattern })[] = [
    {
        Ajisai: "{ tone: 'dots' density: 30 }", Lua: '{tone = "dots", density = 30}', Scheme: "(record 'tone \"dots\" 'density 30)",
        is: PATTERNS.dots
    },
    {
        Ajisai: "{ tone: 'dots' density: [ 0 80 ] toward: 180 ground: 'none' }", Lua: '{tone = "dots", density = {0, 80}, toward = 180, ground = "none"}',
        Scheme: "(record 'tone \"dots\" 'density (list 0 80) 'toward 180 'ground \"none\")",
        is: { ...PATTERNS.gradient, density: [0, 80], toward: 180, ground: 'none' }
    },
    {
        Ajisai: "{ lines: 'focus' at: [ 30 60 ] inner: 1/2 color: 'red-4' }", Lua: '{lines = "focus", at = {30, 60}, inner = 1/2, color = "red-4"}',
        Scheme: "(record 'lines \"focus\" 'at (list 30 60) 'inner 1/2 'color \"red-4\")",
        is: { ...PATTERNS.focus, at: [30, 60], inner: 0.5, color: 'red-4' }
    },
    {
        Ajisai: "{ lines: 'speed' angle: -15 seed: 7 }", Lua: '{lines = "speed", angle = -15, seed = 7}', Scheme: "(record 'lines \"speed\" 'angle -15 'seed 7)",
        is: { ...PATTERNS.speed, angle: -15, seed: 7 }
    }
];
const RECT: Record<Language, (fill: string) => string> = {
    Ajisai: (fill) => `{ rect: [ 0 0 40 40 ] fill: ${fill} }`,
    Lua: (fill) => `{rect = {0, 0, 40, 40}, fill = ${fill}}`,
    Scheme: (fill) => `(record 'rect (list 0 0 40 40) 'fill ${fill})`
};

describe.each(['Ajisai', 'Lua', 'Scheme'] as const)('RB-VER-023-B: patterns written in %s', (language) => {
    it.each(FILLS)('fills with $is', (fill) => {
        expect(readDrive('fill', value(language, fill[language]))).toEqual({ fill: fill.is });
        const drawing = readDrawing(value(language, RECT[language](fill[language])), (each) => showValue(each))!;
        expect(drawing.problems).toEqual([]);
        expect(drawing.items).toMatchObject([{ kind: 'rect', fill: fill.is, line: null }]);
    });
});

describe('RB-VER-023-B: a path as the specification writes it', () => {
    it('is filled with dots', () => {
        const drawing = readDrawing(value('Ajisai', "[ 0 40 40 ] 'xs' BIND [ 0 0 40 ] 'ys' BIND { path: { xs ys } fill: { tone: 'dots' density: 30 } }"), (each) => showValue(each))!;
        expect(drawing).toMatchObject({ problems: [], items: [{ kind: 'path', points: [0, 0, 40, 0, 40, 40], fill: PATTERNS.dots }] });
    });
});
