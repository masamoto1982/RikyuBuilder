// Turning the sheets by a finger or a wheel (SPECIFICATION.md, The app).
// Moving about a page comes before turning it: a movement turns only where
// the page was at its edge as the movement began, so one that brings it to
// the edge stops there, and the next one turns.
//
// No DOM here: every rule is tested on its own.

/** At which of its edges the page stands, so that it can go no further that way. */
export interface PageEdges {
    readonly left: boolean;
    readonly right: boolean;
    readonly top: boolean;
    readonly bottom: boolean;
}

/** Where a box scrolled by `from` with `size` of its `whole` in sight stands: at its start, at its end. A pixel is let pass, as a page drawn larger is measured in parts of one. */
export const edgesOf = (from: number, size: number, whole: number): readonly [start: boolean, end: boolean] => [from <= 1, from >= whole - size - 1];

/** How far a finger goes, in pixels, before it turns a sheet. */
export const SWIPE_LEAST = 80;

/** Which way a finger that went `dx` across and `dy` down swiped, or null: too short, too slanting, or begun where the page could still move that way. */
export const swiped = (dx: number, dy: number, at: PageEdges): 'left' | 'right' | 'up' | 'down' | null => {
    if (Math.abs(dx) >= SWIPE_LEAST && Math.abs(dy) <= Math.abs(dx) / 2) return dx > 0 ? (at.left ? 'right' : null) : at.right ? 'left' : null;
    if (Math.abs(dy) >= SWIPE_LEAST && Math.abs(dx) <= Math.abs(dy) / 2) return dy > 0 ? (at.top ? 'down' : null) : at.bottom ? 'up' : null;
    return null;
};

/** How long a wheel is still, in milliseconds, before what it does next is another movement: longer than the pauses of a trackpad gliding on. */
export const WHEEL_REST = 200;
/** How far a wheel goes, in pixels, before it turns a sheet: less than one notch of a mouse's. */
export const WHEEL_LEAST = 30;

export interface WheelStep {
    /** Across and down, in pixels. */
    readonly dx: number;
    readonly dy: number;
    /** When, in milliseconds. */
    readonly at: number;
}

/** What one step of the wheel does: turns on (1) or back (-1), or nothing (0); `taken` where the page is not to scroll by it. */
export interface WheelTurn {
    readonly way: -1 | 0 | 1;
    readonly taken: boolean;
}

/**
 * Reads a wheel's steps: each movement, however large and however long it
 * glides on, turns one sheet at most, and scrolls nothing once it has.
 */
export const wheelTurning = (): ((step: WheelStep, edges: () => PageEdges) => WheelTurn) => {
    let last = Number.NEGATIVE_INFINITY;
    let began: PageEdges | null = null;
    let gone = 0;
    let turned = false;
    return ({ dx, dy, at }, edges) => {
        if (!began || at - last > WHEEL_REST) {
            began = edges();
            gone = 0;
            turned = false;
        }
        last = at;
        if (turned) return { way: 0, taken: true };
        if (Math.abs(dx) >= Math.abs(dy)) return { way: 0, taken: false };
        gone += dy;
        if (Math.abs(gone) < WHEEL_LEAST || !(gone > 0 ? began.bottom : began.top)) return { way: 0, taken: false };
        turned = true;
        return { way: gone > 0 ? 1 : -1, taken: true };
    };
};
