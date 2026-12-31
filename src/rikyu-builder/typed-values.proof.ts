// RB-VER-005-P — what text typed into a shape is read as, proved over every
// date of four-digit years, every second of a day, and every short JSON text.

import { describe, it } from 'vitest';
import type { GuestValue } from './guest-language';
import { prover, sequences } from '../proof-support';
import { jsonLiteral } from './json-values';
import { civilFromDays, daysFromCivil, timeLiteral, timeText } from './time-values';

const pad = (n: number, width = 2): string => String(n).padStart(width, '0');

/** The days of a month by the calendar's own rule, apart from the arithmetic under proof. */
const monthDays = (year: number, month: number): number => {
    if (month === 2) return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28;
    return [4, 6, 9, 11].includes(month) ? 30 : 31;
};

describe('RB-VER-005-P: dates and times', () => {
    it('counts the days of every date from 0000-01-01 to 9999-12-31 one by one, there and back', () => {
        const proof = prover();
        let days = -719_528;
        for (let year = 0; year <= 9999; year += 1) {
            for (let month = 1; month <= 12; month += 1) {
                for (let day = 1; day <= monthDays(year, month); day += 1) {
                    proof.next();
                    const [y, m, d] = civilFromDays(days);
                    proof.holds(daysFromCivil(year, month, day) === days && y === year && m === month && d === day, () => ({ year, month, day, days, back: [y, m, d] }));
                    days += 1;
                }
            }
        }
        proof.covered(25 * 146_097);
    });

    it('reads each date of a 400-year cycle that is one, and writes it back as typed; and no other', () => {
        const proof = prover();
        for (let year = 1800; year < 2200; year += 1) {
            for (let month = 0; month <= 13; month += 1) {
                for (let day = 0; day <= 32; day += 1) {
                    proof.next();
                    const text = `${year}-${pad(month)}-${pad(day)}`;
                    const read = timeLiteral(text);
                    const real = month >= 1 && month <= 12 && day >= 1 && day <= monthDays(year, month);
                    proof.holds(real ? read !== null && timeText(read) === text : read === null, () => ({ text, read }));
                }
            }
        }
        proof.covered(400 * 14 * 33);
    });

    it('reads every time of day to the second, alone and on a date before and after 1970, and writes it back', () => {
        const proof = prover();
        for (let second = 0; second < 86_400; second += 1) {
            const clock = `${pad(Math.floor(second / 3600))}:${pad(Math.floor(second / 60) % 60)}:${pad(second % 60)}`;
            for (const text of [clock, `1969-12-31 ${clock}`, `2024-02-29T${clock}Z`]) {
                proof.next();
                const read = timeLiteral(text);
                proof.holds(read !== null && timeText(read) === text, () => ({ text, read }));
            }
        }
        proof.covered(3 * 86_400);
    });

    it('reads no time of day past 23:59:59', () => {
        const proof = prover();
        for (let h = 0; h <= 99; h += 1) for (let m = 0; m <= 99; m += 1) for (const s of [0, 59, 60, 99]) {
            proof.next();
            const text = `${pad(h)}:${pad(m)}:${pad(s)}`;
            proof.holds((timeLiteral(text) !== null) === (h <= 23 && m <= 59 && s <= 59), () => ({ text }));
        }
        proof.covered(100 * 100 * 4);
    });
});

/** `parsed`, as JSON.parse reads it, in the form guests share: a member that is null left out. */
const asGuest = (parsed: unknown): unknown => {
    if (parsed === null) return { t: 'nil' };
    if (typeof parsed === 'string') return { t: 'str', v: parsed };
    if (typeof parsed === 'boolean') return { t: 'bool', v: parsed };
    if (typeof parsed === 'number') return { t: 'num', v: parsed === 0 ? 0 : parsed };
    if (Array.isArray(parsed)) return { t: 'list', items: parsed.map(asGuest) };
    return { t: 'record', entries: Object.entries(parsed as object).filter(([, member]) => member !== null).map(([key, member]) => [{ t: 'str', v: key }, asGuest(member)]) };
};
/** `value` with each exact number as the float JSON.parse would make of it. */
const withFloats = (value: GuestValue): unknown => {
    if (value.t === 'num') return { t: 'num', v: Number(value.n) / Number(value.d) };
    if (value.t === 'list') return { t: 'list', items: value.items.map(withFloats) };
    if (value.t === 'record') return { t: 'record', entries: value.entries.map(([key, member]) => [key, withFloats(member)]) };
    return value;
};
const parsedOf = (text: string): { value: unknown } | null => {
    try {
        return { value: JSON.parse(text) as unknown };
    } catch {
        return null;
    }
};

describe('RB-VER-005-P: JSON', () => {
    /** Whether `jsonLiteral` reads `text` as `JSON.parse` does, and nothing `JSON.parse` refuses. */
    const agrees = (proof: ReturnType<typeof prover>, text: string): void => {
        proof.next();
        const read = jsonLiteral(text);
        const parsed = parsedOf(text);
        proof.holds((read === null) === (parsed === null), () => ({ text, read, parsed }));
        if (read !== null && parsed !== null) {
            proof.holds(JSON.stringify(withFloats(read)) === JSON.stringify(asGuest(parsed.value)), () => ({ text, read, parsed }));
        }
    };

    it('reads every array and object of up to 5 characters past its bracket exactly when it is JSON', () => {
        const proof = prover();
        const letters = ['[', ']', '{', '}', '"', ',', ':', '0', '1', '-', '.', 'e', ' ', '\\'];
        for (let length = 0; length <= 5; length += 1) {
            for (const rest of sequences(letters, length)) for (const open of ['[', '{']) agrees(proof, open + rest.join(''));
        }
        proof.covered(2 * [0, 1, 2, 3, 4, 5].reduce((sum, length) => sum + letters.length ** length, 0));
    });

    it('reads every array and object of up to 5 tokens past its bracket exactly when it is JSON', () => {
        const proof = prover();
        const tokens = ['[', ']', '{', '}', ',', ':', '"a"', '"\\u00e9"', 'null', 'true', '-0.25e1'];
        for (let length = 0; length <= 5; length += 1) {
            for (const rest of sequences(tokens, length)) for (const open of ['[', '{']) agrees(proof, open + rest.join(''));
        }
        proof.covered(2 * [0, 1, 2, 3, 4, 5].reduce((sum, length) => sum + tokens.length ** length, 0));
    });
});
