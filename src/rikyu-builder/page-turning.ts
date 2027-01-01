// Turning the sheets (SPECIFICATION.md, The app). What is in sight together
// is an opening: two sheets standing high that face each other, side by side
// as an open book's pages are, or any other sheet alone. The openings lie one
// under another, the next always below, so turning is always up or down;
// which side a book is bound on only says which of two facing sheets is at
// the right.
//
// No DOM here: every rule is tested on its own.

import { SQUARE, type Orientation } from './card-model';

/** What is in sight: the sheet worked on, and which sheet beside it is in sight with it: the one before (-1), the one after (1) or none (0). */
export interface SheetView {
    readonly active: number;
    readonly beside: -1 | 0 | 1;
}

/** How the sheets are gone through. */
export interface Reading {
    /** The places of the sheets turned through, in order. */
    readonly order: readonly number[];
    /** The places of the sheets bound as a book, in order: those a screen lying wide is presented. */
    readonly book: readonly number[];
    /** How each sheet of the workbook stands. */
    readonly standing: readonly Orientation[];
    /** Whether two sheets are never in sight together, for want of room. */
    readonly alone: boolean;
}

/** The room between an opening and the one under it, in the page's own pixels. */
export const SHEET_GAP = 4 * SQUARE;

/**
 * Whether the sheets at `index` and after it face each other in the bound
 * book: the first page stands alone, then the second faces the third, the
 * fourth the fifth. Only pages standing high are counted: one lying wide is
 * an opening of its own.
 */
export const facesNext = (standing: readonly Orientation[], index: number): boolean =>
    standing[index] === 'portrait' && standing[index + 1] === 'portrait' &&
    standing.slice(0, index).filter((each) => each === 'portrait').length % 2 === 1;

/** The opening the sheet at `index` is in: with the one that faces it, where they are next to each other in the workbook too. */
export const openingOn = (index: number, { book, standing, alone }: Omit<Reading, 'order'>): SheetView => {
    const place = book.indexOf(index);
    const bound = book.map((each) => standing[each]!);
    const faces = (way: -1 | 1): boolean => place >= 0 && book[place + way] === index + way && facesNext(bound, way === 1 ? place : place - 1);
    return { active: index, beside: alone ? 0 : faces(1) ? 1 : faces(-1) ? -1 : 0 };
};

/** Whether any two sheets face each other, so that which side the book is bound on is seen. */
export const anyFacing = (book: readonly number[], standing: readonly Orientation[]): boolean =>
    book.some((index) => openingOn(index, { book, standing, alone: false }).beside !== 0);

/** The opening after (1) or before (-1) the one `view` shows, on the first of its sheets; null past either end. */
export const turnView = ({ active, beside }: SheetView, way: -1 | 1, reading: Reading): SheetView | null => {
    const next = way === 1
        ? reading.order.find((each) => each > Math.max(active, active + beside))
        : reading.order.filter((each) => each < Math.min(active, active + beside)).at(-1);
    if (next === undefined) return null;
    return openingOn(Math.min(next, next + openingOn(next, reading).beside), reading);
};

interface Size { readonly width: number; readonly height: number }

/** Where the sheets round the one worked on lie, in its own pixels from its top left corner. */
export interface SheetSpread {
    /** The stretch across of what is whole in sight: the sheet worked on, and the one beside it. */
    readonly sight: { readonly x: number; readonly width: number };
    /** Every other sheet to draw: the one beside, whole in sight, and those of the openings above and below. */
    readonly others: readonly (Size & { readonly index: number; readonly x: number; readonly y: number; readonly whole: boolean })[];
}

/**
 * Lays the sheets round `view`, each as large as `sizeOf` says: the one that
 * faces it touching it, and, where `round`, the opening before above and the
 * one after below, each in the middle across of what is in sight.
 */
export const layOut = (view: SheetView, reading: Reading, sizeOf: (index: number) => Size, rightBound: boolean, round: boolean): SheetSpread => {
    /** The sheets of an opening from its left to its right. */
    const across = ({ active, beside }: SheetView): number[] =>
        (beside === 0 ? [active] : [Math.min(active, active + beside), Math.max(active, active + beside)]).sort((a, b) => (rightBound ? b - a : a - b));
    const widthOf = (indexes: readonly number[]): number => indexes.reduce((sum, each) => sum + sizeOf(each).width, 0);
    const shown = across(view);
    const sight = { x: 0 - widthOf(shown.slice(0, shown.indexOf(view.active))), width: widthOf(shown) };
    const row = (indexes: readonly number[], y: (height: number) => number, whole: boolean): SheetSpread['others'][number][] => {
        let x = sight.x + (sight.width - widthOf(indexes)) / 2;
        return indexes.map((index) => {
            const { width, height } = sizeOf(index);
            const laid = { index, x, y: y(height), width, height, whole };
            x += width;
            return laid;
        });
    };
    const before = round ? turnView(view, -1, reading) : null;
    const after = round ? turnView(view, 1, reading) : null;
    return {
        sight,
        others: [
            ...(before ? row(across(before), (height) => -SHEET_GAP - height, false) : []),
            ...row(shown, () => 0, true).filter(({ index }) => index !== view.active),
            ...(after ? row(across(after), () => sizeOf(view.active).height + SHEET_GAP, false) : [])
        ]
    };
};
