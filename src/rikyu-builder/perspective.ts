// A shape's perspective (SPECIFICATION.md, Sheet): the vanishing points the
// lines of what is drawn on it run to, on one horizon, or the two edge lines
// of a picture that meet in one. Points in a plane alone: which shape a
// perspective is placed from is perspective-placing.ts's, and how it is
// shown and dragged is perspective-layer.ts's. A vanishing point may lie
// anywhere, far off the shape and the page too.

import type { Rect } from './card-model';
import type { Point, Turn } from './drawing';
import { focalBetween, focalOf, LEAST_OFF, USUAL_WIDE } from './eye';

/** One to three vanishing points; the first two stand on the horizon, which leans by `tilt` degrees (level without it). */
export interface PointsPerspective {
    readonly points: readonly Point[];
    readonly tilt?: number;
    /** How many lines run to each vanishing point over the shape. */
    readonly lines: number;
}
/** The ends of two edge lines: the upper one's left and right end, then the lower one's. The left ends and the right ends stand on two parallel uprights. */
export type Edges = readonly [Point, Point, Point, Point];
export interface EdgesPerspective {
    readonly edges: Edges;
    /** How many parts the room between the two lines is halved into: 2, 4, 8… */
    readonly lines: number;
}
export type Perspective = PointsPerspective | EdgesPerspective;

/** The kinds the menu offers: a count of vanishing points, or two edge lines. */
export const PERSPECTIVE_KINDS = [1, 2, 3, 'edges'] as const;
export type PerspectiveKind = (typeof PERSPECTIVE_KINDS)[number];
/** The counts of lines the menu offers, to vanishing points and between edge lines. */
export const LINE_COUNTS = [6, 12, 24, 48] as const;
export const PART_COUNTS = [4, 8, 16, 32] as const;
/** As far as a vanishing point may lie, in pixels of the page: some ninety pages off, past which its lines are parallel to the eye. */
export const FARTHEST = 100_000;
/** The least two ends of an edge line, or of an upright, lie apart. */
const LEAST_APART = 8;

export const hasEdges = (perspective: Perspective): perspective is EdgesPerspective => 'edges' in perspective;
export const kindOfPerspective = (perspective: Perspective): PerspectiveKind =>
    (hasEdges(perspective) ? 'edges' : perspective.points.length as 1 | 2 | 3);

const within = (value: number): number => Math.max(-FARTHEST, Math.min(FARTHEST, value));
const mapPoints = (perspective: Perspective, move: (point: Point) => Point): Perspective =>
    (hasEdges(perspective)
        ? { ...perspective, edges: perspective.edges.map(move) as unknown as Edges }
        : { ...perspective, points: perspective.points.map(move) });

export const shifted = (perspective: Perspective, dx: number, dy: number): Perspective =>
    mapPoints(perspective, ([x, y]) => [x + dx, y + dy]);

// ── The horizon ─────────────────────────────────────────────────────────────

export interface Horizon {
    readonly through: Point;
    readonly tilt: number;
}
export const horizonOf = ({ points, tilt = 0 }: PointsPerspective): Horizon => ({ through: points[0]!, tilt });
const along = (tilt: number): Point => [Math.cos((tilt * Math.PI) / 180), Math.sin((tilt * Math.PI) / 180)];
/** How far `point` lies off `horizon`, straight from the line: below it, or above it, less than nothing. */
export const belowHorizon = ({ through, tilt }: Horizon, [x, y]: Point): number => {
    const [ux, uy] = along(tilt);
    return (y - through[1]) * ux - (x - through[0]) * uy;
};
/** The same, as the way to it from the line. */
export const offHorizon = (horizon: Horizon, point: Point): Point => {
    const [ux, uy] = along(horizon.tilt);
    const off = belowHorizon(horizon, point);
    return [-uy * off, ux * off];
};
const ontoHorizon = (horizon: Horizon, point: Point): Point => {
    const [dx, dy] = offHorizon(horizon, point);
    return [point[0] - dx, point[1] - dy];
};
/**
 * How much of the way `by` the horizon may be moved, straight off itself,
 * for `feet`, those of what stands on the ground of its picture, to stay
 * as they are on their side of it, and not too near.
 */
