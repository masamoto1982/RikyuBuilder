// RB-VER-014-A — every sample of the Reference shows what the Reference says.
//
// The page's own script (reference-rb.js) builds each sample's link, the app's
// own reader (readSampleHash) reads it, and the real language works it out, as
// when a reader presses 「Rikyu Builderで開く」. What each shape then shows is
// held to the 表示 column beside it.

import { readFileSync } from 'node:fs';
import { parseHTML } from 'linkedom';
import { beforeAll, describe, expect, it } from 'vitest';
import type { GuestLanguage } from '../rikyu-builder/guest-language';
import { savedLibraries } from '../rikyu-builder/card-model';
import { readSampleHash } from '../rikyu-builder/sample-link';
import type { AjisaiInterpreter } from '../wasm-interpreter-types';
import * as wasm from '../wasm/generated/ajisai_core.js';
import { ajisaiGuest } from './ajisai/ajisai-guest';
import { loadLuaGuest } from './lua/lua-guest';
import { loadSchemeGuest } from './scheme/scheme-guest';
import { Workbook } from './workbook-driver';

const read = (path: string): string => readFileSync(new URL(`../../public/docs/rikyu-builder/${path}`, import.meta.url), 'utf8');
const { document } = parseHTML(read('ja/index.html'));
new Function('document', read('reference-rb.js'))(document);

/** A List's brackets stay with their elements by no-break spaces, which the Reference writes as plain ones. */
const plainSpaces = (text: string): string => text.replace(/\u00a0/gu, ' ');

const samples = [...document.querySelectorAll('.sample')].map((sample) => ({
    name: sample.getAttribute('data-name') ?? '(no name)',
    language: sample.getAttribute('data-language') ?? 'Ajisai',
    link: sample.querySelector('.js-open-rikyu')?.getAttribute('href') ?? '',
    rows: [...sample.querySelectorAll('.ref-table tbody tr')].map((row) => {
        const cells = [...row.querySelectorAll('td')];
        const said = cells[3]!;
        return {
            shape: `${row.getAttribute('data-sheet') ?? 'Sheet1'}.${cells[0]!.textContent!.trim()}`,
            kind: row.getAttribute('data-kind') ?? 'value',
            label: row.querySelector('code.f')?.textContent ?? '',
            // What it shows is the cell's first piece of code; a cell in brackets describes a picture instead.
            described: said.textContent!.trim().startsWith('('),
            text: plainSpaces(said.querySelector('code')?.textContent ?? '')
        };
    })
}));

const guests = new Map<string, GuestLanguage>();
beforeAll(async () => {
    wasm.initSync({ module: readFileSync(new URL('../wasm/generated/ajisai_core_bg.wasm', import.meta.url)) });
    guests.set('Ajisai', ajisaiGuest(new wasm.AjisaiInterpreter() as unknown as AjisaiInterpreter));
    guests.set('Lua', await loadLuaGuest());
    guests.set('Scheme', await loadSchemeGuest());
});

/** The kinds that show something other than their value: a label, or a picture the Reference describes in words. */
const LABELLED: ReadonlySet<string> = new Set(['button', 'checkbox']);
const NUMBERED: ReadonlySet<string> = new Set(['slider', 'knob', 'clock']);

describe('RB-VER-014-A: the Reference\'s samples', () => {
    it('finds the samples, each named apart and each with a row for every shape', () => {
        expect(samples.length).toBeGreaterThanOrEqual(20);
        expect(new Set(samples.map((sample) => sample.name)).size).toBe(samples.length);
        for (const sample of samples) expect(sample.rows.length, sample.name).toBeGreaterThan(0);
    });

    it.each(samples)('$name shows what the Reference says', ({ link, language, rows }) => {
        const opened = readSampleHash(link.slice(link.indexOf('#')));
        expect(opened, 'the link opens as a workbook').not.toBeNull();
        const guest = guests.get(language)!;
        expect(guest.setLibrary?.(savedLibraries(opened!.book, language)[language] ?? '') ?? null).toBeNull();
        const workbook = new Workbook(opened!.book, guest);
        const shown = workbook.shown();
        // Text typed in shows as typed, though its value be a date or JSON (workspace.ts).
        const typed = new Map<string, string>(workbook.sheets.flatMap((sheet) => sheet.children
            .filter((card) => card.cell?.kind === 'text')
            .map((card) => [`${sheet.name}.${card.name}`, card.cell!.text.trim()])));
        expect(Object.keys(shown).sort()).toEqual(rows.map((row) => row.shape).sort());
        for (const { shape, kind, label, described, text } of rows) {
            const value = plainSpaces(typed.get(shape) ?? shown[shape]!);
            const where = `${shape} (${kind})`;
            if (text === '!') expect(value, where).toMatch(/^error: /u);
            else expect(value, where).not.toMatch(/^error: /u);
            if (text === '!') continue;
            if (LABELLED.has(kind)) expect(text, where).toBe(label);
            else if (NUMBERED.has(kind)) expect(value, where).toBe(text);
            else if (!described && text !== '') expect(value, where).toBe(text);
            else if (!described) expect(value, `${where} shows nothing`).toBe('NIL');
        }
        guest.setLibrary?.('');
    });
});
