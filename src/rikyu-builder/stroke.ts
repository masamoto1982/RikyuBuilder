// A line drawn by hand (SPECIFICATION.md, Sheet): the points laid while it
// is drawn, by a drag or click by click, whether it has come back round to
// its start or crossed itself, and the shape or the free line it becomes.
//
// No DOM here: stroke-tool.ts takes the presses and shows the stroke.

import { snapToGrid, SQUARE, type Rect } from './card-model';
import { boxRings, ringArea, type Point } from './drawing';
import { simplifyRun } from './smoothing';

/** How near its start, in pixels of the screen, a stroke's end closes it into a shape. */
export const CLOSE_REACH = 10;
/** The same for a finger, which hides what it points at and ends less surely. */
export const FINGER_REACH = 20;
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

/** Where the runs `a`–`b` and `c`–`d` cross, or null: runs that only lie along each other do not. */
const crossingOf = (a: Point, b: Point, c: Point, d: Point): Point | null => {
    const [rx, ry, sx, sy] = [b[0] - a[0], b[1] - a[1], d[0] - c[0], d[1] - c[1]];
    const across = rx * sy - ry * sx;
    if (Math.abs(across) < 1e-9) return null;
    const [ox, oy] = [c[0] - a[0], c[1] - a[1]];
    const first = (ox * sy - oy * sx) / across;
    const second = (ox * ry - oy * rx) / across;
    return first >= 0 && first <= 1 && second >= 0 && second <= 1 ? [a[0] + rx * first, a[1] + ry * first] : null;
};

/**
 * The ring left of a stroke whose ends cross, begun where they do, once what
 * runs past the crossing at either end is cut off; null where it does not
 * cross itself, or what goes round is shorter than what would be cut, as in
 * a line with a curl in it. Of several crossings, the one that cuts least.
 * A stroke that ends within `reach` of its start anyway is cut only where
 * no more than an overshoot goes, so that an 8 keeps both its rounds.
 */
export const crossedRing = (points: readonly Point[], reach = CLOSE_REACH): readonly Point[] | null => {
    const gone = [0];
    for (let i = 1; i < points.length; i += 1) gone.push(gone[i - 1]! + apart(points[i - 1]!, points[i]!));
    const whole = gone[gone.length - 1]!;
    const mostCut = closesRound(points, reach) ? Math.min(4 * reach, whole / 2) : whole / 2;
    let ring: readonly Point[] | null = null;
    let least = mostCut;
    for (let i = 0; i + 3 < points.length; i += 1) {
        for (let j = points.length - 2; j >= i + 2; j -= 1) {
            const at = crossingOf(points[i]!, points[i + 1]!, points[j]!, points[j + 1]!);
            if (!at) continue;
            const cut = gone[i]! + apart(points[i]!, at) + apart(at, points[j + 1]!) + whole - gone[j + 1]!;
            if (cut >= least) continue;
            const round = [at, ...points.slice(i + 1, j + 1)].filter((point, k, all) => k === 0 || apart(point, all[k - 1]!) > 0);
            if (apart(round[round.length - 1]!, at) === 0) round.pop();
            if (round.length < 3 || Math.abs(ringArea(round)) < (SQUARE * SQUARE) / 2) continue;
            [ring, least] = [round, cut];
        }
    }
    return ring;
};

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
 * ends within `reach` of its start or its ends cross, what runs past the
 * crossing cut off, else left open as a line. Its box lies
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
    const crossed = crossedRing(kept, reach);
    const round = crossed ?? kept.slice(0, -1);
    const closed = crossed !== null || (closesRound(points, reach) && Math.abs(ringArea(round)) > 1);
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
