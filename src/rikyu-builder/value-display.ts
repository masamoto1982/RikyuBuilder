// How Rikyu Builder writes a shape's value (SPECIFICATION.md), the
// same whatever language worked it out. The text is either exactly the
// value or starts with `≈`: a number whose denominator has no prime factor
// but 2 and 5 is written as its decimal in full while that takes at most
// fifteen significant digits, and every other number is rounded to ten, a
// tie away from zero (`1/3` is `≈0.3333333333`), or to fewer where the shape
// is too narrow for ten. A binary float is written as its language writes
// it, the shortest decimal that reads back as that float, while that takes
// at most fifteen significant digits; else rounded to fifteen and marked
// (`≈518.4` for 518.4000000000001). Lists, records, NIL and truth values
// are written in Rikyu Builder's own notation (RIKYU_BUILDER_NOTATION), the
// same in a sheet of any language, as the specification says; a value
// written into a formula is written in that formula's language. Nothing
// here is part of the value: what a formula reads is the value itself. The
// numbers are written by the core (rust/src/decimal.rs).

import * as core from './core';
import type { GuestValue, Notation } from './guest-language';
import { timeText } from './time-values';

const SIGNIFICANT = 10;
/** The most significant digits a float's shortest decimal is written with in full. */
const FLOAT_DIGITS = 15;

/** A number to be written rounded: its sign, its exponent (null below the smallest looked at) and its first seventeen digits, cut. */
export type Approximation = core.Approximation;

/** A number `n / d` as Rikyu Builder writes it, an approximation to `significant` digits. */
export const showRational = (numerator: bigint, denominator: bigint, significant = SIGNIFICANT): string =>
    core.showRational(numerator, denominator, significant);

/** The exact rational a binary float is; NaN is `0/0` and either infinity `1/0`. */
export const rationalOfFloat = (v: number): core.Rational => core.rationalOfFloat(v);

/**
 * The rational a float is written as: the shortest decimal that reads back
 * as it, while that has at most fifteen significant digits, else exactly what it is.
 */
const rationalShown = (v: number): core.Rational =>
    Number.isFinite(v) && Number(v.toPrecision(FLOAT_DIGITS)) === v ? core.rationalOfDecimal(String(v)) : core.rationalOfFloat(v);

/**
 * `n / d` with exactly `places` digits after the point, a tie away from
 * zero, marked `≈` unless that is the number exactly (`1/3` at two places
 * is `≈0.33`, `1/4` is `0.25`). The two points over zero have no decimal
 * and are written as themselves.
 */
export const showFixed = (numerator: bigint, denominator: bigint, places: number): string =>
    core.showFixed(numerator, denominator, places);

const showNumberAt = (value: GuestValue, places: number): string | null => {
    switch (value.t) {
        case 'num':
            return core.showFixed(value.n, value.d, places);
        case 'float':
            return core.showFixed(...rationalShown(value.v), places);
        case 'real':
            return core.showFixedApproximation(value, places);
        default:
            return null;
    }
};

const showNumber = (value: GuestValue, significant: number): string | null => {
    switch (value.t) {
        case 'num':
            return core.showRational(value.n, value.d, significant);
        case 'float':
            return core.showRational(...rationalShown(value.v), significant);
        case 'real':
            return core.showApproximation(value, significant);
        default:
            return null;
    }
};

/**
 * The parts `value` is rounded from when Rikyu Builder writes it with a
 * `≈`, worked out once so a shape too narrow for ten digits can try fewer
 * (`showApproximation`) without reading a long number again; null for a
 * value that is no number.
 */
export const approximationOf = (value: GuestValue): Approximation | null => {
    switch (value.t) {
        case 'num':
            return BigInt(value.d) === 0n ? null : core.leadingParts(value.n, value.d);
        case 'float':
            return Number.isFinite(value.v) ? core.leadingParts(...rationalShown(value.v)) : null;
        case 'real':
            return { sign: value.sign, exponent: value.exponent, digits: value.digits };
        default:
            return null;
    }
};

/** A number given by `approximationOf`, rounded to `significant` digits and marked, as `showValue` writes it. */
export const showApproximation = (parts: Approximation, significant: number): string => core.showApproximation(parts, significant);

/**
 * Rikyu Builder's own notation, in which every shape shows its value whatever
 * language its formulas are in: `[ 1 2 ]`, `{ key: value }`, NIL, TRUE.
 * It is also how Ajisai writes a value, so what a shape shows can be
 * written back into an Ajisai formula as it stands.
 */
