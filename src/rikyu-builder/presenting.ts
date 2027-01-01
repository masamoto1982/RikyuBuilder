// Presenting the workbook (SPECIFICATION.md, The app): the sheets alone on the
// screen, the whole of it where the browser allows. This holds which sheets
// are shown and how they are turned, the screen and the keys; the workspace
// draws them.

import type { Orientation, PresentOn } from './card-model';
import { facesNext, type SheetView } from './page-turning';

/** The places of the sheets presented on a screen standing `high` or lying wide, from what each is presented on (any screen where undefined); every sheet, where that leaves none. */
export const presentedSheets = (on: readonly (PresentOn | undefined)[], high: boolean): number[] => {
    const shown = on.flatMap((each, index) => (each === undefined || each === (high ? 'high' : 'wide') ? [index] : []));
    return shown.length > 0 ? shown : on.map((_, index) => index);
};

/**
 * The sheet of `now` to show in place of the one at `index`: itself where it
 * is there; where it was among `was`, as the screen is turned, the one as far
 * through; else the next after it, or the last.
 */
export const standInFor = (index: number, was: readonly number[], now: readonly number[]): number => {
    if (now.includes(index)) return index;
    const place = was.indexOf(index);
    if (place < 0) return now.find((each) => each > index) ?? now.at(-1) ?? index;
    return now[Math.round((place / Math.max(1, was.length - 1)) * (now.length - 1))] ?? index;
};

/**
 * What is shown with the sheet at `index`: the one that faces it, or, `alone`,
 * none. Sheets face each other as a book of the presented ones, `order`, is
 * bound, where they are next to each other in the workbook too.
 */
export const openingOn = (index: number, order: readonly number[], standing: readonly Orientation[], alone: boolean): SheetView => {
    const place = order.indexOf(index);
    const bound = order.map((each) => standing[each]!);
    const faces = (way: -1 | 1): boolean => place >= 0 && order[place + way] === index + way && facesNext(bound, way === 1 ? place : place - 1);
    return { active: index, beside: alone ? 0 : faces(1) ? 1 : faces(-1) ? -1 : 0 };
};

/** The opening `way` from the one `view` shows, on the first of its sheets; null past either end. */
export const turnOpening = ({ active, beside }: SheetView, way: -1 | 1, order: readonly number[], standing: readonly Orientation[], alone: boolean): SheetView | null => {
    const next = way === 1
        ? order.find((each) => each > Math.max(active, active + beside))
        : order.filter((each) => each < Math.min(active, active + beside)).at(-1);
    if (next === undefined) return null;
    return openingOn(Math.min(next, next + openingOn(next, order, standing, alone).beside), order, standing, alone);
};

/** What a key does while presenting, or null for one that does nothing of it. */
export type PresentKey = 'end' | 'first' | 'last' | 'left' | 'right' | 'forward' | 'back';

const KEYS: Readonly<Record<string, PresentKey>> = {
    Escape: 'end', Home: 'first', End: 'last', ArrowLeft: 'left', ArrowRight: 'right', PageDown: 'forward', PageUp: 'back'
};

/** What `key` does, pressed alone. */
export const presentKey = (key: string): PresentKey | null => (Object.hasOwn(KEYS, key) ? KEYS[key]! : null);

/** Which way a turn towards one side goes, the sheets running to the left where `rightBound`. */
export const wayToward = (side: 'left' | 'right', rightBound: boolean): -1 | 1 => ((side === 'right') !== rightBound ? 1 : -1);

/** Takes the whole screen and gives it back; `onLeft` when the reader leaves it by the browser's own way, such as Escape. */
export const wholeScreen = (onLeft: () => void): { readonly take: () => void; readonly give: () => void } => {
    document.addEventListener('fullscreenchange', () => {
        if (!document.fullscreenElement) onLeft();
    });
    return {
        // Refused, or unknown to the browser (an iPhone's), the sheets fill the window instead.
        take: () => { void document.documentElement.requestFullscreen?.().catch(() => undefined); },
        give: () => { if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined); }
    };
};
