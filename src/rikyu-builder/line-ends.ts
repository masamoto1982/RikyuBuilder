// The ends of lines drawn by hand (SPECIFICATION.md, Sheet): an end drawn, or
// let go, near a shape's outline is taken onto it and held there, so that the
// line goes where the shape goes; one further off stays free. A held end is
// kept as the shape and the place on it, a fraction of the shape's box, so
// that it stays at that place of the shape moved, stretched or turned.
//
// No DOM here: stroke-tool.ts shows where an end will be held, and the
// workspace moves the shapes.

import { cardRect, SQUARE, type Card, type Rect } from './card-model';
import { boxRings, pixelRings, toPixels, turner, type CardLine, type LineHold, type LineHolds, type Point, type Turn } from './drawing';
import { CLOSE_REACH } from './stroke';

/** How near an outline an end on the grid is taken onto it: short of a square, so that an end laid a square off stays there. */
const GRID_REACH = SQUARE - 1;
/** The least length of a run held level, upright or at 45 degrees that an end is moved along, and never off. */
const STRAIGHT_RUN = 2 * SQUARE;
/** An end taken onto an outline takes the line near it along, this many times as far back as it goes. */
const LED = 6;
/** How far, in pixels, an end may lie off its place and still be on it. */
const HAIR = 0.05;

const from = (a: Point, b: Point): Point => [b[0] - a[0], b[1] - a[1]];
const long = (way: Point): number => Math.hypot(way[0], way[1]);
const apart = (a: Point, b: Point): number => long(from(a, b));
const round6 = (at: number): number => Math.round(at * 1e6) / 1e6;

const sides = (card: Card): [Point, Point][] => pixelRings(card).flatMap((ring) => ring.map((a, i): [Point, Point] => [a, ring[(i + 1) % ring.length]!]));

/** The point of `card`'s outline nearest `p`. */
export const nearestOnOutline = (card: Card, p: Point): Point => {
    let best = p;
    let least = Infinity;
    for (const [a, b] of sides(card)) {
        const run = from(a, b);
        const part = Math.max(0, Math.min(1, ((p[0] - a[0]) * run[0] + (p[1] - a[1]) * run[1]) / (run[0] ** 2 + run[1] ** 2 || 1)));
        const at: Point = [a[0] + run[0] * part, a[1] + run[1] * part];
        const off = apart(at, p);
        if (off < least) [best, least] = [at, off];
    }
    return best;
};

/** Where the line through `p` along `way` meets `card`'s outline, nearest `p`; null where it does not. */
const crossing = (card: Card, p: Point, way: Point): Point | null => {
    let best: Point | null = null;
    for (const [a, b] of sides(card)) {
        const run = from(a, b);
        const across = way[0] * run[1] - way[1] * run[0];
        if (Math.abs(across) < 1e-9) continue;
        const off = from(p, a);
        const along = (off[0] * run[1] - off[1] * run[0]) / across;
        const part = (off[0] * way[1] - off[1] * way[0]) / across;
        if (part < -1e-9 || part > 1 + 1e-9) continue;
        const at: Point = [p[0] + way[0] * along, p[1] + way[1] * along];
        if (!best || apart(at, p) < apart(best, p)) best = at;
    }
    return best;
};

/** Whether `a` to `b` is a run held straight: level, upright or at 45 degrees. */
const heldStraight = (a: Point, b: Point): boolean => {
    const [dx, dy] = from(a, b).map(Math.abs) as [number, number];
    return Math.hypot(dx, dy) >= STRAIGHT_RUN && (dx < 0.01 || dy < 0.01 || Math.abs(dx - dy) < 0.01);
};

export interface Joining {
    /** The shapes an end may be held by, from the back to the front. */
    readonly shapes: readonly Card[];
    /** Where a line may run. */
    readonly room: Rect;
    /** The grid the page's shapes lie on. */
    readonly grid: { readonly x: number; readonly y: number };
    /** How many of the page's pixels one of the screen's is. */
    readonly scale: number;
}
interface Taken {
    readonly at: Point;
    readonly hold: LineHold;
}

/** `shape`'s hold of a line's end at `at`, a point of the page. */
const holdAt = (shape: Card, at: Point): LineHold => {
    const { x, y, width, height } = cardRect(shape);
    return { shape: shape.id, at: [round6((at[0] - x) / width), round6((at[1] - y) / height)] };
};

const onGrid = ([x, y]: Point, grid: Joining['grid']): boolean =>
    [x - grid.x, y - grid.y].every((each) => Math.abs(each - Math.round(each / SQUARE) * SQUARE) < 0.01);

