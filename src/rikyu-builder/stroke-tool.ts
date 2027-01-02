// Drawing by hand (SPECIFICATION.md, Sheet): takes the presses that draw a line
// by hand, a drag in one stroke or a click for each point, and shows it as
// it is drawn, marked where ending it would close it into a shape,
// and its ends where a shape would hold them.
// What a stroke becomes is stroke.ts's to say; what is made of it, the
// workspace's.

import { snapToGrid, type Rect } from './card-model';
import type { Point } from './drawing';
import { straightClick, straightStroke, type StraightOptions, type StraightStroke } from './straight-stroke';
import { CLOSE_REACH, clickStroke, closesRound, crossedRing, FINGER_REACH, simplifyStroke, strokeFigure, TREMOR, withinRoom, type StrokeFigure } from './stroke';

const SVG_NS = 'http://www.w3.org/2000/svg';
/** How far, in pixels of the screen, a press goes before it is a drag. */
const DRAG_AFTER = 4;
/** The longest a double-click takes, in milliseconds. */
const DOUBLE_CLICK = 500;

export interface StrokeHost {
    /** The page drawn on, which shows the stroke. */
    readonly surface: HTMLElement;
    /** Where a pointer is on the page. */
    readonly pointOf: (event: PointerEvent) => { readonly x: number; readonly y: number };
    /** Where a stroke may run. */
    readonly room: () => Rect;
    readonly grid: () => { readonly x: number; readonly y: number };
    /** How large the page is drawn: the reach of a close is the screen's, not the page's. */
    readonly zoom: () => number;
    /** Where the ends of a line through `points` would be taken onto shapes. */
    readonly joins: (points: readonly Point[]) => readonly Point[];
    /** The stroke ended, at `at` in the events' time: what it makes, or null for one too short to see. */
    readonly ended: (figure: StrokeFigure | null, at: number) => void;
}

export interface StrokeTool {
    /** A press lays a point or begins a stroke; `tapped`, where given, is told of one that did not move, which then lays nothing. */
    readonly press: (event: PointerEvent, tapped?: (last: PointerEvent) => void) => void;
    /** Whether a line is under way. */
    readonly active: () => boolean;
    /** Whether a stylus or a mouse is drawing now: a hand resting on the screen meanwhile does nothing. */
    readonly steady: () => boolean;
    /** The pointer moved with nothing pressed: shows the run still to be laid. */
    readonly hover: (event: PointerEvent) => void;
    /** Ends the stroke where it is. */
    readonly finish: (at: number) => void;
    /** Takes back the point laid last. */
    readonly back: () => void;
    /** Lets go of the stroke, leaving nothing. */
    readonly clear: () => void;
}

