// Turning the sheets half a page at a time (SPECIFICATION.md, The app): what
// is in sight is one sheet whole in the middle, or the joint of two sheets
// in the middle with both of them whole, and a turn goes from one to the
// other. The sheets run to the right, or, bound on the right as a manga is,
// to the left; two that face each other in the bound book touch, and any
// other two stand a little apart, where the reader turns the page.
//
// No DOM here: every rule is tested on its own.

import { SQUARE, type Orientation } from './card-model';

/** What is in sight: the sheet worked on, and which sheet beside it is whole in sight with it: the one before (-1), the one after (1) or none (0). */
export interface SheetView {
    readonly active: number;
    readonly beside: -1 | 0 | 1;
}

/** The room between two sheets that do not face each other, in the page's own pixels. */
export const SHEET_GAP = 4 * SQUARE;

/** `view` as `count` sheets allow it: with no sheet on the side it names, the sheet worked on is in sight alone. */
export const heldView = ({ active, beside }: SheetView, count: number): SheetView => {
    const other = active + beside;
    return { active, beside: other < 0 || other >= count ? 0 : beside };
};

/**
 * `view` turned one step forward (1) or back (-1) through `count` sheets:
 * half a sheet, or, where two do not fit (`whole`), to the next sheet alone.
 * The sheet worked on stays so for as long as it is in sight. Null before
 * the first sheet, 'add' past the last.
 */
export const turnView = (view: SheetView, way: -1 | 1, count: number, whole = false): SheetView | 'add' | null => {
    const held = heldView(view, count);
    // Counted in halves: an even place is a sheet alone, an odd one the joint after the sheet before it.
    const place = 2 * held.active + held.beside;
    const next = place + (whole && place % 2 === 0 ? 2 * way : way);
    if (next < 0) return null;
    if (next > 2 * (count - 1)) return 'add';
    if (next % 2 === 0) return { active: next / 2, beside: 0 };
    return { active: held.active, beside: next > 2 * held.active ? 1 : -1 };
};

/** `view` with the sheet at `index` worked on instead: where both are in sight already, neither moves. */
export const viewOn = (view: SheetView, index: number): SheetView =>
    view.beside !== 0 && index === view.active + view.beside
        ? { active: index, beside: view.beside === 1 ? -1 : 1 }
        : { active: index, beside: 0 };

/**
 * Whether the sheets at `index` and after it face each other in the bound
 * book: the first page stands alone, then the second faces the third, the
 * fourth the fifth. Only pages standing high are counted: one lying wide is
 * an opening of its own.
 */
export const facesNext = (standing: readonly Orientation[], index: number): boolean =>
    standing[index] === 'portrait' && standing[index + 1] === 'portrait' &&
    standing.slice(0, index).filter((each) => each === 'portrait').length % 2 === 1;

interface Size {
    readonly width: number;
    readonly height: number;
}

/** Where the sheets round the one worked on lie, in its own pixels from its top-left. */
export interface SheetSpread {
    /** The box of what is whole in sight: the sheet worked on, and the one beside it. */
    readonly sight: { readonly x: number; readonly y: number } & Size;
    /** Every other sheet to draw: those in sight, and one past them at either side. */
    readonly others: readonly ({ readonly index: number; readonly x: number; readonly y: number; readonly whole: boolean } & Size)[];
}

/** Lays the sheets round `view`, each of its own size and standing, in the middle of the height of the one worked on. */
export const layOut = (view: SheetView, sizes: readonly Size[], standing: readonly Orientation[], rightBound: boolean): SheetSpread => {
    const { active, beside } = heldView(view, sizes.length);
    const own = sizes[active]!;
    const others: { index: number; x: number; y: number; width: number; height: number; whole: boolean }[] = [];
    for (const way of [-1, 1] as const) {
        // After the sheet is to its right, or, bound on the right, to its left.
        const toRight = (way === 1) !== rightBound;
        let edge = toRight ? own.width : 0;
        for (let index = active + way, steps = beside === way ? 2 : 1; steps > 0 && sizes[index]; index += way, steps -= 1) {
            const { width, height } = sizes[index]!;
            const gap = facesNext(standing, way === 1 ? index - 1 : index) ? 0 : SHEET_GAP;
            const x = toRight ? edge + gap : edge - gap - width;
            others.push({ index, x, y: (own.height - height) / 2, width, height, whole: index === active + beside });
            edge = toRight ? x + width : x;
        }
    }
    const other = others.find((each) => each.whole);
    if (!other) return { sight: { x: 0, y: 0, ...own }, others };
    const x = Math.min(0, other.x);
    const y = Math.min(0, other.y);
    return {
        sight: { x, y, width: Math.max(own.width, other.x + other.width) - x, height: Math.max(own.height, other.y + other.height) - y },
        others
    };
};