export const RIKYU_BUILDER_NOTATION: Notation = {
    nil: 'NIL',
    true: 'TRUE',
    false: 'FALSE',
    // The brackets stay with their first and last elements, so a narrow shape breaks a List between elements only.
    list: (items) => (items.length === 0 ? '[ ]' : `[\u00a0${items.join(' ')}\u00a0]`),
    record: (entries) => (entries.length === 0 ? '{ }' : `{\u00a0${entries.map(([key, item]) => `${key}: ${item}`).join(' ')}\u00a0}`),
    quote: (text) => `'${text}'`,
    bareKey: (text) => /^[^\s'[\]{}:.#][^\s'[\]{}:#]*$/u.test(text)
};

/** Ajisai's notation for writing a value into a formula: Rikyu Builder's own. */
export const AJISAI_NOTATION: Notation = RIKYU_BUILDER_NOTATION;

/**
 * How a value is written: its notation, the most significant digits an
 * approximation may have, and, given, how many digits a number has after
 * the point (a shape's Decimal places), in place of the rule above.
 */
export interface ShowOptions {
    readonly notation?: Notation;
    readonly significant?: number;
    readonly places?: number | null;
    readonly grouping?: boolean;
}

/**
 * `text`, a number as written above, with a comma between every three
 * digits before the point (`≈-1234567.5` → `≈-1,234,567.5`), as a shape
 * with Digit grouping writes it. The two points over zero, an exponent
 * and the digits after the point are left as they are.
 */
export const groupDigits = (text: string): string => core.groupDigits(text);

/** A value inside a List or Record: a String in quotes, as a program writes it. */
const showInside = (value: GuestValue, options: ShowOptions): string =>
    value.t === 'str' ? (options.notation ?? RIKYU_BUILDER_NOTATION).quote(value.v) : showValue(value, options);

/**
 * `value` as a shape shows it: a String as its text, a number by the rule
 * above, a List, a Record, NIL and a
 * truth value in Rikyu Builder's notation (`[ … ]`, `{ key: value … }`,
 * NIL, TRUE), whatever the formulas' language, a date, a time or a time
 * zone as ISO 8601 writes it (`time-values.ts`); `options.notation` is
 * for writing a value into a formula in that language instead.
 */
export const showValue = (value: GuestValue, options: ShowOptions = {}): string => {
    const notation = options.notation ?? RIKYU_BUILDER_NOTATION;
    if (value.t === 'record' && options.notation === undefined) {
        const time = timeText(value);
        if (time !== null) return time;
    }
    const number = options.places != null
        ? showNumberAt(value, options.places)
        : showNumber(value, options.significant ?? SIGNIFICANT);
    if (number !== null) return options.grouping === true ? groupDigits(number) : number;
    switch (value.t) {
        case 'str':
            return value.v;
        case 'bool':
            return value.v ? notation.true : notation.false;
        case 'nil':
            return notation.nil;
        case 'sym':
            return value.v;
        case 'list':
            return notation.list(value.items.map((item) => showInside(item, options)));
        case 'record':
            return notation.record(value.entries.map(([key, item]) => [
                key.t === 'str' && notation.bareKey(key.v) ? key.v : showInside(key, options),
                showInside(item, options)
            ] as const));
        default:
            return '';
    }
};

/**
 * Which of the two points over zero `value` is, if it is one: `1/0`, a
 * number divided by zero, or `0/0`, zero divided by zero (from a float,
 * an infinity or NaN). A shape marks them, as they read as numbers and
 * are not.
 */
export const overZero = (value: GuestValue): '1/0' | '0/0' | null => {
    if (value.t === 'num' && BigInt(value.d) === 0n) return BigInt(value.n) === 0n ? '0/0' : '1/0';
    if (value.t === 'float' && !Number.isFinite(value.v)) return Number.isNaN(value.v) ? '0/0' : '1/0';
    return null;
};

/** Whether `value` is a number of any kind. */
export const isNumber = (value: GuestValue): boolean => value.t === 'num' || value.t === 'float' || value.t === 'real';

/** `value` written exactly, as its language writes it where it says, else as shown. */
export const exactText = (value: GuestValue): string =>
    // A float's shortest decimal reads back as that very float.
    value.exact ?? (value.t === 'float' ? String(value.v) : showValue(value));

/** How many elements of a long List or Record a short writing shows. */
const SHORT_ITEMS = 8;

/** A List's size: `32 × 32` for a List of Lists all as long, else its length. */
const listSize = (items: readonly GuestValue[]): string => {
    const first = items[0];
    if (first?.t === 'list' && items.every((item) => item.t === 'list' && item.items.length === first.items.length)) {
        return `${items.length} × ${first.items.length}`;
    }
    return String(items.length);
};

/**
 * `value` written short, for a line that tells what a formula gives now (a
 * Next value, a rule, an effect): at most `room` characters, a long List or
 * Record cut after its first elements and its size added
 * (`[ [ 0 0 0 … (32 × 32)`), so a large value never fills the panel. Only
 * the first elements are written at all.
 */
export const shortValue = (value: GuestValue, room = 40): string => {
    const long = (value.t === 'list' && value.items.length > SHORT_ITEMS) || (value.t === 'record' && value.entries.length > SHORT_ITEMS);
    const shown = value.t === 'list' && long
        ? showValue({ t: 'list', items: value.items.slice(0, SHORT_ITEMS) })
        : value.t === 'record' && long ? showValue({ t: 'record', entries: value.entries.slice(0, SHORT_ITEMS) }) : showValue(value);
    const size = value.t === 'list' ? listSize(value.items) : value.t === 'record' ? `${value.entries.length} keys` : '';
    if (!long && shown.length <= room) return shown;
    const cut = shown.length > room ? shown.slice(0, room - 1) : shown.replace(/[\u00a0 ]*[\]}]$/u, ' ');
    return `${cut.trimEnd()} … (${size || `${shown.length} characters`})`;
};

/** The longest exact value written whole as a title; a longer one gives its start and its length. */
const EXACT_TITLE_LENGTH = 1000;

/** `text`, an exact value, short enough for a title: its first 200 characters and how long it is, when it is long (`… (247,113 characters)`). */
export const shortExact = (text: string): string =>
    text.length <= EXACT_TITLE_LENGTH ? text : `${text.slice(0, 200)}… (${text.length.toLocaleString('en-US')} characters)`;
