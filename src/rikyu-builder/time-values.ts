// Rikyu Builder's dates and times (SPECIFICATION.md), the same
// whatever language the formulas are in. There are four kinds, and none of
// them holds a time zone:
//
//   { timestamp: s }  an instant: seconds since 1970-01-01 00:00:00 UTC
//   { datetime: s }   a date and a time of day on no zone's clock: seconds
//                     since 1970-01-01 00:00:00 as a calendar names it
//   { date: n }       a date on no zone's calendar: days since 1970-01-01
//   { time: s }       a time of day on no date: seconds since midnight
//
// A time zone is what turns an instant into a calendar's name for it and
// back, so it is never part of a value: it is a value of its own, read from
// a shape where its name is typed (`Asia/Tokyo`), and handed to each
// conversion. Its rules are the browser's (Intl), written out as the
// instants its offset from UTC changes at, so every guest language converts
// with the same arithmetic and none needs a time zone database:
//
//   { zone: 'Asia/Tokyo', from: [ s … ], offset: [ s … ] }
//
// Seconds are exact numbers, so an instant carries any fraction of a
// second there is (a third of one, in a language that holds it exactly).
//
// The calendar, and how each is read and written, is the core's
// (rust/src/calendar.rs, rust/src/time_text.rs); the zones are the browser's.

import * as core from './core';
import type { GuestValue } from './guest-language';

export { civilFromDays, daysFromCivil } from './core';

/** The four kinds of date and time value, by the key each is kept under. */
export const TIME_KINDS = ['timestamp', 'datetime', 'date', 'time'] as const;
export type TimeKind = (typeof TIME_KINDS)[number];

// ---------------------------------------------------------------- values

type Rational = core.Rational;

const num = ([n, d]: Rational): GuestValue => ({ t: 'num', n: String(n), d: String(d) });

const str = (v: string): GuestValue => ({ t: 'str', v });

/** A value of one of the four kinds, its amount in lowest terms. */
export const timeValue = (kind: TimeKind, amount: Rational): GuestValue => ({ t: 'record', entries: [[str(kind), num(amount)]] });

/** The exact rational a number value is, or null for any other value (or a point over zero). */
const rationalOf = (value: GuestValue): Rational | null => {
    if (value.t === 'num') {
        const d = BigInt(value.d);
        if (d === 0n) return null;
        return d < 0n ? [-BigInt(value.n), -d] : [BigInt(value.n), d];
    }
    if (value.t === 'float' && Number.isFinite(value.v)) return core.rationalOfFloat(value.v);
    return null;
};

/** Which kind of date or time `value` is, and its amount, or null if it is none. */
export const timeOf = (value: GuestValue): { readonly kind: TimeKind; readonly amount: Rational } | null => {
    if (value.t !== 'record' || value.entries.length !== 1) return null;
    const [key, amount] = value.entries[0]!;
    if (key.t !== 'str' || !(TIME_KINDS as readonly string[]).includes(key.v)) return null;
    const rational = rationalOf(amount);
    return rational === null ? null : { kind: key.v as TimeKind, amount: rational };
};

/** The name of the time zone `value` is, or null if it is none. */
export const zoneNameOf = (value: GuestValue): string | null => {
    if (value.t !== 'record' || value.entries.length !== 3) return null;
    const entry = (key: string): GuestValue | undefined => value.entries.find(([k]) => k.t === 'str' && k.v === key)?.[1];
    const [name, from, offset] = [entry('zone'), entry('from'), entry('offset')];
    return name?.t === 'str' && from?.t === 'list' && offset?.t === 'list' ? name.v : null;
};

// --------------------------------------------------------------- writing

/**
 * How a shape shows a date or time value (ISO 8601), or null if `value`
 * is none: `2023-12-02T03:00:00Z` (an instant, named in UTC, the one name
 * that needs no zone chosen), `2023-12-02 12:00:00`, `2023-12-02`,
 * `12:00:00`; a time zone shows its name. A second with more than nine
 * digits after the point is rounded to nine and the whole marked `≈`.
 */
export const timeText = (value: GuestValue): string | null => {
    const zone = zoneNameOf(value);
    if (zone !== null) return zone;
    const time = timeOf(value);
    return time === null ? null : core.timeText(time.kind, time.amount);
};

// --------------------------------------------------------------- reading

