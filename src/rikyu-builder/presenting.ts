// Presenting the workbook (SPECIFICATION.md, The app): the sheets alone on the
// screen, the whole of it where the browser allows. This holds which sheets
// are shown, the screen and the keys; they are turned as page-turning.ts says,
// and the workspace draws them.

import type { PresentOn } from './card-model';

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

/** What a key does while presenting, or null for one that does nothing of it. */
export type PresentKey = 'end' | 'first' | 'last' | 'left' | 'right' | 'up' | 'down' | 'forward' | 'back';

const KEYS: Readonly<Record<string, PresentKey>> = {
    Escape: 'end', Home: 'first', End: 'last', ArrowLeft: 'left', ArrowRight: 'right',
    ArrowUp: 'up', ArrowDown: 'down', ' ': 'down', PageDown: 'forward', PageUp: 'back'
};

/** What `key` does, pressed alone or with Shift, which only turns Space back. */
export const presentKey = (key: string, shift = false): PresentKey | null =>
    shift ? (key === ' ' ? 'up' : null) : Object.hasOwn(KEYS, key) ? KEYS[key]! : null;

/** Which way a turn toward one side goes: to the right is on, or, `rightBound`, back. */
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