export const horizonStep = (horizon: Horizon, by: Point, feet: readonly Point[]): Point => {
    const whole = belowHorizon(horizon, [horizon.through[0] + by[0], horizon.through[1] + by[1]]);
    const step = feet.reduce((most, foot) => {
        const off = belowHorizon(horizon, foot);
        const room = Math.max(0, Math.abs(off) - LEAST_OFF);
        return off > 0 ? Math.min(most, room) : Math.max(most, -room);
    }, whole);
    return step === whole ? by : [(by[0] * step) / whole, (by[1] * step) / whole];
};
/** `perspective` with its first two points on `horizon`, each where it lies nearest. */
export const standOn = (perspective: PointsPerspective, horizon: Horizon): PointsPerspective => {
    const { tilt: _tilt, ...rest } = perspective;
    return {
        ...rest,
        points: perspective.points.map((point, index) => (index < 2 ? ontoHorizon(horizon, point) : point)),
        ...(horizon.tilt === 0 ? {} : { tilt: horizon.tilt })
    };
};

// ── Making one ──────────────────────────────────────────────────────────────

/**
 * A perspective of `kind` for a shape at `box`: one point in its middle; two
 * as a box seen cornerwise has them in a picture 60 degrees wide, so off its
 * sides; three with one more high above; or edge lines meeting at the left.
 * Inside a shape that has a perspective (`seen`, at `scene`), on its horizon
 * and as far off as the same eye sees them, for a thing turned otherwise.
 */
export const freshPerspective = (kind: PerspectiveKind, box: Rect, scene: Rect = box, seen?: Perspective): Perspective => {
    if (kind === 'edges') {
        const at = (x: number, y: number): Point => [Math.round(box.x + x * box.width), Math.round(box.y + y * box.height)];
        return { edges: [at(0.2, 0.35), at(0.8, 0.15), at(0.2, 0.65), at(0.8, 0.85)], lines: 8 };
    }
    const horizon = seen && !hasEdges(seen) ? horizonOf(seen) : null;
    const middle = scene.x + scene.width / 2;
    const level = horizon ? horizon.through[1] : Math.round(scene.y + scene.height / 2);
    let eye = focalOf(scene.width, USUAL_WIDE);
    let lean = 1;
    if (horizon && seen && !hasEdges(seen)) {
        lean = Math.sqrt(3);
        const [left, right] = seen.points.slice(0, 2).map(([x]) => x - middle);
        if (left !== undefined && right !== undefined) eye = focalBetween(-Math.min(left, right), Math.max(left, right)) ?? eye;
    }
    const points: Point[] = kind === 1 ? [[Math.round(middle), level]] : [[Math.round(middle - eye / lean), level], [Math.round(middle + eye * lean), level]];
    if (kind === 3) points.push([Math.round(middle), Math.round(level - 3 * scene.height)]);
    const made: PointsPerspective = { points, lines: 12 };
    return horizon ? standOn(made, horizon) : made;
};

// ── Lines ───────────────────────────────────────────────────────────────────

export type Segment = readonly [Point, Point];

/** Where the lines through `a` and `b` meet; null where they are as good as parallel. */
const meeting = ([a, b]: Segment, [c, d]: Segment): Point | null => {
    const across = (a[0] - b[0]) * (c[1] - d[1]) - (a[1] - b[1]) * (c[0] - d[0]);
    if (Math.abs(across) < 1e-9) return null;
    const first = a[0] * b[1] - a[1] * b[0];
    const second = c[0] * d[1] - c[1] * d[0];
    return [(first * (c[0] - d[0]) - (a[0] - b[0]) * second) / across, (first * (c[1] - d[1]) - (a[1] - b[1]) * second) / across];
};