const FIXED_OFFSET = /^([+-])(\d{2}):(\d{2})$/u;
/** An IANA zone's name (`Asia/Tokyo`, `America/Argentina/Buenos_Aires`, `Etc/GMT+9`). */
const ZONE_NAME = /^[A-Za-z][A-Za-z0-9_+-]*(?:\/[A-Za-z0-9_+-]+)+$/u;

/**
 * The value text typed into a shape names, if it is a date, a time or a
 * time zone, as a spreadsheet reads a date typed in: `2023-12-02` (date),
 * `12:00` or `12:00:30.5` (time), `2023-12-02 12:00` (datetime, `T` in
 * place of the space too), `2023-12-02T03:00Z` or `…+09:00` (timestamp: an
 * offset written with it names one instant), and `UTC`, `+09:00` or an IANA
 * name such as `Asia/Tokyo` (time zone). Anything else, a date that is no
 * day of the calendar among it, is null.
 */
export const timeLiteral = (typed: string): GuestValue | null => {
    const text = typed.trim();
    const time = core.readTime(text);
    return time === null ? zoneValue(text) : timeValue(time.kind as TimeKind, time.amount);
};

/**
 * Why `typed`, which looks like a date or a time, is kept as text rather
 * than read as one (`2027-02-29`: 2027 has no 29 February); null when it
 * is read as one, or does not look like one at all.
 */
export const notTimeReason = (typed: string): string | null => core.whyText(typed.trim());

// ----------------------------------------------------------------- zones

/** The first and last instants whose offsets a zone's rules are written out for: 1900 up to 2100. */
const FIRST = Date.UTC(1900, 0, 1) / 1000;
const LAST = Date.UTC(2100, 0, 1) / 1000;
/** How far apart the offset is looked at before a change is narrowed to its second. */
const STEP = 7 * 86_400;

const zones = new Map<string, GuestValue | null>();

/** The offset from UTC, in seconds, that `format`'s zone has at the instant `second`. */
const offsetAt = (format: Intl.DateTimeFormat, second: number): number => {
    const parts: Record<string, number> = {};
    for (const part of format.formatToParts(new Date(second * 1000))) {
        if (part.type !== 'literal') parts[part.type] = Number(part.value);
    }
    const named = Date.UTC(parts['year']!, parts['month']! - 1, parts['day']!, parts['hour']! % 24, parts['minute']!, parts['second']!) / 1000;
    return named - second;
};

const zoneRecord = (name: string, from: readonly number[], offset: readonly number[]): GuestValue => ({
    t: 'record',
    entries: [
        [str('zone'), str(name)],
        [str('from'), { t: 'list', items: from.map((s) => num([BigInt(s), 1n])) }],
        [str('offset'), { t: 'list', items: offset.map((s) => num([BigInt(s), 1n])) }]
    ]
});

/**
 * The time zone `name` names, as a value, or null if it names none:
 * `UTC`, a fixed offset (`+09:00`), or a zone the browser knows by its
 * IANA name, with its offset from UTC written out from 1900 to 2100 (each
 * change found to the second; before 1900 the first offset holds, after
 * 2100 the last).
 */
export const zoneValue = (name: string): GuestValue | null => {
    if (zones.has(name)) return zones.get(name)!;
    let value: GuestValue | null = null;
    if (name === 'UTC') value = zoneRecord(name, [FIRST], [0]);
    else if (FIXED_OFFSET.test(name)) {
        const offset = core.offsetSeconds(name);
        value = offset === null ? null : zoneRecord(name, [FIRST], [offset]);
    } else if (ZONE_NAME.test(name)) {
        let format: Intl.DateTimeFormat | null = null;
        try {
            format = new Intl.DateTimeFormat('en-US', {
                timeZone: name, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric',
                hour: 'numeric', minute: 'numeric', second: 'numeric'
            });
        } catch {
            format = null;
        }
        if (format) {
            const from = [FIRST];
            const offsets = [offsetAt(format, FIRST)];
            let before = offsets[0]!;
            for (let at = FIRST + STEP; at < LAST + STEP; at += STEP) {
                const now = offsetAt(format, Math.min(at, LAST));
                if (now === before) continue;
                // The change lies after `at - STEP` and by `at`: narrowed to its second.
                let [low, high] = [at - STEP, Math.min(at, LAST)];
                while (high - low > 1) {
                    const middle = Math.floor((low + high) / 2);
                    if (offsetAt(format, middle) === before) low = middle;
                    else high = middle;
                }
                from.push(high);
                offsets.push(now);
                before = now;
            }
            value = zoneRecord(name, from, offsets);
        }
    }
    zones.set(name, value);
    return value;
};
