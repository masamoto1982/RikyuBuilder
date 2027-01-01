// The Rust core (rust/, built into src/core/generated/ by
// scripts/build-core.sh): the rules of numbers, dates, ranges, order,
// history and keeping, proved with Kani. Every call to it is here, so that what crosses
// is in one place: a number of any size as decimal text, a fraction as `n/d`.

import init, * as core from '../core/generated/rikyu_core.js';

/** Starts the core; nothing of Rikyu Builder's may be worked out before it has. */
export const startCore = async (): Promise<void> => {
    await init();
};

export type Rational = readonly [bigint, bigint];

/** A fraction as the core writes it. */
const rational = (text: string): Rational => {
    const bar = text.indexOf('/');
    return [BigInt(text.slice(0, bar)), BigInt(text.slice(bar + 1))];
};
const rationalOrNull = (text: string | undefined): Rational | null => (text === undefined ? null : rational(text));

export const showRational = (n: bigint | string, d: bigint | string, significant: number): string =>
    core.show_rational(String(n), String(d), significant);
export const showFixed = (n: bigint | string, d: bigint | string, places: number): string =>
    core.show_fixed(String(n), String(d), places);

/** A number to be written rounded: its sign, its exponent (null below the smallest looked at) and its first digits, cut. */
export interface Approximation {
    readonly sign: '' | '-';
    readonly exponent: number | null;
    readonly digits: string;
}
export const leadingParts = (n: bigint | string, d: bigint | string): Approximation => {
    const [sign, exponent, digits] = core.leading_parts(String(n), String(d)).split(',') as ['' | '-', string, string];
    return { sign, exponent: exponent === '' ? null : Number(exponent), digits };
};
export const showApproximation = ({ sign, exponent, digits }: Approximation, significant: number): string =>
    core.show_approximation(sign === '-', exponent, digits, significant);
export const showFixedApproximation = ({ sign, exponent, digits }: Approximation, places: number): string =>
    core.show_fixed_approximation(sign === '-', exponent, digits, places);
export const groupDigits = (text: string): string => core.group_digits(text);

export const rationalOfFloat = (v: number): Rational => rational(core.rational_of_float(v));
export const rationalOfDecimal = (text: string): Rational => rational(core.rational_of_decimal(text)!);
export const typedNumber = (text: string): Rational | null => rationalOrNull(core.typed_number(text));
export const shortDecimal = (text: string): Rational | null => rationalOrNull(core.short_decimal(text));
export const reduced = (n: bigint | string, d: bigint | string): Rational => rational(core.reduced(String(n), String(d)));

export const daysFromCivil = (year: number, month: number, day: number): number => core.days_from_civil(year, month, day);
export const civilFromDays = (days: number): [number, number, number] => [...core.civil_from_days(days)] as [number, number, number];
/** The kind of date or time `text` names, and its amount in lowest terms. */
export const readTime = (text: string): { kind: string; amount: Rational } | null => {
    const read = core.read_time(text);
    if (read === undefined) return null;
    const [kind = '', amount = ''] = read.split(' ');
    return { kind, amount: rational(amount) };
};
export const timeText = (kind: string, [n, d]: Rational): string | null => core.time_text(kind, String(n), String(d)) ?? null;
export const whyText = (text: string): string | null => core.why_text(text) ?? null;
export const offsetSeconds = (text: string): number | null => core.offset_seconds(text) ?? null;

/** The JSON of the value `text` names, or null; given as UTF-16, so that a lone surrogate comes back as it was. */
export const readJson = (text: string): string | null => {
    const units = new Uint16Array(text.length);
    for (let at = 0; at < text.length; at += 1) units[at] = text.charCodeAt(at);
    return core.read_json(units) ?? null;
};

/** How many steps of `step` fit from `min` up to `max`; below 0, why there is no range (`NO_RANGE`). */
export const rangeSteps = (min: Rational, max: Rational, step: Rational): number =>
    core.range_steps(String(min[0]), String(min[1]), String(max[0]), String(max[1]), String(step[0]), String(step[1]));
export const NO_RANGE = { step: -1, backwards: -2, tooMany: -3 } as const;
export const rangeValue = (min: Rational, step: Rational, notch: number): Rational =>
    rational(core.range_value(String(min[0]), String(min[1]), String(step[0]), String(step[1]), notch));
export const clampNotch = (steps: number, notch: number): number => core.clamp_notch(steps, notch);

/** The order to work `count` shapes out in, given each one's reader and source in turn; one left out is in, or reads, a circular reference. */
export const workOrder = (count: number, reads: readonly number[]): Uint32Array => core.work_order(count, Uint32Array.from(reads));

/** The order that draws each shape after the one it is inside (-1 for none), and those parents with every loop broken. */
export const treeOrder = (parents: readonly number[]): { order: Uint32Array; parents: Int32Array } => {
    const kept = Int32Array.from(parents);
    return { order: core.tree_order(kept), parents: kept };
};
/** The new order of shapes given back to front, each by its left, top, right and bottom. */
export const restack = (boxes: readonly number[], chosen: readonly boolean[], how: 'forward' | 'backward' | 'front' | 'back'): Uint32Array =>
    core.restack(Float64Array.from(boxes), Uint8Array.from(chosen, Number), how);

/** What recording a state does: keep the first `keep`, add it, drop the `drop` oldest. */
export const historyRecord = (length: number, at: number, limit: number): { keep: number; drop: number; at: number } => {
    const [keep, drop, , now] = core.history_record(length, at, limit) as unknown as [number, number, number, number];
    return { keep, drop, at: now };
};
export const historyUndo = (length: number, at: number): number | null => core.history_undo(length, at) ?? null;
export const historyRedo = (length: number, at: number): number | null => core.history_redo(length, at) ?? null;

/** What a file of projects holds, to be given to `keepingPlan`. */
export const keepingFound = (empty: boolean, readable: boolean, version: number | undefined): number => core.keeping_found(empty, readable, version);
/** Which copy to read (0 the main one, 1 the spare, null where nothing is kept yet) and the order to write them in; null where neither may be written. */
export const keepingPlan = (main: number, spare: number): { read: number | null; write: readonly number[] } | null => {
    const [read, ...write] = core.keeping_plan(main, spare);
    return read === undefined ? null : { read: read === 2 ? null : read, write };
};
/** Whether a workbook of `format`, `sheets` of whose sheets can be read, may be opened and so saved over. */
export const workbookVerdict = (format: number | undefined, sheets: number): 'open' | 'newer' | 'empty' =>
    (['open', 'newer', 'empty'] as const)[core.keeping_verdict(format, sheets)]!;

/** Counts the changes made to a workbook and the saves of them. */
export const createSaver = (): core.Saver => new core.Saver();
/** The milliseconds to wait after `failures` failed saves in a row. */
export const retryDelay = (failures: number): number => core.retry_delay(failures);
