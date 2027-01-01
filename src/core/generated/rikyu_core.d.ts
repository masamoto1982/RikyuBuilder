/* tslint:disable */
/* eslint-disable */

/**
 * The saver of one workbook.
 */
export class Saver {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * The number of the save begun, to be given to `end`; nothing when none is to be.
     */
    begin(): number | undefined;
    change(): void;
    end(save: number, ok: boolean): void;
    constructor();
    settled(): boolean;
}

export function civil_from_days(days: number): Float64Array;

export function clamp_notch(steps: number, notch: number): number;

export function days_from_civil(year: number, month: number, day: number): number;

export function group_digits(text: string): string;

/**
 * How many states to keep and how many of the oldest to drop, then the new length and place.
 */
export function history_record(len: number, at: number, limit: number): Uint32Array;

export function history_redo(len: number, at: number): number | undefined;

export function history_undo(len: number, at: number): number | undefined;

/**
 * What a file holds: 0 nothing, 1 whole, 2 damaged, 3 newer.
 */
export function keeping_found(empty: boolean, readable: boolean, version?: number | null): number;

/**
 * The copies to read and write, 0 the main one and 1 the spare: nothing when
 * neither may be written; else the one to read (2 for none kept yet), then
 * the two in the order they are written.
 */
export function keeping_plan(main: number, spare: number): Uint8Array;

/**
 * Whether a workbook may be opened: 0 yes, 1 it is of a newer app, 2 no sheet of it can be read.
 */
export function keeping_verdict(format: number | null | undefined, sheets: number): number;

/**
 * `-` or nothing, the exponent or nothing, and the first digits, each after a comma.
 */
export function leading_parts(n: string, d: string): string;

export function offset_seconds(text: string): number | undefined;

/**
 * How many steps the range holds, or why it holds none: -1 its step, -2 its bounds, -3 too many.
 */
export function range_steps(min_n: string, min_d: string, max_n: string, max_d: string, step_n: string, step_d: string): number;

export function range_value(min_n: string, min_d: string, step_n: string, step_d: string, notch: number): string;

export function rational_of_decimal(text: string): string | undefined;

export function rational_of_float(v: number): string;

/**
 * The JSON of the `GuestValue` that `text` (UTF-16) names.
 */
export function read_json(text: Uint16Array | number[]): string | undefined;

/**
 * The kind of date or time typed, and its amount after a space.
 */
export function read_time(text: string): string | undefined;

export function reduced(n: string, d: string): string;

/**
 * `boxes` holds each shape's left, top, right and bottom.
 */
export function restack(boxes: Float64Array | number[], chosen: Uint8Array | number[], how: string): Uint32Array;

export function retry_delay(failures: number): number;

export function short_decimal(text: string): string | undefined;

export function show_approximation(negative: boolean, exponent: number | null | undefined, digits: string, significant: number): string;

export function show_fixed(n: string, d: string, places: number): string;

export function show_fixed_approximation(negative: boolean, exponent: number | null | undefined, digits: string, places: number): string;

export function show_rational(n: string, d: string, significant: number): string;

export function time_text(kind: string, n: string, d: string): string | undefined;

/**
 * Breaks the loops among `parents` in place, and answers the drawing order.
 */
export function tree_order(parents: Int32Array): Uint32Array;

export function typed_number(text: string): string | undefined;

export function why_text(text: string): string | undefined;

/**
 * `reads` holds each reference's reader and source, one pair after another.
 */
export function work_order(count: number, reads: Uint32Array | number[]): Uint32Array;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_saver_free: (a: number, b: number) => void;
    readonly civil_from_days: (a: number) => [number, number];
    readonly clamp_notch: (a: number, b: number) => number;
    readonly days_from_civil: (a: number, b: number, c: number) => number;
    readonly group_digits: (a: number, b: number) => [number, number];
    readonly history_record: (a: number, b: number, c: number) => [number, number];
    readonly history_redo: (a: number, b: number) => number;
    readonly history_undo: (a: number, b: number) => number;
    readonly keeping_found: (a: number, b: number, c: number, d: number) => number;
    readonly keeping_plan: (a: number, b: number) => [number, number];
    readonly keeping_verdict: (a: number, b: number, c: number) => number;
    readonly leading_parts: (a: number, b: number, c: number, d: number) => [number, number, number, number];
    readonly offset_seconds: (a: number, b: number) => number;
    readonly range_steps: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number) => [number, number, number];
    readonly range_value: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => [number, number, number, number];
    readonly rational_of_decimal: (a: number, b: number) => [number, number];
    readonly rational_of_float: (a: number) => [number, number];
    readonly read_json: (a: number, b: number) => [number, number];
    readonly read_time: (a: number, b: number) => [number, number];
    readonly reduced: (a: number, b: number, c: number, d: number) => [number, number, number, number];
    readonly restack: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number, number, number];
    readonly retry_delay: (a: number) => number;
    readonly saver_begin: (a: number) => number;
    readonly saver_change: (a: number) => void;
    readonly saver_end: (a: number, b: number, c: number) => void;
    readonly saver_new: () => number;
    readonly saver_settled: (a: number) => number;
    readonly short_decimal: (a: number, b: number) => [number, number];
    readonly show_approximation: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly show_fixed: (a: number, b: number, c: number, d: number, e: number) => [number, number, number, number];
    readonly show_fixed_approximation: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly show_rational: (a: number, b: number, c: number, d: number, e: number) => [number, number, number, number];
    readonly time_text: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number, number, number];
    readonly tree_order: (a: number, b: number, c: any) => [number, number];
    readonly typed_number: (a: number, b: number) => [number, number];
    readonly why_text: (a: number, b: number) => [number, number];
    readonly work_order: (a: number, b: number, c: number) => [number, number];
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
    readonly __externref_table_dealloc: (a: number) => void;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
