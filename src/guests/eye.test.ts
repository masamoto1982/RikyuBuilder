// RB-VER-027-C (docs/quality/TRACEABILITY_MATRIX.md)
//
// An eye written in each of the three languages gives the same drawing: what
// stands on the ground as large and where the eye sees it, the further off
// behind; the eye taken from vanishing points as a formula's own; what is
// wrong with one said; and a symbol stood by a formula as large, beside
// another, as one stood by hand.

import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { cardRect, DEFAULT_STYLE, newCard, type Card } from '../rikyu-builder/card-model';
import { paintDrawing, readDrawing, type Drawing, type DrawItem } from '../rikyu-builder/draw-items';
import { seenDrawing, type Scene } from '../rikyu-builder/drawing-eye';
import { isGuestError, type GuestLanguage } from '../rikyu-builder/guest-language';
import type { Perspective } from '../rikyu-builder/perspective';
import { placePerspective } from '../rikyu-builder/perspective-placing';
import { setStanding, settleAll } from '../rikyu-builder/standing';
import { artOf } from '../rikyu-builder/symbol-art';
import { showValue } from '../rikyu-builder/value-display';
import * as wasm from '../wasm/generated/ajisai_core.js';
import type { AjisaiInterpreter } from '../wasm-interpreter-types';
import { ajisaiGuest } from './ajisai/ajisai-guest';
import { loadLuaGuest } from './lua/lua-guest';
import { loadSchemeGuest } from './scheme/scheme-guest';

wasm.initSync({ module: readFileSync(new URL('../wasm/generated/ajisai_core_bg.wasm', import.meta.url)) });

const LANGUAGES = ['Ajisai', 'Lua', 'Scheme'] as const;
type Language = (typeof LANGUAGES)[number];
let guests: Record<Language, GuestLanguage>;
beforeAll(async () => {
    const [Lua, Scheme] = await Promise.all([loadLuaGuest(), loadSchemeGuest()]);
    guests = { Ajisai: ajisaiGuest(new wasm.AjisaiInterpreter() as unknown as AjisaiInterpreter), Lua, Scheme };
});

/** A figure 32 by 96, its foot the middle of its bottom edge. */
const FIGURE: Card = Object.assign(newCard([], 'body'), { x: 0, y: 0, columns: 4, rows: 12, style: { ...DEFAULT_STYLE, fill: 'blue-1', line: 'none' } });
const ART = artOf([FIGURE], [0.5, 1])!;
const read = (text: string, language: Language = 'Ajisai'): Drawing => {
    const got = guests[language].evaluate(text, {});
    if (isGuestError(got)) throw new Error(`${language}: ${got.error}`);
    return readDrawing(got, (each) => showValue(each), () => ART)!;
};
const BOX = { x: 100, y: 60, width: 480, height: 270 };
const scene = (perspective?: Perspective): Scene => ({ perspective, box: BOX });
const seen = (text: string, perspective?: Perspective): Drawing => seenDrawing(read(text), scene(perspective));
const uses = ({ items }: Drawing): (DrawItem & { kind: 'use' })[] => items.filter((item): item is DrawItem & { kind: 'use' } => item.kind === 'use');

const STANDING: Record<Language, string> = {
    Ajisai: "{ { view: [ 480 270 ] eye: { at: [ 0 -400 150 ] turn: 0 wide: 60 } } { use: 'nagi' at: [ [ 0 50 ] [ 0 200 ] 0 ] size: 160 } }",
    Lua: '{ { view = {480, 270}, eye = { at = {0, -400, 150}, turn = 0, wide = 60 } }, { use = "nagi", at = {{0, 50}, {0, 200}, 0}, size = 160 } }',
    Scheme: "(list (record 'view (list 480 270) 'eye (record 'at (list 0 -400 150) 'turn 0 'wide 60)) (record 'use \"nagi\" 'at (list (list 0 50) (list 0 200) 0) 'size 160))"
};
const FOCAL = 240 * Math.sqrt(3);

