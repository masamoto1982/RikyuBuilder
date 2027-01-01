// A line drawn by hand (SPECIFICATION.md, Sheet): the points laid while it
// is drawn, by a drag or click by click, whether it has come back round to
// its start, and the shape or the free line it becomes.
//
// No DOM here: stroke-tool.ts takes the presses and shows the stroke.

import { snapToGrid, SQUARE, type Rect } from './card-model';
import { boxRings, ringArea, type Point } from './drawing';
import { simplifyRun } from './smoothing';

/** How near its start, in pixels of the screen, a stroke's end closes it into a shape. */
export const CLOSE_REACH = 10;
/** How far, in pixels, a point of a stroke may lie off the run between its neighbours and be a hand's tremor. */
export const TREMOR = 1.5;
/** The least a stroke spans, in pixels: less is a press, not a line. */
const LEAST_SPAN = 2;

const apart = (a: Point, b: Point): number => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** `points` without the ones that hardly bend it, as a hand-drawn stroke is kept: its form, not every tremor. */
export const simplifyStroke = (points: readonly Point[], tolerance = TREMOR): Point[] => simplifyRun(points, tolerance);

/** Whether a stroke through `points` ends within `reach` of its start, having gone round an area. */
export const closesRound = (points: readonly Point[], reach = CLOSE_REACH): boolean =>
    points.length >= 3 && apart(points[0]!, points[points.length - 1]!) <= reach && Math.abs(ringArea(points)) >= (SQUARE * SQUARE) / 2;

/** `at` taken into `room`, where the stroke may run. */
export const withinRoom = (at: { readonly x: number; readonly y: number }, room: Rect): Point =>
    [Math.min(Math.max(room.x, at.x), room.x + room.width), Math.min(Math.max(room.y, at.y), room.y + room.height)];

/**
 * The stroke after a click at `at`: a point more, on the grid; or ended
 * (`done`), by a click within `reach` of its start, which closes it, or one
 * on the point laid last.
 */
export const clickStroke = (
    points: readonly Point[], at: Point, grid: { readonly x: number; readonly y: number }, reach = CLOSE_REACH
): { readonly points: readonly Point[]; readonly done: boolean } => {
    const start = points[0];
    const last = points[points.length - 1];
    if (start && points.length >= 3 && apart(at, start) <= reach) return { points: [...points, start], done: true };
    const point: Point = [snapToGrid(at[0], grid.x), snapToGrid(at[1], grid.y)];
    if (last && apart(last, point) === 0) return { points, done: points.length >= 2 };
    return { points: [...points, point], done: false };
};

/** What a stroke becomes: its box on the grid, and its points as fractions of it, round a shape (`closed`) or along a free line. */
export interface StrokeFigure {
    readonly closed: boolean;
    readonly x: number;
    readonly y: number;
    readonly rows: number;
    readonly columns: number;
    readonly points: readonly Point[];
}

/**
 * The figure a stroke through `points` makes: closed into a shape where it
 * ends within `reach` of its start, else left open as a line. Its box lies
 * on the grid and within `room`, whose edges are on the grid. Null for a
 * stroke too short to see.
 */
export const strokeFigure = (
    points: readonly Point[],
    { grid, room, reach = CLOSE_REACH, tolerance = TREMOR }: { readonly grid: { readonly x: number; readonly y: number }; readonly room: Rect; readonly reach?: number; readonly tolerance?: number }
): StrokeFigure | null => {
    const start = points[0];
    if (!start || !points.some((point) => apart(point, start) >= LEAST_SPAN)) return null;
    const kept = simplifyStroke(points, tolerance);
    // The end that came back to the start gives way to it; a sliver, which that would leave no area, stays a line.
    const round = kept.slice(0, -1);
    const closed = closesRound(points, reach) && Math.abs(ringArea(round)) > 1;
    // Begun along a side, it has no corner at its start.
    const ring = !closed ? kept : round.length > 3 && simplifyRun([round[round.length - 1]!, round[0]!, round[1]!], tolerance).length === 2 ? round.slice(1) : round;
    const placed = boxRings([ring.map(([x, y]) => [x - grid.x, y - grid.y] as const)]);
    // A level or upright line along the room's far edge is given the square inside it.
    const inward = (at: number, squares: number, from: number, length: number): number => Math.min(0, from + length - (at + squares * SQUARE));
    const dx = inward(placed.x + grid.x, placed.columns, room.x, room.width);
    const dy = inward(placed.y + grid.y, placed.rows, room.y, room.height);
    return {
        closed,
        x: placed.x + grid.x + dx,
        y: placed.y + grid.y + dy,
        rows: placed.rows,
        columns: placed.columns,
        points: placed.rings[0]!.map(([x, y]) => [x - dx / (placed.columns * SQUARE), y - dy / (placed.rows * SQUARE)] as const)
    };
};