/** The outline the end `p` of a line is near enough to be taken onto, the next point of it being `next`; null for none. */
const takenEnd = (p: Point, next: Point, { shapes, room, grid, scale }: Joining): Taken | null => {
    const reach = onGrid(p, grid) ? Math.min(GRID_REACH, CLOSE_REACH * scale) : CLOSE_REACH * scale;
    const straight = heldStraight(p, next);
    let best: Taken | null = null;
    for (const card of [...shapes].reverse()) {
        const nearest = nearestOnOutline(card, p);
        // A run held straight is made longer or shorter, and stays straight.
        const at = straight && apart(nearest, p) > HAIR ? crossing(card, p, from(next, p)) : nearest;
        if (!at || apart(at, p) > reach || (best && apart(at, p) >= apart(best.at, p))) continue;
        if (at[0] < room.x - HAIR || at[1] < room.y - HAIR || at[0] > room.x + room.width + HAIR || at[1] > room.y + room.height + HAIR) continue;
        best = { at, hold: holdAt(card, at) };
    }
    return best;
};

/** `points` with the first of them at `to`, and, but for a straight run, what is near it led along. */
const ledTo = (points: readonly Point[], to: Point): Point[] => {
    const [dx, dy] = from(points[0]!, to);
    const back = heldStraight(points[0]!, points[1]!) ? 0 : LED * Math.hypot(dx, dy);
    let gone = 0;
    return points.map((point, i) => {
        if (i > 0) gone += apart(points[i - 1]!, point);
        const part = i === 0 ? 1 : i === points.length - 1 || gone >= back ? 0 : 1 - gone / back;
        return [point[0] + dx * part, point[1] + dy * part];
    });
};

/** Where the ends of a line through `points` are taken onto shapes, if they are. */
export const takenEnds = (points: readonly Point[], joining: Joining): { readonly start: Taken | null; readonly end: Taken | null } => {
    if (points.length < 2) return { start: null, end: null };
    const start = takenEnd(points[0]!, points[1]!, joining);
    const end = takenEnd(points.at(-1)!, points.at(-2)!, joining);
    // Both ends of a short line are not drawn together at one place.
    return start && end && apart(start.at, end.at) < SQUARE ? { start, end: null } : { start, end };
};

const pointsOf = (card: Card): Point[] => toPixels([card.line!.points], cardRect(card))[0]!;

/** `card`, a line, through `points` of the page, its box on the grid it lay on. */
const through = (card: Card, points: readonly Point[], line: Omit<CardLine, 'points'>): Card => {
    const [ox, oy] = [card.x % SQUARE, card.y % SQUARE];
    const box = boxRings([points.map(([x, y]) => [x - ox, y - oy] as const)]);
    return { ...card, x: box.x + ox, y: box.y + oy, rows: box.rows, columns: box.columns, line: { ...line, points: box.rings[0]! } };
};

const held = (line: CardLine, on: LineHolds): Omit<CardLine, 'points'> => {
    const { on: _on, points: _points, ...rest } = line;
    return { ...rest, ...(on.start || on.end ? { on } : {}) };
};

/** The line `card` as it is when let go where it lies: each end near an outline held by it, any other free. */
export const takeEnds = (card: Card, joining: Joining): Card => {
    let points = pointsOf(card);
    const { start, end } = takenEnds(points, joining);
    if (!start && !end) return card.line!.on ? { ...card, line: { ...held(card.line!, {}), points: card.line!.points } } : card;
    if (start) points = ledTo(points, start.at);
    if (end) points = ledTo(points.reverse(), end.at).reverse();
    return through(card, points, held(card.line!, { ...(start ? { start: start.hold } : {}), ...(end ? { end: end.hold } : {}) }));
};

/** The ids of the shapes `card`, a line, is on: those it joins, or that hold an end of it. */
export const shapesOfLine = (card: Pick<Card, 'line'>): string[] =>
    [card.line?.from, card.line?.to, card.line?.on?.start?.shape, card.line?.on?.end?.shape].filter((id) => id !== undefined);
/** Whether both ends of `card`, a line, are on shapes of `ids`: it goes where they go. */
export const betweenShapes = (card: Pick<Card, 'line'>, ids: ReadonlySet<string>): boolean => {
    const on = shapesOfLine(card);
    return on.length === 2 && on.every((id) => ids.has(id));
};

/**
 * `points` with the first moved by `start` and the last by `end`, and every
 * other by its share of both. A line of level and upright runs keeps them so:
 * what goes across is taken up by its level runs, what goes down by its
 * upright ones, where it has some.
 */
