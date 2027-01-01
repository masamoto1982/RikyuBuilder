// RB-VER-003-P, RB-VER-004-P and RB-VER-009-P — what is kept and compared:
// the projects in the desktop app's file, two values told alike, and the lines
// that come from a serial port.

import { describe, it } from 'vitest';
import type { GuestValue } from './guest-language';
import { prover, sequences, span } from '../proof-support';
import type { BookStore } from './book-store';
import { createFileBookStore } from './file-book-store';
import { sameValue } from './same-value';
import { LineSplitter } from './serial-ports';

describe('RB-VER-003-P: the projects kept in one file', () => {
    interface Model { books: Map<string, { name: string; book: unknown }>; shown: string | null }
    const operations: readonly { name: string; ask: (store: BookStore) => Promise<void>; means: (model: Model) => void }[] = ['a', 'b'].flatMap((key) => [
        ...[1, 2].map((book) => ({
            name: `save ${key} ${book}`,
            ask: (store: BookStore) => store.save(key, { book }, `new ${key}`),
            means: ({ books }: Model) => { books.set(key, { name: books.get(key)?.name ?? `new ${key}`, book: { book } }); }
        })),
        {
            name: `rename ${key}`,
            ask: (store: BookStore) => store.rename(key, `renamed ${key}`),
            means: ({ books }: Model) => { const kept = books.get(key); if (kept) books.set(key, { ...kept, name: `renamed ${key}` }); }
        },
        { name: `remove ${key}`, ask: (store: BookStore) => store.remove(key), means: ({ books }: Model) => { books.delete(key); } },
        { name: `show ${key}`, ask: (store: BookStore) => store.setShown(key), means: (model: Model) => { model.shown = key; } }
    ]);

    it('holds what every sequence of 4 changes asked for at once leaves, none written over by another', async () => {
        const proof = prover();
        for (const changes of sequences(operations, 4)) {
            proof.next();
            const disk = new Map<string, string>();
            const store = createFileBookStore({
                exists: async (name) => disk.has(name),
                read: async (name) => disk.get(name)!,
                write: async (name, text) => { disk.set(name, text); }
            });
            const model: Model = { books: new Map(), shown: null };
            // Asked for one after another without waiting, as the app may.
            await Promise.all(changes.map((change) => change.ask(store)));
            for (const change of changes) change.means(model);
            const kept = new Map<string, unknown>();
            for (const { key, name } of await store.list()) kept.set(key, { name, book: await store.load(key) });
            const sorted = (map: Map<string, unknown>): string => JSON.stringify([...map].sort(([x], [y]) => x.localeCompare(y)));
            proof.holds(sorted(kept) === sorted(model.books) && (await store.shown()) === model.shown,
                () => ({ changes: changes.map((change) => change.name), kept: [...kept], meant: [...model.books] }));
        }
        proof.covered(10 ** 4);
    });
});

describe('RB-VER-004-P: whether two values are the same', () => {
    // Values as plain data, without a guest's own form (`own`): with one on some
    // of three values and not on others, sameness is by the data they share.
    const plain: readonly GuestValue[] = [
        { t: 'nil' }, { t: 'bool', v: true }, { t: 'bool', v: false }, { t: 'num', n: '1', d: '1' }, { t: 'num', n: '1', d: '2' }, { t: 'float', v: 1 },
        { t: 'str', v: '1' }, { t: 'sym', v: '1' }, { t: 'str', v: '' }, { t: 'real', sign: '', exponent: 0, digits: '14142135623730950' }
    ];
    const lists: GuestValue[] = [0, 1, 2].flatMap((length) => [...sequences(plain.slice(0, 7), length)].map((items): GuestValue => ({ t: 'list', items: [...items] })));
    const records: GuestValue[] = plain.flatMap((value) => ['a', 'b'].map((key): GuestValue => ({ t: 'record', entries: [[{ t: 'str', v: key }, value]] })));
    const values = [...plain, ...lists, ...records];

    it('is exactly being written the same, for every pair of values up to a List of two or a Record of one', () => {
        const proof = prover();
        const written = values.map((value) => JSON.stringify(value));
        values.forEach((a, i) => values.forEach((_, j) => {
            proof.next();
            const b = JSON.parse(written[j]!) as GuestValue;
            proof.holds(sameValue(a, b) === (written[i] === written[j]), () => ({ a, b }));
        }));
        proof.covered((10 + 1 + 7 + 49 + 20) ** 2);
    });
});

describe('RB-VER-009-P: the lines a serial port sends', () => {
    it('are the same however their bytes are cut, for every 6 bytes of letters, line ends and a two-byte letter', () => {
        const proof = prover();
        // `é` is C3 A9: a cut may fall inside it, and either half may stand alone.
        for (const sent of sequences([0x61, 0x0a, 0x0d, 0xc3, 0xa9], 6)) {
            const bytes = Uint8Array.from([...sent, 0x0a]);
            const text = new TextDecoder().decode(bytes);
            const meant = JSON.stringify(text.split('\n').slice(0, -1).map((line) => line.replace(/\r$/u, '')));
            for (const cuts of span(0, 2 ** 6 - 1)) {
                proof.next();
                const splitter = new LineSplitter();
                const lines: string[] = [];
                let from = 0;
                for (let at = 1; at <= bytes.length; at += 1) {
                    if (at < bytes.length && !((cuts >> (at - 1)) & 1)) continue;
                    lines.push(...splitter.push(bytes.slice(from, at)));
                    from = at;
                }
                proof.holds(JSON.stringify(lines) === meant, () => ({ bytes: [...bytes], cuts, lines, meant }));
            }
        }
        proof.covered(5 ** 6 * 2 ** 6);
    });
});
