// A stroke held straight, with Shift (SPECIFICATION.md, Sheet): while it is
// drawn its runs lie level, upright or at 45 degrees only, each corner on the
// grid, and a stroke that comes back to its start meets it exactly.
//
// The ways a run may lie are candidates, of which the nearest to the pointer
// is taken: a guide of another kind is more candidates, not another stroke.

import { SQUARE, type Rect } from './card-model';
import type { Point } from './drawing';

const WAYS: readonly Point[] = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
/** How far, in pixels of the screen, the hand's own path bends off a straight one before it has turned. */
const TURNS = 16;
/** How near, in pixels of the screen, a run's end comes to where the start can be reached by one more, and stops there. */
const HOMING = 13;
/** How near, in pixels of the screen, a stroke ends to its start to be brought back to it. */
const HOME = 24;

export interface StraightOptions {
    readonly grid: { readonly x: number; readonly y: number };
    readonly room: Rect;
    /** How many of the page's pixels one of the screen's is. */
    readonly scale: number;
}

const dot = (a: Point, b: Point): number => a[0] * b[0] + a[1] * b[1];
const from = (a: Point, b: Point): Point => [b[0] - a[0], b[1] - a[1]];
const along = (a: Point, way: Point, steps: number): Point => [a[0] + way[0] * steps * SQUARE, a[1] + way[1] * steps * SQUARE];
const long = (way: Point): number => Math.hypot(way[0], way[1]);
const holds = (room: Rect, [x, y]: Point): boolean => x >= room.x && y >= room.y && x <= room.x + room.width && y <= room.y + room.height;

/** The way nearest the one from `a` to `b`. */
export const nearestWay = (a: Point, b: Point): Point => {
    const aim = from(a, b);
    return WAYS.reduce((best, way) => (dot(aim, way) / long(way) > dot(aim, best) / long(best) ? way : best));
};

/** How many squares along `way` from `a` lie nearest `b`, within `room`. */
const stepsTo = (a: Point, b: Point, way: Point, room: Rect): number => {
    let steps = Math.max(0, Math.round(dot(from(a, b), way) / dot(way, way) / SQUARE));
    while (steps > 0 && !holds(room, along(a, way, steps))) steps -= 1;
    return steps;
};

/** `steps`, or the steps near it from which one more run comes back to `start`. */
const homeward = (start: Point, a: Point, way: Point, steps: number, reach: number): number => {
    let best = steps;
    let nearest = reach;
    for (const back of WAYS) {
        const across = back[0] * way[1] - back[1] * way[0];
        if (across === 0) continue;
        const at = (back[0] * (start[1] - a[1]) - back[1] * (start[0] - a[0])) / across / SQUARE;
        const off = Math.abs(at - steps) * SQUARE * long(way);
        if (at > 0 && off < nearest && Number.isInteger(at)) {
            nearest = off;
            best = at;
        }
    }
    return best;
};

/** The point a click at `at` lays with Shift held, after `points`: along the way nearest it, on the grid. */
export const straightClick = (points: readonly Point[], at: Point, { room, scale }: StraightOptions): Point => {
    const last = points[points.length - 1]!;
    const way = nearestWay(last, at);
    const steps = stepsTo(last, at, way, room);
    return along(last, way, points.length > 1 ? homeward(points[0]!, last, way, steps, HOMING * scale) : steps);
};

/** How far `p` lies from the run from `a` to `b`. */
const offRun = (p: Point, a: Point, b: Point): number => {
    const run = from(a, b);
    const part = dot(run, run) === 0 ? 0 : Math.max(0, Math.min(1, dot(from(a, p), run) / dot(run, run)));
    return long(from([a[0] + run[0] * part, a[1] + run[1] * part], p));
};
/** Which of `path` lies furthest from the run between its ends; 0 where none does. */
const bendIn = (path: readonly Point[]): number => {
    const [a, b] = [path[0]!, path[path.length - 1]!];
    return path.reduce((best, p, i) => (offRun(p, a, b) > offRun(path[best]!, a, b) ? i : best), 0);
};

export interface StraightStroke {
    readonly move: (to: Point) => void;
    /** Its corners so far, and where it ends. */
    readonly points: () => Point[];
}

/** A stroke held straight from `start` (taken to the grid). */
export const straightStroke = (start: Point, options: StraightOptions): StraightStroke => {
    const { grid, room, scale } = options;
    const onGrid = (at: number, origin: number): number => origin + Math.round((at - origin) / SQUARE) * SQUARE;
    const corners: Point[] = [[onGrid(start[0], grid.x), onGrid(start[1], grid.y)]];
    /** Where the pointer has been since it last turned: a run turns where the hand does, however far off the hand lies from it. */
    let passed: Point[] = [start];
    let way: Point | null = null;
    let steps = 0;
    const last = (): Point => corners[corners.length - 1]!;
    const end = (): Point => (way ? along(last(), way, steps) : last());
    const aim = (to: Point): void => {
        way = nearestWay(passed[0]!, to);
        // As far as the hand has gone from where it turned, from the corner laid there.
        const plain = stepsTo(last(), to, way, room);
        steps = corners.length > 1 ? homeward(corners[0]!, last(), way, plain, HOMING * scale) : plain;
    };
    return {
        move: (to) => {
            passed.push(to);
            const turn = bendIn(passed);
            if (turn > 0 && offRun(passed[turn]!, passed[0]!, to) > TURNS * scale) {
                aim(passed[turn]!);
                const corner = end();
                const before = corners[corners.length - 2];
                // A run going on as the one before it did is that one, longer.
                if (steps > 0 && before && nearestWay(before, last()) === way) corners[corners.length - 1] = corner;
                else if (steps > 0) corners.push(corner);
                passed = passed.slice(turn);
            }
            aim(to);
        },
        points: () => {
            if (steps === 0 || !way) return [...corners];
            const [home, at] = [corners[0]!, end()];
            const before = corners[corners.length - 2];
            if (corners.length < 3 || !before || long(from(at, home)) > HOME * scale) return [...corners, at];
            // The last corner goes along the run before it to where this run meets the start.
            const run = from(before, last());
            const across = way[0] * run[1] - way[1] * run[0];
            if (across === 0) return [...corners, at];
            const part = (way[0] * (home[1] - before[1]) - way[1] * (home[0] - before[0])) / across;
            const corner: Point = [before[0] + run[0] * part, before[1] + run[1] * part];
            return part > 0 && long(from(corner, last())) <= HOME * scale && holds(room, corner) ? [...corners.slice(0, -1), corner, home] : [...corners, at];
        }
    };
};
