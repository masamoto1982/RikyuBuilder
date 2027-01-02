// RB-VER-014-B — the specification, the Reference and the code say the same.
//
// A number the documents state is written here from the constant the code
// uses, so that changing either alone fails; the same for the names of the
// menus' items and of the common functions. SPECIFICATION.md is what is
// right: a difference is settled there first (docs/quality/VERIFICATION_PLAN.md).

import { readFileSync } from 'node:fs';
import { parseHTML } from 'linkedom';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { definedWords, RIKYU_BUILDER_WORDS } from './guests/ajisai/ajisai-guest';
import { loadLuaGuest } from './guests/lua/lua-guest';
import { loadSchemeGuest } from './guests/scheme/scheme-guest';
import {
    CORNER_CHOICES, DECIMAL_PLACES, DEFAULT_BAUD, DEFAULT_RATE, DEFAULT_SEED, imageCardSize, INPUT_KIND_NAMES, INPUT_KINDS, isSeed, MAX_NAME, MAX_RATE,
    PAGE_LONG, PAGE_SHORT, RULE_LOOKS, SQUARE, TEXT_LINE_PX, TEXT_SIZES
} from './rikyu-builder/card-model';
import { ELLIPSE_POINTS } from './rikyu-builder/drawing';
import { MAX_SEND } from './rikyu-builder/effects';
import { hasJapanese, setMenuLanguage, tr } from './rikyu-builder/menu-text';
import { SHEET_GAP } from './rikyu-builder/page-turning';
import { SMALL_SCREEN } from './rikyu-builder/presenting';
import { DEFAULT_RANGE, MAX_STEPS } from './rikyu-builder/range-input';
import { MAX_LINE } from './rikyu-builder/serial-ports';
import { CLOSE_REACH, TREMOR } from './rikyu-builder/stroke';
import { SEARCHED_FROM } from './rikyu-builder/symbol-search';
import { MAX_SYMBOL_NAME } from './rikyu-builder/symbols';
import { LIMITS, PATTERNS } from './rikyu-builder/tones';

const file = (path: string): string => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
/** What is read of a document: its words, without markup, on one line. */
const words = (html: string): string => html.replace(/<[^>]+>/gu, '').replace(/&gt;/gu, '>').replace(/&lt;/gu, '<').replace(/&amp;/gu, '&').replace(/\s+/gu, ' ');

const specification = words(file('SPECIFICATION.md'));
const page = file('public/docs/rikyu-builder/ja/index.html');
const reference = words(page);
const { document } = parseHTML(page);

const greatest = (values: readonly number[]): number => Math.max(...values);
const lines = TEXT_SIZES.map((size) => TEXT_LINE_PX[size]);
/** The greatest seed there is, found by asking the code. */
const greatestSeed = 2 ** 32 - 1;
const longestPicture = greatest(Object.values(imageCardSize(1000, 1000))) * SQUARE;

describe('RB-VER-014-B: numbers stated in the documents are the code\'s', () => {
    it.each([
        `${PAGE_LONG} squares by ${PAGE_SHORT}`,
        `small squares ${SQUARE} pixels on a side`,
        `${SHEET_GAP} pixels of the page apart from it`,
        `at most ${MAX_NAME} characters`,
        `count of corners alone, ${CORNER_CHOICES[0]} to ${greatest(CORNER_CHOICES)}`,
        `a polygon of ${ELLIPSE_POINTS} corners`,
        `(${lines.slice(0, -1).join(', ')} and ${lines.at(-1)} pixels for the four text sizes)`,
        `or ${DECIMAL_PLACES[0]} to ${greatest(DECIMAL_PLACES)} places`,
        `at most ${longestPicture} pixels on its longer side`,
        `above 0 and at most ${MAX_RATE}, ${DEFAULT_RATE} when it is empty`,
        `a whole number from 0 to ${greatestSeed} (${DEFAULT_SEED} unless set)`,
        `(${DEFAULT_BAUD} when empty)`,
        `(at most ${MAX_SEND} bytes)`,
        `a line cut at ${MAX_LINE} characters`,
        `within ${CLOSE_REACH} pixels of the screen of its start`,
        `within ${TREMOR} pixels of the run`,
        `With ${SEARCHED_FROM} symbols or more the list has a field`,
        `one whose shorter side is ${SMALL_SCREEN} pixels or less`,
        `at most ${MAX_SYMBOL_NAME} characters, one name in any case for one symbol`,
        `${LIMITS.density[0]} to ${LIMITS.density[1]}, ${PATTERNS.dots.density} unless told`,
        `${LIMITS.pitch[0]} to ${LIMITS.pitch[1]} pixels of the page, ${PATTERNS.dots.pitch} unless told) and angle (${PATTERNS.dots.angle} unless told)`,
        `toward an angle (${PATTERNS.gradient.toward}, downward, unless told)`,
        `${LIMITS.count[0]} to ${LIMITS.count[1]}, ${PATTERNS.focus.count} unless told`,
        `${LIMITS.inner[0]} to ${LIMITS.inner[1]} percent, ${PATTERNS.focus.inner} unless told`,
        `${LIMITS.vary[0]} to ${LIMITS.vary[1]} percent, ${PATTERNS.focus.vary} unless told`,
        `count (${PATTERNS.speed.count} unless told), vary (by how much of their length, at most, one may be shorter, ${PATTERNS.speed.vary} percent unless told)`,
        `more than ${MAX_STEPS.toLocaleString('en')} steps`,
        `${DEFAULT_RANGE.min} to ${DEFAULT_RANGE.max} by ${DEFAULT_RANGE.step} while the formula is empty`
    ])('the specification says: %s', (stated) => {
        expect(specification).toContain(stated);
    });

    it.each([
        `${PAGE_LONG}×${PAGE_SHORT}目`,
        `方眼の目は${SQUARE}ピクセル四方`,
        `${MAX_NAME}文字以内`,
        `角の数だけで決まります(${CORNER_CHOICES[0]}〜${greatest(CORNER_CHOICES)})`,
        `薄いか濃いかの${RULE_LOOKS.length}通り`,
        `${DECIMAL_PLACES[0]}〜${greatest(DECIMAL_PLACES)}桁`,
        `0より大きく${MAX_RATE}以下です(空なら${DEFAULT_RATE})`,
        `(0〜${greatestSeed}、既定は${DEFAULT_SEED})`,
        `空なら${DEFAULT_BAUD}`,
        `シンボルが${SEARCHED_FROM}個以上あると`,
        `短い側が${SMALL_SCREEN}ピクセル以下の画面`,
        `式が空なら${DEFAULT_RANGE.min}〜${DEFAULT_RANGE.max}を${DEFAULT_RANGE.step}刻み`
    ])('the Reference says: %s', (stated) => {
        expect(reference).toContain(stated);
    });

    it('takes seeds up to the one stated', () => {
        expect([greatestSeed, greatestSeed + 1].map(isSeed)).toEqual([true, false]);
    });
});