/** The vanishing points of `perspective`: of edge lines, where the two meet, none where they are parallel or as good as. */
export const vanishingPoints = (perspective: Perspective): readonly Point[] => {
    if (!hasEdges(perspective)) return perspective.points;
    const [a, b, c, d] = perspective.edges;
    const met = meeting([a, b], [c, d]);
    return met && Math.max(Math.abs(met[0]), Math.abs(met[1])) <= FARTHEST ? [met] : [];
};

const turned = (angle: number): number => Math.atan2(Math.sin(angle), Math.cos(angle));
export const cornersOf = ({ x, y, width, height }: Rect): readonly Point[] => [[x, y], [x + width, y], [x, y + height], [x + width, y + height]];

/** The lines from `from` over `box`, at even angles, `count` across it (twice as many all round, from inside it), one of them at `tilt` degrees. */
export const fanLines = (from: Point, box: Rect, count: number, tilt = 0): Segment[] => {
    const corners = cornersOf(box);
    const reach = Math.max(...corners.map(([x, y]) => Math.hypot(x - from[0], y - from[1]))) + 1;
    const level = (tilt * Math.PI) / 180;
    const line = (angle: number): Segment => [from, [from[0] + reach * Math.cos(angle), from[1] + reach * Math.sin(angle)]];
    const inside = from[0] >= box.x && from[0] <= box.x + box.width && from[1] >= box.y && from[1] <= box.y + box.height;
    if (inside) return Array.from({ length: 2 * count }, (_, at) => line(level + (Math.PI * at) / count));
    const middle = Math.atan2(box.y + box.height / 2 - from[1], box.x + box.width / 2 - from[0]);
    const sides = corners.map(([x, y]) => turned(Math.atan2(y - from[1], x - from[0]) - middle));
    const [low, high] = [Math.min(...sides), Math.max(...sides)];
    const step = (high - low) / count;
    // The horizon's own line runs to the point from either side.
    const off = [turned(level - middle), turned(level + Math.PI - middle)].sort((a, b) => Math.abs(a) - Math.abs(b))[0]!;
    const first = off + Math.ceil((low - off) / step - 1e-9) * step;
    return Array.from({ length: Math.max(0, Math.floor((high - first) / step + 1e-9) + 1) }, (_, at) => line(middle + first + at * step));
};

/** The two edge lines and those that halve the room between them, and halve it again, into `lines` parts, each run on over `box`. */
export const edgeLines = ({ edges: [a, b, c, d], lines }: EdgesPerspective, box: Rect): Segment[] => {
    const reach = Math.max(...cornersOf(box).flatMap(([x, y]) => [a, b, c, d].map((end) => Math.hypot(x - end[0], y - end[1]))));
    return Array.from({ length: lines + 1 }, (_, at): Segment => {
        const part = at / lines;
        const from: Point = [a[0] + (c[0] - a[0]) * part, a[1] + (c[1] - a[1]) * part];
        const to: Point = [b[0] + (d[0] - b[0]) * part, b[1] + (d[1] - b[1]) * part];
        const length = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
        const [ux, uy] = [((to[0] - from[0]) / length) * reach, ((to[1] - from[1]) / length) * reach];
        return [[from[0] - ux, from[1] - uy], [to[0] + ux, to[1] + uy]];
    });
};

/**
 * `segment`'s line, run without a break over the part of `box` the segment
 * crosses and every one of `points`, which lie on or near it; null where
 * there is nothing to run over. So a line to a vanishing point is one line
 * from the point through the shape, and ends with the shape.
 */
export const lineOver = ([[x1, y1], [x2, y2]]: Segment, box: Rect, points: readonly Point[]): Segment | null => {
    const [dx, dy] = [x2 - x1, y2 - y1];
    const along = points.map(([x, y]) => ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy || 1));
    let [enter, leave] = [0, 1];
    for (const [start, step, low, high] of [[x1, dx, box.x, box.x + box.width], [y1, dy, box.y, box.y + box.height]] as const) {
        if (Math.abs(step) > 1e-9) {
            const sides = [(low - start) / step, (high - start) / step];
            enter = Math.max(enter, Math.min(...sides));
            leave = Math.min(leave, Math.max(...sides));
        } else if (start < low || start > high) leave = -1;
    }
    if (enter <= leave) along.push(enter, leave);
    if (along.length < 2) return null;
    const at = (part: number): Point => [x1 + dx * part, y1 + dy * part];
    return [at(Math.min(...along)), at(Math.max(...along))];
};

