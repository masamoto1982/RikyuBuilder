// Presenting the workbook (SPECIFICATION.md, The app): the sheets alone on the
// screen, the whole of it where the browser allows. This holds the screen and
// the keys; what is shown is the workspace's (page-turning.ts).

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