describe('what stands on the ground', () => {
    it('is drawn alike by each language, as the eye sees it, the further off behind', () => {
        const [first, ...others] = LANGUAGES.map((language) => seenDrawing(read(STANDING[language], language), scene()));
        expect(first!.problems).toEqual([]);
        const [far, near] = uses(first!);
        expect(far!.x).toBeCloseTo(240 + (FOCAL * 50) / 600, 9);
        expect(far!.y).toBeCloseTo(135 + (FOCAL * 150) / 600, 9);
        expect(far!.size).toBeCloseTo((160 * FOCAL) / 600, 9);
        expect(near!.size).toBeCloseTo((160 * FOCAL) / 400, 9);
        for (const other of others) expect(other).toEqual(first);
    });
    it('is put in order only with what it follows one on another, the rest staying between', () => {
        const at = (y: number): string => `{ use: 'nagi' at: [ 0 ${y} 0 ] size: 10 }`;
        const { items } = seen(`{ { eye: { at: [ 0 -100 20 ] } } ${at(1)} ${at(3)} ${at(2)} { rect: [ 0 0 9 9 ] } ${at(4)} { use: 'nagi' at: [ 7 8 ] } ${at(5)} ${at(6)} }`);
        expect(items.map((item) => (item.kind !== 'use' ? item.kind : item.x === 7 ? 'flat' : Math.round((10 * FOCAL) / item.size - 100)))).toEqual([3, 2, 1, 'rect', 4, 'flat', 6, 5]);
    });
    it('is left out behind the eye, too near it or out of the picture, and nothing is said', () => {
        const drawing = seen("{ { view: [ 480 270 ] eye: { at: [ 0 0 150 ] } } { use: 'nagi' at: [ [ 0 0 0 5000 0 ] [ -10 0 1 100 400 ] 0 ] size: 160 } }");
        expect(drawing.problems).toEqual([]);
        expect(uses(drawing)).toHaveLength(1);
    });
    it('is seen from a turned eye, on the horizon told, in the box\'s own pixels without a view, and up from the ground', () => {
        const [it, up] = uses(seen("{ { eye: { at: [ 0 0 100 ] turn: 90 wide: 90 horizon: 40 } } { use: 'nagi' at: [ 480 -48 [ 0 100 ] ] across: 32 } }"));
        expect([it!.x, it!.y, it!.size]).toEqual([264, 90, 48].map((each) => expect.closeTo(each, 6) as number));
        expect(up!.y).toBeCloseTo(40, 6);
    });
    it('has the horizon across all as tall at one part of their height, and is painted', () => {
        const drawing = seen("{ { view: [ 480 270 ] eye: { at: [ 0 -400 150 ] } } { use: 'nagi' at: [ [ -90 0 90 ] [ 0 300 900 ] 0 ] size: 160 } }");
        for (const { y, size } of uses(drawing)) expect((y - 135) / size).toBeCloseTo(150 / 160, 9);
        const lines: number[] = [];
        const context = new Proxy({}, { get: (_, key) => (key === 'moveTo' ? () => lines.push(1) : () => undefined), set: () => true }) as CanvasRenderingContext2D;
        paintDrawing(context, drawing, 480, 270);
        expect(lines).toHaveLength(3);
    });
    it('says what is wrong with an eye, and that the ground needs one', () => {
        const said = (eye: string): string => read(`{ { eye: ${eye} } { rect: [ 0 0 1 1 ] } }`).problems.join();
        expect(said('3')).toBe('Item 1: eye is a Record such as { at: [ x y z ] }');
        expect(said('{ turn: 3 }')).toMatch(/an eye needs at: \[ x y z \]/u);
        expect(said('{ at: [ 1 2 ] }')).toMatch(/an eye needs at/u);
        expect(said("{ at: [ 1 2 'a' ] perspective: TRUE }")).toMatch(/an eye needs at/u);
        expect(said('{ at: [ 1 2 3 ] angle: 3 }')).toMatch(/angle is not a key an eye reads; it reads at, turn, wide, horizon, perspective/u);
        expect(said("{ at: [ 1 2 3 ] turn: 'a' }")).toMatch(/turn is a number/u);
        expect(said('{ at: [ 1 2 3 ] perspective: 1 }')).toMatch(/perspective is TRUE or FALSE/u);
        for (const wide of [0, -3, 180]) expect(said(`{ at: [ 1 2 3 ] wide: ${wide} }`)).toMatch(/more than 0 and less than 180/u);
        const blind = read("{ { use: 'nagi' at: [ 1 2 3 ] } { use: 'nagi' at: [ 1 2 ] } }");
        expect(blind.problems).toEqual(['Item 1: at: [ x y z ] stands on the ground, which only an eye sees: give the drawing eye: { at: [ x y z ] }']);
        expect(seenDrawing(blind, scene()).items).toHaveLength(1);
        expect(read("{ text: 'A' at: [ 1 2 3 ] }").problems).toEqual(['Item 1: at is [ x y ]']);
        expect(read("{ use: 'nagi' at: [ 1 ] }").problems.join()).toMatch(/or \[ x y z \] on the ground/u);
    });
});

