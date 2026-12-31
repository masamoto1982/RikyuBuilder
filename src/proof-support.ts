// What the exhaustive proofs share (docs/quality/FORMAL_VERIFICATION.md): a
// proof runs the shipped code on every case of a finite space and counts the
// cases, so that a space that came out empty, or smaller than the one its
// document names, fails instead of passing with nothing shown.

import { expect } from 'vitest';

/** Every sequence of exactly `length` elements of `letters`, one at a time. The array is reused: copy it to keep it. */
export function* sequences<T>(letters: readonly T[], length: number): Generator<readonly T[]> {
    const places = Array.from({ length }, () => 0);
    if (length > 0 && letters.length === 0) return;
    const word = Array.from({ length }, () => letters[0]!);
    for (;;) {
        yield word;
        let at = length - 1;
        while (at >= 0 && places[at] === letters.length - 1) {
            places[at] = 0;
            word[at] = letters[0]!;
            at -= 1;
        }
        if (at < 0) return;
        places[at]! += 1;
        word[at] = letters[places[at]!]!;
    }
}

/** Every subset of `items`, each in the items' order. */
export const subsets = <T>(items: readonly T[]): T[][] =>
    Array.from({ length: 2 ** items.length }, (_, bits) => items.filter((_item, at) => (bits >> at) & 1));

/** Every whole number from `from` to `to`, both among them. */
export const span = (from: number, to: number): number[] => Array.from({ length: to - from + 1 }, (_, at) => from + at);

/**
 * Checks the cases of one proof. `holds` stops at the first counterexample
 * and prints it; `covered` states how many cases there must have been.
 * (An `expect` for each of a million cases would take minutes.)
 */
export const prover = (): { holds: (law: boolean, counterexample: () => unknown) => void; next: () => void; covered: (cases: number) => void } => {
    let cases = 0;
    return {
        next: () => { cases += 1; },
        holds: (law, counterexample) => {
            if (!law) throw new Error(`Counterexample: ${JSON.stringify(counterexample(), (_key, value: unknown) => (typeof value === 'bigint' ? `${value}n` : value))}`);
        },
        covered: (expected) => expect(cases, 'the number of cases looked at').toBe(expected)
    };
};
