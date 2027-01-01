// Turning the sheets as the pages of a book (SPECIFICATION.md, The app).
// Only sheets standing high lie side by side: between two of them a turn
// stops halfway, their joint in the middle with both whole in sight. A
// sheet lying wide, as a new one does, is shown alone and turned whole, so
// a workbook of such sheets knows nothing of pages. The sheets run to the
// right, or, bound on the right, to the left; two that face each other in
// the bound book touch, and any other two stand a little apart, where the
// reader turns the page.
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

/** Whether the sheets at `index` and after it lie side by side: both stand high. */
export const joinsNext = (standing: readonly Orientation[], index: number): boolean =>
    standing[index] === 'portrait' && standing[index + 1] === 'portrait';

/** Whether any two sheets lie side by side, so that which way they run is seen. */
export const anyJoined = (standing: readonly Orientation[]): boolean => standing.some((_, index) => joinsNext(standing, index));

const joins = (standing: readonly Orientation[], index: number, way: -1 | 1): boolean =>
    joinsNext(standing, way === 1 ? index : index - 1);

/** `view` as the sheets, standing as `standing` says, allow it: with none to lie beside on the side it names, the sheet worked on is in sight alone. */
export const heldView = ({ active, beside }: SheetView, standing: readonly Orientation[]): SheetView => ({
    active, beside: beside !== 0 && joins(standing, active, beside) ? beside : 0
});

/**
 * `view` turned one step forward (1) or back (-1): to the joint with the
 * next sheet where the two lie side by side, else to that sheet alone, as
 * always where two do not fit (`whole`). The sheet worked on stays so for as
 * long as it is in sight. Null before the first sheet, 'add' past the last.
 */
export const turnView = (view: SheetView, way: -1 | 1, standing: readonly Orientation[], whole = false): SheetView | 'add' | null => {
    const { active, beside } = heldView(view, standing);
    if (beside !== 0) return { active: beside === way ? active + way : active, beside: 0 };
    const next = active + way;
    if (next < 0) return null;
    if (next >= standing.length) return 'add';
    return !whole && joins(standing, active, way) ? { active, beside: way } : { active: next, beside: 0 };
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
    joinsNext(standing, index) &&
    standing.slice(0, index).filter((each) => each === 'portrait').length % 2 === 1;

/** What is shown of the sheet at `index` while the workbook is presented: it and the one that faces it, or, `alone`, it alone. */
export const openingOn = (index: number, standing: readonly Orientation[], alone: boolean): SheetView => ({
    active: index,
    beside: alone ? 0 : facesNext(standing, index) ? 1 : facesNext(standing, index - 1) ? -1 : 0
});

/** The opening `way` from the one `view` shows, on the first of its sheets; null past either end. */
export const turnOpening = ({ active, beside }: SheetView, way: -1 | 1, standing: readonly Orientation[], alone: boolean): SheetView | null => {
    const next = (way === 1 ? Math.max(active, active + beside) : Math.min(active, active + beside)) + way;
    if (next < 0 || next >= standing.length) return null;
    const opening = openingOn(next, standing, alone);
    return openingOn(Math.min(next, next + opening.beside), standing, alone);
};

/** Where the sheets round the one worked on lie, in its own pixels from its left edge. All are of its size. */
export interface SheetSpread {
    /** The stretch of what is whole in sight: the sheet worked on, and the one beside it. */
    readonly sight: { readonly x: number; readonly width: number };
    /** Every other sheet to draw: those in sight, and one past them at either side. */
    readonly others: readonly { readonly index: number; readonly x: number; readonly whole: boolean }[];
}

/** Lays the sheets that lie beside `view`, each `width` wide as the one worked on is. */
export const layOut = (view: SheetView, standing: readonly Orientation[], width: number, rightBound: boolean): SheetSpread => {
    const { active, beside } = heldView(view, standing);
    const others: { index: number; x: number; whole: boolean }[] = [];
    for (const way of [-1, 1] as const) {
        // After the sheet is to its right, or, bound on the right, to its left.
        const side = (way === 1) !== rightBound ? 1 : -1;
        let x = 0;
        for (let index = active, steps = beside === way ? 2 : 1; steps > 0 && joins(standing, index, way); steps -= 1) {
            x += side * (width + (facesNext(standing, way === 1 ? index : index - 1) ? 0 : SHEET_GAP));
            index += way;
            others.push({ index, x, whole: index === active + beside });
        }
    }
    const other = others.find((each) => each.whole)?.x ?? 0;
    return { sight: { x: Math.min(0, other), width: width + Math.abs(other) }, others };
};
