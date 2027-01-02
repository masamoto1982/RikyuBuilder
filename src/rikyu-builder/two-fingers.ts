// Two fingers on the canvas (SPECIFICATION.md, The app), which never draw nor
// move a shape, whatever one finger does there. Dragged together they move
// the paper. Pinched, they make the chosen shapes larger or smaller, or,
// with none chosen, the paper about the point between them. Which of the two
// it is is settled by what they do first, and holds until one is lifted.
// What the first finger had begun is called off. A tap of two undoes, and of
// three redoes. All but the pinch of a chosen shape is as in the drawing apps
// in wide use (Procreate, CLIP STUDIO PAINT, ibisPaint).

import { SQUARE, rectHolds, type Rect } from './card-model';

interface At { readonly x: number; readonly y: number }

/** How far, in pixels, a finger has drawn before a second one no longer calls its line off: a hand come to rest on the screen undoes no drawing. */
export const DRAWN_ON = 24;

/** Whether a second finger takes the paper: not from a line already well under way. */
export const takesPaper = (drawing: boolean, gone: number): boolean => !drawing || gone < DRAWN_ON;

/** How far, in pixels, two fingers go before it is told whether they drag or pinch. */
export const TOLD_AFTER = 10;

/** The longest a tap of two or three fingers takes, in milliseconds, from the first down to the last up. */
export const TAP_MOST = 350;

/** What a tap of `count` fingers asks for, where none of them went further than a tap does. */
export const tapOf = (count: number, took: number, gone: number): 'undo' | 'redo' | null =>
    took > TAP_MOST || gone >= TOLD_AFTER ? null : count === 2 ? 'undo' : count === 3 ? 'redo' : null;

/** Whether two fingers that came `closer` or further apart, and whose middle went `along`, pinch or drag; null while too little is seen. */
export const twoFingerWork = (closer: number, along: number): 'pinch' | 'drag' | null =>
    Math.max(Math.abs(closer), along) < TOLD_AFTER ? null : Math.abs(closer) >= along ? 'pinch' : 'drag';

/**
 * The boxes `before` made `scale` times as large, in proportion and on the
 * grid, about the middle of them all; as near to that as leaves each within
 * its bound. One alone moves in from an edge it reaches, to grow on.
 */
export const pinchedBoxes = (before: readonly Rect[], scale: number, bounds: readonly Rect[]): readonly Rect[] => {
    const left = Math.min(...before.map((box) => box.x));
    const top = Math.min(...before.map((box) => box.y));
    const about = {
        x: (left + Math.max(...before.map((box) => box.x + box.width))) / 2,
        y: (top + Math.max(...before.map((box) => box.y + box.height))) / 2
    };
    const sized = (length: number, by: number): number => Math.max(SQUARE, Math.round((length * by) / SQUARE) * SQUARE);
    const onGrid = (to: number, offset: number): number => offset + Math.round((to - offset) / SQUARE) * SQUARE;
    const at = (by: number): Rect[] => before.map((box, i) => {
        const [width, height] = [sized(box.width, by), sized(box.height, by)];
        const x = onGrid(about.x + (box.x + box.width / 2 - about.x) * by - width / 2, box.x);
        const y = onGrid(about.y + (box.y + box.height / 2 - about.y) * by - height / 2, box.y);
        const bound = bounds[i]!;
        return before.length > 1 ? { x, y, width, height } : {
            x: Math.max(bound.x, Math.min(x, bound.x + bound.width - width)), y: Math.max(bound.y, Math.min(y, bound.y + bound.height - height)), width, height
        };
    });
    // Too large, it gives way a hundredth at a time, back to as it was.
    for (let by = Math.min(scale, 100); Math.abs(by - 1) > 0.01; by += by > 1 ? -Math.max(0.01, (by - 1) / 50) : 0.01) {
        const boxes = at(by);
        if (boxes.every((box, i) => rectHolds(bounds[i]!, box))) return boxes;
    }
    return before;
};

const apart = (a: At, b: At): number => Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
const between = (a: At, b: At): At => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

export interface PaperHost {
    /** The canvas the fingers come down on. */
    readonly canvas: HTMLElement;
    /** Whether the paper stays where it is: a back is shown, or a stylus draws on it. */
    readonly still: () => boolean;
    /** Whether one finger draws. */
    readonly drawing: () => boolean;
    /** The first finger's work is called off. */
    readonly calledOff: () => void;
    /** How much larger the page is drawn than it was fitted. */
    readonly scale: () => number;
    /** Takes hold of the chosen shapes to be pinched: how to make them `scale` times as large, and how to let go; null with none chosen. */
    readonly grip: (event: PointerEvent) => { readonly stretch: (scale: number) => void; readonly letGo: () => void } | null;
    /** Two fingers tapped, or three. */
    readonly tapped: (asks: 'undo' | 'redo') => void;
    /** Draws the page at `scale`, what was at `from` of the screen now at `to`. */
    readonly move: (scale: number, from: At, to: At) => void;
}

