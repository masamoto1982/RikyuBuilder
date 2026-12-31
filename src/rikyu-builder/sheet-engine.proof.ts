// RB-VER-001-P — the calculation engine, proved on every small workbook.
//
// The laws (SPECIFICATION.md, Sheet; RB-REQ-001):
//   - a shape's result is what its formula and its sources' results give, a
//     shape that reaches itself is a circular reference, and one that reads
//     a shape in error is in error;
//   - a change works out again only the shapes it reaches, and comes out as
//     working everything out afresh would.
//
// The expected results come from `meaning` below, which follows references
// recursively and shares nothing with the engine's order (Kahn's).

import { describe, it } from 'vitest';
import type { GuestLanguage } from './guest-language';
import { prover, sequences, subsets } from '../proof-support';
import { SheetEngine, type EngineShape, type ShapeResult } from './sheet-engine';

/** A language of sums: `a b 1` is the values of `a` and `b`, and 1, added modulo 2; a sum with `!` fails. */
const sums: GuestLanguage = {
    name: 'Sums',
    read: (text) => ({ names: text.split(' ').filter((word) => /^[a-z]$/u.test(word)), plain: false }),
    evaluate: (text, values) => {
        if (text.includes('!')) return { error: 'fails' };
        const total = text.split(' ').reduce((sum, word) => {
            const value = values[word];
            return sum + (value?.t === 'num' ? Number(value.n) : Number(word));
        }, 0);
        // Modulo 2, so that a change often leaves a value as it was and must stop there.
        return { t: 'num', n: String(total % 2), d: '1' };
    },
    rename: (text) => text,
    reserved: () => false
};

/** What a shape holds: the shapes it reads, by place, and what it adds (or `!`, a failure of its own). */
interface Content {
    readonly reads: readonly number[];
    readonly own: string;
}
type Workbook = readonly Content[];

const NAMES = ['a', 'b', 'c', 'd'];
const engineShape = ({ reads, own }: Content, at: number): EngineShape => ({
    id: NAMES[at]!, name: NAMES[at]!, sheet: 'S', cell: { kind: 'formula', text: [...reads.map((each) => NAMES[each]!), own].join(' ') }
});

/** The shapes `at` reaches by its references, itself only if it reads itself or is come back to. */
const reach = (book: Workbook, at: number, found = new Set<number>()): Set<number> => {
    for (const source of book[at]!.reads) {
        if (found.has(source)) continue;
        found.add(source);
        reach(book, source, found);
    }
    return found;
};

/** What the shape at `at` must show, as text: worked out by following its references. */
const meaning = (book: Workbook, at: number): string => {
    if ([at, ...reach(book, at)].some((each) => reach(book, each).has(each))) return 'Circular reference';
    const { reads, own } = book[at]!;
    const sources = reads.map((source) => meaning(book, source));
    const wrong = sources.findIndex((source) => !/^[01]$/u.test(source));
    if (wrong >= 0) return `Refers to ${NAMES[reads[wrong]!]}, which has an error`;
    if (own === '!') return 'fails';
    return String((sources.reduce((sum, source) => sum + Number(source), 0) + Number(own)) % 2);
};

const shown = (result: ShapeResult | undefined): string => {
    if (result === undefined) return 'nothing';
    return result.error ?? (result.value?.t === 'num' ? result.value.n : 'another value');
};

describe('RB-VER-001-P: the engine on every small workbook', () => {
    it('shows what each formula means, on every graph of references among up to 4 shapes', () => {
        const proof = prover();
        for (const count of [1, 2, 3, 4]) {
            const contents = subsets(Array.from({ length: count }, (_, at) => at)).map((reads): Content => ({ reads, own: '1' }));
            for (const book of sequences(contents, count)) {
                proof.next();
                const { results } = new SheetEngine(sums).update(book.map(engineShape));
                book.forEach((_, at) => proof.holds(shown(results.get(NAMES[at]!)) === meaning(book, at),
                    () => ({ book, at, shown: shown(results.get(NAMES[at]!)), meant: meaning(book, at) })));
            }
        }
        proof.covered(2 + 4 ** 2 + 8 ** 3 + 16 ** 4);
    });

    it('comes out after any change of one shape as worked out afresh, working out only what the change reaches', () => {
        const proof = prover();
        const contents = subsets([0, 1, 2]).flatMap((reads) => ['0', '1', '!'].map((own): Content => ({ reads, own })));
        for (const before of sequences(contents, 3)) {
            const shapes = before.map(engineShape);
            const meant = before.map((_, at) => meaning(before, at));
            for (let edited = 0; edited < 3; edited += 1) {
                // One engine carried through every edit of the shape and back, so what it keeps is tried again and again.
                const engine = new SheetEngine(sums);
                engine.update(shapes);
                for (const content of contents) {
                    proof.next();
                    const after = before.map((each, at) => (at === edited ? content : each));
                    const evaluated = engine.evaluations;
                    const worked = engine.update(after.map(engineShape));
                    const again = engine.evaluations - evaluated;
                    let reached = 0;
                    after.forEach((_, at) => {
                        const now = meaning(after, at);
                        proof.holds(shown(worked.results.get(NAMES[at]!)) === now, () => ({ before, after, at, shown: shown(worked.results.get(NAMES[at]!)), now }));
                        proof.holds(worked.changed.has(NAMES[at]!) === (now !== meant[at]), () => ({ before, after, at, changed: [...worked.changed] }));
                        if (at === edited || reach(after, at).has(edited)) reached += 1;
                    });
                    const same = content.own === before[edited]!.own && content.reads.join() === before[edited]!.reads.join();
                    proof.holds(again <= (same ? 0 : reached), () => ({ before, after, again, reached }));
                    engine.update(shapes);
                }
            }
        }
        proof.covered(24 ** 3 * 3 * 24);
    });
});