describe('an eye that looks as the vanishing points have it', () => {
    const TWO: Perspective = { points: [[40, 120], [940, 120]], lines: 12 };
    const withEye = (eye: string): string => `{ { view: [ 960 540 ] eye: { ${eye} } } { use: 'nagi' at: [ [ 300 400 800 ] [ 500 900 1300 ] 0 ] size: 100 } }`;
    it('sees lines into the distance run to the left point, in the drawing\'s own units', () => {
        const [far] = uses(seen("{ { view: [ 960 540 ] eye: { perspective: TRUE at: [ 0 0 100 ] } } { use: 'nagi' at: [ 0 1000000 0 ] size: 1e6 } }", { points: [[200, 120], [940, 120]], lines: 12 }));
        expect(far!.x).toBeCloseTo((200 - 100) * 2, 1);
        expect(far!.y).toBeCloseTo((120 - 60) * 2, 0);
    });
    it('told of no place, sees what stands at the middle of the picture\'s foot its own size', () => {
        for (const perspective of [TWO, { points: [[340, 120]], lines: 12 }] as const) {
            const [it] = uses(seen("{ { view: [ 960 540 ] eye: { perspective: TRUE } } { use: 'nagi' at: [ 0 0 0 ] size: 100 } }", perspective));
            expect([it!.x, it!.y, it!.size]).toEqual([480, 540, 100].map((each) => expect.closeTo(each, 6) as number));
        }
    });
    it('draws by the eye written, saying why, where the points give none', () => {
        const wanted = uses(seen(withEye('at: [ 0 -400 150 ] horizon: 200')));
        for (const [perspective, why] of [[undefined, /in no shape with vanishing points/u], [{ edges: [[0, 0], [9, 0], [0, 9], [9, 9]], lines: 8 }, /two edge lines give no eye/u], [{ points: [[500, 9], [900, 9]], lines: 12 }, /to one side of its middle/u]] as const) {
            const drawing = seen(withEye('perspective: TRUE at: [ 0 -400 150 ] horizon: 200'), perspective);
            expect(uses(drawing)).toEqual(wanted);
            expect(drawing.problems.join()).toMatch(why);
        }
    });
    it('draws figures in the sizes they have stood by hand in the same perspective', () => {
        for (const perspective of [TWO, { points: [[300, 120]], lines: 12 }, { points: [[40, 100], [940, 264]], lines: 12, tilt: 10 }, { points: [[40, 120], [940, 120], [340, -2000]], lines: 12 }] as Perspective[]) {
            const drawing = seenDrawing(read(withEye('perspective: TRUE at: [ 0 -100 150 ]')), scene(perspective));
            const items = uses(drawing);
            expect(items.length).toBeGreaterThan(1);
            const koma: Card = Object.assign(newCard([], 'koma'), { id: 'koma', x: BOX.x, y: BOX.y, columns: 60, rows: 34 });
            expect(cardRect(koma).width).toBe(BOX.width);
            // Each where the formula has it, in the page's pixels: the first stood, and moved to where each other is.
            const figure: Card = { ...FIGURE, id: 'hito', name: 'hito', parent: 'koma', symbol: { name: 'nagi', turn: 0, flip: false } };
            const cards = [koma, figure];
            placePerspective(koma, cards, perspective);
            const foot = (item: { x: number; y: number }): [number, number] => [BOX.x + item.x / 2, BOX.y + item.y / 2];
            const to = ([x, y]: readonly [number, number]): void => void Object.assign(figure, { x: x - 16, y: y - 96 });
            to(foot(items[0]!));
            setStanding([figure], cards, () => ART, true);
            for (const item of items) {
                const [x, y] = foot(item);
                const { foot: [fx, fy] } = figure.symbol!.stands!;
                Object.assign(figure, { x: x - fx, y: y - fy });
                settleAll(cards, () => ART);
                expect(figure.symbol!.stands!.scale).toBeCloseTo(item.size / items[0]!.size, 3);
            }
        }
    });
});