export const twoFingers = ({ canvas, still, drawing, calledOff, scale, grip, tapped, move }: PaperHost): void => {
    const fingers = new Map<number, At & { readonly from: At; readonly gone: number }>();
    let held: { readonly first: number; readonly second: number; readonly apart: number; readonly scale: number; readonly from: At; at: At; work: 'pinch' | 'drag' | null; shapes: ReturnType<PaperHost['grip']> } | null = null;
    /** The fingers that came down together: how many, when, and how far the furthest went. */
    let tap = { count: 0, at: 0, gone: 0 };
    const end = (): void => {
        held?.shapes?.letGo();
        held = null;
    };
    canvas.addEventListener('pointerdown', (event) => {
        if (event.pointerType !== 'touch') return;
        const at = { x: event.clientX, y: event.clientY };
        fingers.set(event.pointerId, { ...at, from: at, gone: 0 });
        if (fingers.size === 1) tap = { count: 1, at: event.timeStamp, gone: 0 };
        if (held) {
            tap.count += 1;
            // A third finger does nothing of its own.
            event.stopImmediatePropagation();
            return;
        }
        if (fingers.size !== 2 || still()) return;
        const [first, second] = [...fingers.keys()] as [number, number];
        const a = fingers.get(first)!;
        if (!takesPaper(drawing(), a.gone)) return;
        event.stopImmediatePropagation();
        event.preventDefault();
        window.dispatchEvent(new PointerEvent('pointercancel', { pointerId: first, pointerType: 'touch', clientX: a.x, clientY: a.y }));
        calledOff();
        tap.count = 2;
        held = { first, second, apart: apart(a, at), scale: scale(), from: between(a, at), at: between(a, at), work: null, shapes: null };
    }, { capture: true });
    window.addEventListener('pointermove', (event) => {
        const finger = fingers.get(event.pointerId);
        if (!finger) return;
        const to = { x: event.clientX, y: event.clientY };
        fingers.set(event.pointerId, { ...to, from: finger.from, gone: Math.max(finger.gone, Math.hypot(to.x - finger.from.x, to.y - finger.from.y)) });
        tap.gone = Math.max(tap.gone, fingers.get(event.pointerId)!.gone);
        if (!held || (event.pointerId !== held.first && event.pointerId !== held.second)) return;
        event.stopImmediatePropagation();
        const a = fingers.get(held.first);
        const b = fingers.get(held.second);
        if (!a || !b) return;
        const at = between(a, b);
        if (!held.work) {
            held.work = twoFingerWork(apart(a, b) - held.apart, Math.hypot(at.x - held.from.x, at.y - held.from.y));
            if (!held.work) return;
            if (held.work === 'pinch') held.shapes = grip(event);
        }
        const larger = apart(a, b) / held.apart;
        if (held.shapes) held.shapes.stretch(larger);
        else move(held.work === 'pinch' ? held.scale * larger : held.scale, held.at, at);
        held.at = at;
    }, { capture: true });
    // On a tablet the browser scrolls for one finger; two are all the canvas's own.
    canvas.addEventListener('touchmove', (event) => {
        if (held && event.cancelable) event.preventDefault();
    }, { passive: false });
    const lift = (event: PointerEvent): void => {
        // The cancel sent above to call off the first finger's work passes by.
        if (!event.isTrusted) return;
        if (!fingers.delete(event.pointerId)) return;
        if (held && (event.pointerId === held.first || event.pointerId === held.second)) {
            event.stopImmediatePropagation();
            end();
        }
        const asks = fingers.size > 0 || event.type !== 'pointerup' ? null : tapOf(tap.count, event.timeStamp - tap.at, tap.gone);
        if (asks) tapped(asks);
    };
    window.addEventListener('pointerup', lift, { capture: true });
    window.addEventListener('pointercancel', lift, { capture: true });
    // No finger left on the screen: none is counted, whatever was missed.
    const allLifted = (event: TouchEvent): void => {
        if (event.touches.length > 0) return;
        fingers.clear();
        end();
    };
    window.addEventListener('touchend', allLifted, { capture: true });
    window.addEventListener('touchcancel', allLifted, { capture: true });
};
