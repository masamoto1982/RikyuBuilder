// RB-VER-001-B, RB-VER-004-B and RB-VER-005-B — the laws the proofs show on
// every small case (*.proof.ts), sampled on large ones: workbooks of a dozen
// shapes changed again and again, deep JSON, and values handed to each
// language and back. The seed is fixed, so a run is the same every time.

import { readFileSync } from 'node:fs';
import * as fc from 'fast-check';
import { beforeAll, describe, expect, it } from 'vitest';
import type { GuestLanguage, GuestValue } from '../rikyu-builder/guest-language';
import { jsonLiteral } from '../rikyu-builder/json-values';
import { sameValue } from '../rikyu-builder/same-value';
import { evaluateShapes, SheetEngine, type EngineShape } from '../rikyu-builder/sheet-engine';
import type { AjisaiInterpreter } from '../wasm-interpreter-types';
import * as wasm from '../wasm/generated/ajisai_core.js';
import { ajisaiGuest } from './ajisai/ajisai-guest';
import { loadLuaGuest } from './lua/lua-guest';
import { loadSchemeGuest } from './scheme/scheme-guest';

const SETTINGS = { seed: 20270101, numRuns: 300 };

const guests = new Map<string, GuestLanguage>();
beforeAll(async () => {
    wasm.initSync({ module: readFileSync(new URL('../wasm/generated/ajisai_core_bg.wasm', import.meta.url)) });
    guests.set('Ajisai', ajisaiGuest(new wasm.AjisaiInterpreter() as unknown as AjisaiInterpreter));
    guests.set('Lua', await loadLuaGuest());
    guests.set('Scheme', await loadSchemeGuest());
});

/** `value` as data alone, without what a guest keeps of it (`own`, `exact`). */
const plain = (value: GuestValue): GuestValue => JSON.parse(JSON.stringify(value, (key, each: unknown) => (key === 'own' || key === 'exact' ? undefined : each))) as GuestValue;

describe('RB-VER-001-B: large workbooks in Ajisai', () => {
    const COUNT = 12;
    const text = fc.tuple(fc.subarray(Array.from({ length: COUNT }, (_, at) => `v${at}`), { maxLength: 3 }), fc.integer({ min: -9, max: 9 }))
        .map(([names, n]) => [String(n), ...names.flatMap((name) => [name, 'ADD'])].join(' '));

    it('come out after 20 changes as worked out afresh', () => {
        fc.assert(fc.property(
            fc.array(text, { minLength: COUNT, maxLength: COUNT }),
            fc.array(fc.tuple(fc.nat(COUNT - 1), text), { minLength: 20, maxLength: 20 }),
            (texts, changes) => {
                const guest = guests.get('Ajisai')!;
                const shapes = texts.map((each, at): EngineShape => ({ id: `${at}`, name: `v${at}`, sheet: 'S', cell: { kind: 'formula', text: each } }));
                const engine = new SheetEngine(guest);
                engine.update(shapes);
                for (const [at, changed] of changes) {
                    shapes[at] = { ...shapes[at]!, cell: { kind: 'formula', text: changed } };
                    engine.update(shapes);
                }
                const seen = (results: ReturnType<typeof evaluateShapes>): unknown => shapes.map(({ id }) => {
                    const result = results.get(id)!;
                    return result.error ?? plain(result.value);
                });
                expect(seen(engine.update(shapes).results)).toEqual(seen(evaluateShapes(shapes, guest)));
            }
        ), { ...SETTINGS, numRuns: 100 });
    });
});

describe('RB-VER-005-B: deep JSON', () => {
    it('is read as JSON.parse reads it, whatever its strings hold', () => {
        const meant = (value: unknown): GuestValue => {
            if (typeof value === 'string') return { t: 'str', v: value };
            if (typeof value === 'number') return { t: 'num', n: String(value), d: '1' };
            if (typeof value === 'boolean') return { t: 'bool', v: value };
            if (value === null) return { t: 'nil' };
            if (Array.isArray(value)) return { t: 'list', items: value.map(meant) };
            return { t: 'record', entries: Object.entries(value as object).filter(([, each]) => each !== null).map(([key, each]) => [{ t: 'str', v: key }, meant(each)]) };
        };
        const { tree } = fc.letrec((tie) => ({
            tree: fc.oneof({ maxDepth: 5 }, fc.string({ unit: 'binary' }), fc.maxSafeInteger().map((n) => n + 0 || 0), fc.boolean(), fc.constant(null),
                fc.array(tie('tree'), { maxLength: 4 }), fc.dictionary(fc.string(), tie('tree'), { maxKeys: 4 }))
        }));
        fc.assert(fc.property(fc.array(tree, { maxLength: 4 }), fc.nat(3), (value, indent) => {
            expect(jsonLiteral(JSON.stringify(value, null, indent))).toEqual(meant(JSON.parse(JSON.stringify(value))));
        }), SETTINGS);
    });
});

describe('RB-VER-004-B: a value handed to a language and back', () => {
    /** Values every language holds: whole numbers of any size, text, truth values, and Lists of them (not empty, which Lua cannot tell from an empty Record). */
    const values = fc.letrec<{ value: GuestValue; list: GuestValue }>((tie) => ({
        value: fc.oneof({ maxDepth: 3 },
            fc.bigInt({ min: -(2n ** 63n) + 1n, max: 2n ** 63n - 1n }).map((n): GuestValue => ({ t: 'num', n: String(n), d: '1' })),
            fc.string({ unit: 'grapheme' }).map((v): GuestValue => ({ t: 'str', v })),
            fc.boolean().map((v): GuestValue => ({ t: 'bool', v })),
            tie('list')),
        list: fc.array(tie('value'), { minLength: 1, maxLength: 4 }).map((items): GuestValue => ({ t: 'list', items }))
    })).value;

    it.each(['Ajisai', 'Lua', 'Scheme'])('comes out of %s the same', (language) => {
        fc.assert(fc.property(values, (value) => {
            const guest = guests.get(language)!;
            const back = guest.evaluate('given', { given: value });
            expect('error' in back ? back : plain(back)).toEqual(value);
            expect(sameValue(back as GuestValue, value)).toBe(true);
        }), SETTINGS);
    });
});
