// An eye over a level ground, and what it sees (SPECIFICATION.md, Sheet): the
// one place the sums of seeing are worked out. A thing is seen at a place and
// a size its distance gives; a picture's vanishing points give the eye that
// sees it so; and a thing stood on the ground of a picture is as large as its
// foot is far from the horizon. Numbers alone: no shape, no formula and no
// DOM, so every rule is tested by its figures.

export type Spot = readonly [number, number];
/** A place on the ground: across, into the distance (more, the further off), and up from the ground. */
export type Place = readonly [number, number, number];

const radians = (degrees: number): number => (degrees * Math.PI) / 180;
const degrees = (angle: number): number => (angle * 180) / Math.PI;

/** How wide a picture is seen where nothing else is told, in degrees. */
export const USUAL_WIDE = 60;
/** How far before the eye a picture `width` across lies to fill `wide` degrees: a thing that far off is seen its own size. */
export const focalOf = (width: number, wide: number): number => width / 2 / Math.tan(radians(wide) / 2);
/** The same, by how far off the middle the vanishing points of two ways square to each other lie, left and right; null where both lie to one side, as no eye sees them. */
export const focalBetween = (left: number, right: number): number | null => (left > 0 && right > 0 ? Math.sqrt(left * right) : null);

/** An eye and the picture before it. */
export interface Eye {
    readonly at: Place;
    /** How far to the right of straight into the distance it looks, in degrees. */
    readonly turn: number;
    readonly focal: number;
    /** The point of the horizon straight before it, in the picture. */
    readonly middle: Spot;
    /** How far the horizon leans, in degrees. */
    readonly lean: number;
}
/** How a place is seen: where in the picture, how many times its own size, and how far off. */
export interface Seen {
    readonly spot: Spot;
    readonly scale: number;
    readonly deep: number;
}

/** How `eye` sees what stands at `place`; null for what is not before it. */
export const seenFrom = (eye: Eye, [x, y, z]: Place): Seen | null => {
    const [dx, dy] = [x - eye.at[0], y - eye.at[1]];
    const [sin, cos] = [Math.sin(radians(eye.turn)), Math.cos(radians(eye.turn))];
    const deep = dx * sin + dy * cos;
    const scale = eye.focal / deep;
    if (!(deep > 0) || !Number.isFinite(scale)) return null;
    const across = (dx * cos - dy * sin) * scale;
    const down = (eye.at[2] - z) * scale;
    const [ux, uy] = [Math.cos(radians(eye.lean)), Math.sin(radians(eye.lean))];
    return { spot: [eye.middle[0] + across * ux - down * uy, eye.middle[1] + across * uy + down * ux], scale, deep };
};

/** What of an eye a picture's vanishing points give: all but where it stands. */
export type Looking = Omit<Eye, 'at'>;

/**
 * The eye that sees a picture `width` across, its middle at `centre`, so that
 * its vanishing points are `points`, the first two of them on a horizon
 * leaning by `lean`: of two, the left is where lines straight into the
 * distance run, and the right where those across them do; of one alone, seen
 * as wide as usual, the one is the distance. Null where no eye sees them so.
 */
export const lookingOf = (points: readonly Spot[], lean: number, centre: Spot, width: number): Looking | null => {
    const [first, second] = points;
    if (!first) return null;
    const [ux, uy] = [Math.cos(radians(lean)), Math.sin(radians(lean))];
    /** How far along the horizon the middle lies past a point of it. */
    const past = ([x, y]: Spot): number => (centre[0] - x) * ux + (centre[1] - y) * uy;
    const off = past(first);
    const middle: Spot = [first[0] + off * ux, first[1] + off * uy];
    const left = second ? Math.max(off, past(second)) : off;
    const focal = second ? focalBetween(left, -Math.min(off, past(second))) : focalOf(width, USUAL_WIDE);
    return focal === null ? null : { turn: degrees(Math.atan2(left, focal)), focal, middle, lean };
};

// ── Standing in a picture ───────────────────────────────────────────────────

/** The nearest the horizon a thing standing has its foot, in pixels. */
export const LEAST_OFF = 8;
/** Whether a thing whose foot lay `was` off the horizon may have it `off`: on the same side, and not too near. */
export const staysOff = (off: number, was: number): boolean => Math.sign(was) * off >= LEAST_OFF;
/** How large a thing is with its foot `off` the horizon, that was `size` with it `was` off: in proportion, and no smaller than at the nearest. */
export const sizeAt = (size: number, was: number, off: number): number =>
    size * ((staysOff(off, was) ? off : Math.sign(was) * LEAST_OFF) / was);
