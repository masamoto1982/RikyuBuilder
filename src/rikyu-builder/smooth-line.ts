// Smoothing an open line (SPECIFICATION.md, Sheet): the same flow an outline
// is smoothed by (smoothing.ts), its two ends staying where they are. What is
// small goes first, a corner is rounded by the same radius, and what is left
// at last is the straight line from end to end.

import { cardRect, FULL_SMOOTHING, SQUARE, type Card } from './card-model';
import { toPixels, type Point } from './drawing';
import { PACE, simplifyRun } from './smoothing';

const STEPS = 40;
const FINE = 0.05;
/** How far, in pixels, a line may bulge off its straight one and be seen as straight. */
const FLAT = 0.25;

const apart = (a: Point, b: Point): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
const lengthOf = (points: readonly Point[]): number => points.reduce((sum, point, i) => (i === 0 ? 0 : sum + apart(points[i - 1]!, point)), 0);

/** How far `points` bulge off the straight line between their ends. */
const bulge = (points: readonly Point[]): number => {
    const [a, b] = [points[0]!, points.at(-1)!];
    const run = apart(a, b);
    return Math.max(...points.map((p) => (run < FLAT ? apart(p, a) : Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / run)));
};

/** `count` + 1 points evenly spaced along `points`, its ends among them. */
const evenly = (points: readonly Point[], count: number): Point[] => {
    const step = lengthOf(points) / count;
    const out: Point[] = [points[0]!];
    let run = 1;
    let before = 0;
    for (let i = 1; i < count; i += 1) {
        let long = apart(points[run - 1]!, points[run]!);
        while (run < points.length - 1 && before + long < step * i) {
            before += long;
            run += 1;
            long = apart(points[run - 1]!, points[run]!);
        }
        const [a, b] = [points[run - 1]!, points[run]!];
        const part = long > 0 ? Math.min(1, (step * i - before) / long) : 0;
        out.push([a[0] + part * (b[0] - a[0]), a[1] + part * (b[1] - a[1])]);
    }
    return [...out, points.at(-1)!];
};

/** One step of the flow, steady however long it is, the ends held: (1 + 2c)·x[i] - c·(x[i-1] + x[i+1]) is `points`. */
const flowed = (points: readonly Point[], c: number): Point[] => {
    const last = points.length - 1;
    const ahead = new Float64Array(points.length);
    const out = points.map(([x, y]): [number, number] => [x, y]);
    for (let i = 1; i < last; i += 1) {
        const pivot = 1 + 2 * c - c * ahead[i - 1]!;
        ahead[i] = c / pivot;
        for (const axis of [0, 1] as const) out[i]![axis] = (points[i]![axis] + c * out[i - 1]![axis]) / pivot;
    }
    for (let i = last - 1; i > 0; i -= 1) for (const axis of [0, 1] as const) out[i]![axis] += ahead[i]! * out[i + 1]![axis];
    return out;
};

/** `points` after the flow runs on for `time`. */
const after = (points: readonly Point[], time: number, count: number): Point[] => {
    const spacing = Math.max(lengthOf(points) / count, 1e-3);
    return flowed(evenly(points, count), time / (spacing * spacing));
};

/** The radius, in pixels, from which nothing is left of a line through `points` but the straight one between its ends: the flow is run to see. */
export const straightRadius = (points: readonly Point[]): number => {
    let now = points;
    let time = 0;
    for (let next = (lengthOf(points) / 200) ** 2; points.length > 2 && next > 0 && bulge(now) > FLAT && time < 1e9; next *= 1.1) {
        now = after(now, next, 64);
        time += next;
    }
    return Math.sqrt(time / PACE);
};

/** The line through `points`, in pixels, smoothed by `radius` pixels, from the same end to the same end. */
export const smoothLine = (points: readonly Point[], radius: number): readonly Point[] => {
    if (!(radius > 0) || points.length < 3) return points;
    const count = Math.round(Math.max(64, Math.min(600, lengthOf(points) / Math.max(1, radius / 5))));
    let now: readonly Point[] = points;
    let time = 0;
    for (let i = 1; i <= STEPS; i += 1) {
        const next = PACE * radius * radius * (i / STEPS) ** 2;
        now = after(now, next - time, count);
        time = next;
    }
    return bulge(now) <= FLAT ? [points[0]!, points.at(-1)!] : simplifyRun(now, FINE);
};

const known = new WeakMap<readonly Point[], { readonly key: string; readonly seen: readonly Point[] }>();
/** The points a line is seen to run through, in pixels from its box's corner: smoothed as it says. */
export const seenLine = (card: Card): readonly Point[] => {
    const { points } = card.line!;
    const { width, height } = cardRect(card);
    const plain = (): Point[] => toPixels([points], { x: 0, y: 0, width, height })[0]!;
    if (!card.smooth) return plain();
    const key = `${width} ${height} ${card.smooth}`;
    const before = known.get(points);
    if (before?.key === key) return before.seen;
    const whole = plain();
    const seen = card.smooth >= FULL_SMOOTHING ? [whole[0]!, whole.at(-1)!] : smoothLine(whole, card.smooth * SQUARE);
    known.set(points, { key, seen });
    return seen;
};