describe('RB-VER-014-B: names in the Reference are the app\'s', () => {
    beforeAll(() => setMenuLanguage('ja'));
    afterAll(() => setMenuLanguage('en'));

    /** Each menu item the Reference introduces: 「種類」(Kind), its Japanese and its English. */
    const items = [...reference.matchAll(/「([^「」]*[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}][^「」]*)」\(([A-Z][A-Za-z ]*…?)(?:、[^)]*)?\)/gu)]
        .map((match) => ({ japanese: match[1]!, english: match[2]! }));

    it('finds the menu items it introduces', () => {
        expect(items.length).toBeGreaterThanOrEqual(25);
    });

    it.each(items)('「$japanese」 is the menus\' word for $english', ({ japanese, english }) => {
        expect(hasJapanese(english), `the menus have ${english}`).toBe(true);
        expect(tr(english)).toBe(japanese);
    });

    it('names every kind a shape may be', () => {
        // Japanese prose sets no space beside Latin letters (`XYパッド`), as the menus do.
        const close = (text: string): string => text.replace(/ /gu, '');
        const kinds = INPUT_KINDS.map((kind) => tr(INPUT_KIND_NAMES[kind]));
        expect(kinds.filter((kind) => !close(reference).includes(close(kind)))).toEqual([]);
    });

    it('links within itself only to sections it has', () => {
        const targets = [...document.querySelectorAll('a[href^="#"]')].map((link) => link.getAttribute('href')!.slice(1)).filter((id) => id !== '');
        expect(targets.filter((id) => !document.getElementById(id))).toEqual([]);
    });
});

describe('RB-VER-014-B: the common functions', () => {
    /** The functions each table under `section` lists in its first column, as Ajisai spells them. */
    const listed = (section: string): string[] => [...document.querySelectorAll(`#${section} tbody tr`)]
        .map((row) => row.querySelector('td')!.textContent!.trim())
        .flatMap((cell) => cell.split('・'))
        .filter((name) => /^[A-Z][A-Z-]+$/u.test(name));
    const documented = [...listed('common-functions'), ...listed('datetime')];
    /** Ajisai's alone, as its languages have random functions of their own; documented beside the states. */
    const AJISAI_ONLY = ['RANDOMS'];

    it('are, in the Reference, exactly those Rikyu Builder gives a language', () => {
        const given = definedWords(RIKYU_BUILDER_WORDS).filter((name) => !name.startsWith('RB-'));
        expect([...documented, ...AJISAI_ONLY].sort()).toEqual([...given].sort());
    });

    it('are each named in the specification', () => {
        expect(documented.filter((name) => !specification.includes(name))).toEqual([]);
    });

    it('are given to Lua and Scheme too, each in its own spelling', async () => {
        const lua = new Set((await loadLuaGuest()).words!());
        const scheme = new Set((await loadSchemeGuest()).words!());
        expect(documented.filter((name) => !lua.has(name.toLowerCase().replace(/-/gu, '_')))).toEqual([]);
        expect(documented.filter((name) => !scheme.has(name.toLowerCase()))).toEqual([]);
    });
});
