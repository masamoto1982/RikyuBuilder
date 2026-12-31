// RB-VER-002-P and RB-VER-007-P — how a number is written, and what an input's
// range holds, on every small fraction.

import { describe, it } from 'vitest';
import type { GuestValue } from './guest-language';
import { prover, span } from '../proof-support';
import { rangeValue, readRange } from './range-input';
import { showFixed, showRational } from './value-display';

/** The number a numeral (`-12.5`) names, times 10^20: every numeral here has far fewer digits after its point. */
const UNIT = 10n ** 20n;
const scaled = (numeral: string): bigint => {
    const [, sign, whole, part = ''] = /^(-?)(\d+)(?:\.(\d+))?$/u.exec(numeral)!;
    return BigInt(`${sign}${whole}${part.padEnd(20, '0')}`);
};
const abs = (n: bigint): bigint => (n < 0n ? -n : n);

describe('RB-VER-002-P: a number is written exactly, or marked ≈ and rounded', () => {
    it('writes every n/d with |n| up to 400 and d up to 200, in every number of places, within half of its last digit', () => {
        const proof = prover();
        for (const n of span(-400, 400)) for (const d of span(1, 200)) for (const places of [0, 1, 2, 6]) {
            proof.next();
            const text = showFixed(BigInt(n), BigInt(d), places);
            const marked = text.startsWith('≈');
            const numeral = marked ? text.slice(1) : text;
            // |shown − n/d| · d · UNIT, in whole numbers.
            const off = scaled(numeral) * BigInt(d) - BigInt(n) * UNIT;
            const half = (UNIT / 10n ** BigInt(places)) * BigInt(d);
            const digits = numeral.split('.')[1]?.length ?? 0;
            proof.holds(marked === (off !== 0n) && 2n * abs(off) <= half && digits === places, () => ({ n, d, places, text }));
            // A tie goes away from zero, and nothing is written as minus zero.
            proof.holds(2n * abs(off) !== half || (off > 0n) === (n > 0), () => ({ n, d, places, text, law: 'tie' }));
            proof.holds(!/^-0(\.0*)?$/u.test(numeral), () => ({ n, d, places, text, law: 'minus zero' }));
        }
        proof.covered(801 * 200 * 4);
    });

    it('writes every n/d with |n| up to 400 and d up to 200 in full or to ten significant digits', () => {
        const proof = prover();
        for (const n of span(-400, 400)) for (const d of span(1, 200)) {
            proof.next();
            const text = showRational(BigInt(n), BigInt(d));
            const marked = text.startsWith('≈');
            const numeral = marked ? text.slice(1) : text;
            const off = abs(scaled(numeral) * BigInt(d) - BigInt(n) * UNIT);
            proof.holds(marked === (off !== 0n), () => ({ n, d, text }));
            // Half of the tenth significant digit: at most 5 · 10^-10 of the number itself.
            proof.holds(off * 2n * 10n ** 9n <= abs(BigInt(n)) * UNIT, () => ({ n, d, text, law: 'ten digits' }));
        }
        proof.covered(801 * 200);
    });
});

describe('RB-VER-007-P: the values of a slider\'s range', () => {
    const num = (n: number, d: number): GuestValue => {
        const [a, b] = [Math.abs(n), d];
        const divisor = ((x: number, y: number): number => { while (y) [x, y] = [y, x % y]; return x || 1; })(a, b);
        return { t: 'num', n: String(n / divisor), d: String(d / divisor) };
    };

    it('are min + k·step exactly, from the least up to the last that is not past the greatest, for all bounds and steps in twelfths', () => {
        const proof = prover();
        for (const min of span(-12, 12)) for (const max of span(-12, 24)) for (const step of span(-1, 12)) {
            proof.next();
            const range = readRange({ value: { t: 'list', items: [num(min, 12), num(max, 12), num(step, 12)] } });
            const sound = step > 0 && max >= min;
            proof.holds(('problem' in range) === !sound, () => ({ min, max, step, range: String('problem' in range) }));
            if ('problem' in range) continue;
            proof.holds(min + range.steps * step <= max && min + (range.steps + 1) * step > max, () => ({ min, max, step, steps: range.steps }));
            // One notch past either end stands at that end.
            for (const notch of span(-1, range.steps + 1)) {
                const at = Math.min(Math.max(notch, 0), range.steps);
                const [value, meant] = [rangeValue(range, notch), num(min + at * step, 12)];
                proof.holds(value.t === 'num' && meant.t === 'num' && value.n === meant.n && value.d === meant.d, () => ({ min, max, step, notch, value, meant }));
            }
        }
        proof.covered(25 * 37 * 14);
    });

    it('given as decimals, are each the very float its decimal reads as (0.1 to 2 places, never a hair off)', () => {
        const proof = prover();
        const float = (hundredths: number): number => Number(`${hundredths < 0 ? '-' : ''}${Math.floor(Math.abs(hundredths) / 100)}.${String(Math.abs(hundredths) % 100).padStart(2, '0')}`);
        for (const min of span(-100, 100)) for (const step of [1, 2, 3, 5, 7, 10, 25]) {
            proof.next();
            const range = readRange({ value: { t: 'list', items: [min, 100, step].map((each) => ({ t: 'float' as const, v: float(each) })) } });
            if ('problem' in range) throw new Error(range.problem);
            proof.holds(range.steps === Math.floor((100 - min) / step), () => ({ min, step, steps: range.steps }));
            for (const k of span(0, range.steps)) {
                const value = rangeValue(range, k);
                proof.holds(value.t === 'float' && value.v === float(min + k * step) + 0, () => ({ min, step, k, value }));
            }
        }
        proof.covered(201 * 7);
    });
});