const apart = ([a, b]: Segment): boolean => Math.hypot(a[0] - b[0], a[1] - b[1]) >= LEAST_APART;

/**
 * `edges` with the end `index` dragged to `to`: its own line turns to it,
 * and the other end on its upright slides along its own line, so the other
 * line stays as it lies on the picture and the uprights stay parallel. Null
 * where the ends would run together.
 */
export const draggedEdge = (edges: Edges, index: number, to: Point): Edges | null => {
    const facing = index ^ 1;
    const partner = index ^ 2;
    const other = partner ^ 1;
    const upright: Point = [edges[other]![0] - edges[facing]![0], edges[other]![1] - edges[facing]![1]];
    const slid = meeting([to, [to[0] + upright[0], to[1] + upright[1]]], [edges[partner]!, edges[other]!]);
    if (!slid || Math.abs(slid[0]) > FARTHEST || Math.abs(slid[1]) > FARTHEST) return null;
    const ends = [...edges] as [Point, Point, Point, Point];
    ends[index] = to;
    ends[partner] = slid;
    return apart([ends[0], ends[1]]) && apart([ends[2], ends[3]]) && apart([ends[0], ends[2]]) && apart([ends[1], ends[3]]) ? ends : null;
};

// ── Turning and reading ─────────────────────────────────────────────────────

/** `perspective` turned or flipped with its shape, `move` taking a point where the shape's go. */
export const turnedPerspective = (perspective: Perspective, move: (point: Point) => Point, turn: Turn): Perspective => {
    const moved = mapPoints(perspective, move);
    if (hasEdges(moved)) return moved;
    const { tilt = 0, ...rest } = moved;
    const leaning = 'flip' in turn ? -tilt : tilt + turn.degrees;
    // A line leans the same turned half round.
    const now = Math.round((leaning - 180 * Math.round(leaning / 180)) * 1000) / 1000;
    return now === 0 ? rest : { ...rest, tilt: now };
};

const readPoint = (value: unknown): Point | null =>
    (Array.isArray(value) && value.length === 2 && value.every((each) => typeof each === 'number' && Number.isFinite(each))
        ? [within(value[0] as number), within(value[1] as number)] : null);

/** A saved perspective read back as untrusted: none where it is not one. */
export const readPerspective = (value: unknown): Perspective | undefined => {
    if (value === null || typeof value !== 'object') return undefined;
    const { points, edges, tilt, lines } = value as Record<string, unknown>;
    const count = (choices: readonly number[], usual: number): number => (choices.includes(lines as number) ? lines as number : usual);
    if (Array.isArray(edges)) {
        const ends = edges.map(readPoint);
        if (ends.length !== 4 || ends.some((end) => end === null)) return undefined;
        const [a, b, c, d] = ends as [Point, Point, Point, Point];
        if (!apart([a, b]) || !apart([c, d]) || !apart([a, c]) || !apart([b, d])) return undefined;
        return { edges: [a, b, c, d], lines: count(PART_COUNTS, 8) };
    }
    if (!Array.isArray(points) || points.length < 1 || points.length > 3) return undefined;
    const read = points.map(readPoint);
    if (read.some((point) => point === null)) return undefined;
    const leaning = typeof tilt === 'number' && Number.isFinite(tilt) && Math.abs(tilt) <= 90 ? tilt : 0;
    const made: PointsPerspective = { points: read as Point[], lines: count(LINE_COUNTS, 12) };
    return standOn(made, { through: made.points[0]!, tilt: leaning });
};