export const strokeTool = (host: StrokeHost): StrokeTool => {
    let points: readonly Point[] = [];
    let preview: SVGSVGElement | null = null;
    let letGo: (() => void) | null = null;
    let clicked: { readonly x: number; readonly y: number; readonly at: number } | null = null;
    const options = (): StraightOptions => ({ grid: host.grid(), room: host.room(), scale: 1 / host.zoom() });
    /** Whether the line is drawn with a finger. */
    let finger = false;
    const reach = (): number => (finger ? FINGER_REACH : CLOSE_REACH) / host.zoom();
    const tremor = (): number => TREMOR * Math.min(1, 1 / host.zoom());
    /** Where a click at `at` lays a point: on the grid. */
    const laid = ([x, y]: Point): Point => [snapToGrid(x, host.grid().x), snapToGrid(y, host.grid().y)];
    const pointAt = (event: PointerEvent): Point => withinRoom(host.pointOf(event), host.room());

    const paint = (pointer?: Point): void => {
        const start = points[0];
        if (!start) {
            preview?.remove();
            return;
        }
        if (!preview) {
            preview = document.createElementNS(SVG_NS, 'svg');
            preview.setAttribute('class', 'canvas-stroke');
            preview.setAttribute('aria-hidden', 'true');
            preview.append(document.createElementNS(SVG_NS, 'polyline'), document.createElementNS(SVG_NS, 'circle'), document.createElementNS(SVG_NS, 'g'));
        }
        const shown = pointer ? [...points, pointer] : points;
        const [line, mark] = [preview.children[0]!, preview.children[1]!];
        line.setAttribute('points', shown.map(([x, y]) => `${x},${y}`).join(' '));
        const kept = simplifyStroke(pointer && !letGo ? [...points, laid(pointer)] : shown, tremor());
        // Where it would close: its start, or where its ends cross.
        const crossed = crossedRing(kept, reach());
        const [cx, cy] = crossed?.[0] ?? start;
        for (const [name, at] of [['cx', cx], ['cy', cy], ['r', CLOSE_REACH / host.zoom() / 2]] as const) mark.setAttribute(name, String(at));
        const closing = crossed !== null || closesRound(shown, reach());
        preview.classList.toggle('is-closing', closing);
        preview.children[2]!.replaceChildren(...(closing ? [] : host.joins(kept)).map(([x, y]) => {
            const join = document.createElementNS(SVG_NS, 'circle');
            for (const [name, at] of [['cx', x], ['cy', y], ['r', CLOSE_REACH / host.zoom() / 2]] as const) join.setAttribute(name, String(at));
            return join;
        }));
        if (!preview.isConnected) host.surface.append(preview);
    };
    const clear = (): void => {
        letGo?.();
        points = [];
        clicked = null;
        preview?.remove();
    };
    const finish = (at: number): void => {
        const figure = strokeFigure(points, { grid: host.grid(), room: host.room(), reach: reach(), tolerance: tremor() });
        clear();
        host.ended(figure, at);
    };
    const click = (event: PointerEvent, at: Point): void => {
        const twice = clicked !== null && event.timeStamp - clicked.at < DOUBLE_CLICK && Math.hypot(event.clientX - clicked.x, event.clientY - clicked.y) <= CLOSE_REACH;
        clicked = { x: event.clientX, y: event.clientY, at: event.timeStamp };
        // The second click of a double-click lays no point of its own: it ends the line at the first's.
        const next = twice && !(points.length >= 3 && Math.hypot(at[0] - points[0]![0], at[1] - points[0]![1]) <= reach())
            ? { points, done: points.length >= 2 }
            : clickStroke(points, points.length > 0 && event.shiftKey ? straightClick(points, at, options()) : at, host.grid(), reach());
        points = next.points;
        if (next.done) finish(event.timeStamp);
        else paint();
    };
    const press = (event: PointerEvent, tapped?: (last: PointerEvent) => void): void => {
        // A second finger, or button, while one is drawing draws nothing.
        if (letGo) return;
        finger = event.pointerType === 'touch';
        const before = points;
        const from = pointAt(event);
        const ends = event.button === 2;
        let dragged = false;
        /** What was drawn freely, and the run held straight from its end, if one is. */
        let free: readonly Point[] = [];
        let straight: StraightStroke | null = null;
        const draw = (at: Point, hold: boolean): void => {
            if (hold) {
                if (!straight) {
                    straight = straightStroke(free[free.length - 1]!, options());
                    free = free.slice(0, -1);
                }
                straight.move(at);
            } else if (straight) {
                free = [...free, ...straight.points(), at];
                straight = null;
            } else free = [...free, at];
        };
        const move = (moved: PointerEvent): void => {
            if (moved.pointerId !== event.pointerId || ends) return;
            if (!dragged && Math.hypot(moved.clientX - event.clientX, moved.clientY - event.clientY) < DRAG_AFTER) return;
            const passed = typeof moved.getCoalescedEvents === 'function' ? moved.getCoalescedEvents() : [];
            if (!dragged) free = [...points, from];
            dragged = true;
            for (const each of passed.length > 0 ? passed : [moved]) draw(pointAt(each), moved.shiftKey);
            points = straight ? [...free, ...(straight as StraightStroke).points()] : free;
            paint();
        };
        const up = (last: PointerEvent): void => {
            if (last.pointerId !== event.pointerId) return;
            letGo?.();
            if (last.type === 'pointercancel') {
                points = before;
                paint();
                if (tapped) finish(last.timeStamp);
            } else if (ends || dragged) finish(last.timeStamp);
            else if (tapped) tapped(last);
            else click(last, from);
        };
        letGo = () => {
            window.removeEventListener('pointermove', move);
            window.removeEventListener('pointerup', up);
            window.removeEventListener('pointercancel', up);
            letGo = null;
        };
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', up);
        window.addEventListener('pointercancel', up);
    };
    return {
        press,
        active: () => points.length > 0 || letGo !== null,
        steady: () => letGo !== null && !finger,
        hover: (event) => {
            if (letGo || event.buttons !== 0 || points.length === 0) return;
            const at = pointAt(event);
            paint(event.shiftKey ? straightClick(points, at, options()) : at);
        },
        finish,
        back: () => {
            if (letGo) return;
            points = points.slice(0, -1);
            clicked = null;
            paint();
        },
        clear
    };
};