const stretched = (points: readonly Point[], start: Point, end: Point): Point[] => {
    const runs = points.slice(1).map((point, i) => from(points[i]!, point).map(Math.abs) as [number, number]);
    const square = runs.every(([dx, dy]) => dx < 0.01 || dy < 0.01);
    const shares = (length: (run: [number, number]) => number): number[] => {
        const total = runs.reduce((sum, run) => sum + length(run), 0);
        if (total < 1) return shares(long);
        let gone = 0;
        return [0, ...runs.map((run) => (gone += length(run)) / total)];
    };
    const plain = shares(long);
    const [across, down] = square ? [shares(([dx]) => dx), shares(([, dy]) => dy)] : [plain, plain];
    return points.map(([x, y], i) => [x + start[0] + (end[0] - start[0]) * across[i]!, y + start[1] + (end[1] - start[1]) * down[i]!]);
};

/**
 * The line `card` with its held ends where the shapes of `cards` that hold
 * them now have them, and the rest of it brought along; itself where they
 * are there. An end whose shape is gone is free, where it is.
 */
export const followed = (card: Card, cards: readonly Card[]): Card => {
    const on = card.line?.on;
    if (!on) return card;
    const points = pointsOf(card);
    const goes = (hold: LineHold | undefined, at: Point): { hold?: LineHold; by: Point } => {
        const shape = hold && cards.find((each) => each.id === hold.shape && !each.line);
        if (!shape) return { by: [0, 0] };
        const box = cardRect(shape);
        const by = from(at, nearestOnOutline(shape, [box.x + hold.at[0] * box.width, box.y + hold.at[1] * box.height]));
        return { hold, by: long(by) <= HAIR ? [0, 0] : by };
    };
    const start = goes(on.start, points[0]!);
    const end = goes(on.end, points.at(-1)!);
    const line = held(card.line!, { ...(start.hold ? { start: start.hold } : {}), ...(end.hold ? { end: end.hold } : {}) });
    if (long(start.by) === 0 && long(end.by) === 0) {
        return start.hold === on.start && end.hold === on.end ? card : { ...card, line: { ...line, points: card.line!.points } };
    }
    return through(card, stretched(points, start.by, end.by), line);
};

/** Brings every line of `cards` (one sheet's) after the shapes that hold its ends; answers whether any changed. */
export const followShapes = (cards: readonly Card[]): boolean => {
    let changed = false;
    for (const card of cards) {
        const now = followed(card, cards);
        if (now === card) continue;
        Object.assign(card, now);
        changed = true;
    }
    return changed;
};

/** Lets go of both ends of the line `card`. */
export const letGo = (card: Card): void => {
    card.line = { ...held(card.line!, {}), points: card.line!.points };
};
/** Those of `moved` that are lines moved off the shapes that hold them: none of those is moved with them. */
export const movedOff = (moved: readonly Card[]): Card[] => {
    const ids = new Set(moved.map((card) => card.id));
    return moved.filter((card) => card.line?.on && !shapesOfLine(card).some((id) => ids.has(id)));
};

/** Before `cards` are turned together by `how`: what then puts the ends held by them, of any line of `all`, at the places that were theirs. */
export const turnsHolds = (all: readonly Card[], cards: readonly Card[], how: Turn): (() => void) => {
    const move = turner(cards, how);
    const places = all.flatMap((card) => (['start', 'end'] as const).flatMap((which) => {
        const shape = cards.find((each) => each.id === card.line?.on?.[which]?.shape);
        if (!move || !shape) return [];
        const box = cardRect(shape);
        const [x, y] = card.line!.on![which]!.at;
        return [{ card, which, shape, to: move([box.x + x * box.width, box.y + y * box.height]) }];
    }));
    return () => {
        for (const { card, which, shape, to } of places) {
            card.line = { ...card.line!, on: { ...card.line!.on, [which]: holdAt(shape, to) } };
        }
    };
};

/** Has the held ends of the lines of `cards` at the places of their shapes they lie at now. */
export const holdWhereTheyLie = (cards: readonly Card[]): void => {
    for (const card of cards) {
        for (const which of ['start', 'end'] as const) {
            const shape = cards.find((each) => each.id === card.line?.on?.[which]?.shape);
            if (shape) card.line = { ...card.line!, on: { ...card.line!.on, [which]: holdAt(shape, pointsOf(card).at(which === 'start' ? 0 : -1)!) } };
        }
    }
};
