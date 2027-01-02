// Patterns a fill may be instead of a colour (Rikyu Builder specification,
// Sheet): a tone, of dots or of parallel lines as a screentone's, and the
// lines of an effect, gathered on a point (focus) or running one way
// (speed). What a pattern is, how one is read, and where its dots and lines
// lie are all here, so a shape's fill and a drawing's are one picture: each
// only says where to draw (`PatternPen`). Nothing here touches the page.

import { COLOUR_NAMES, colourOf, cssColor, isCardColor, type CardColor } from './card-model';
import { numberOf } from './effects';
import type { GuestValue } from './guest-language';

interface Inked {
    /** The colour of its dots or lines. */
    readonly color: CardColor;
    /** What lies under them; `none` lets what is behind show. */
    readonly ground: CardColor;
}
/** Dots or parallel lines at one distance, `density` the percentage of the area they ink; two densities run from one to the other, `toward` an angle. */
export interface Tone extends Inked {
    readonly tone: 'dots' | 'lines';
    readonly density: number | readonly [number, number];
    /** From one dot or line to the next, in pixels of the page. */
    readonly pitch: number;
    /** Degrees clockwise from rightward, as every angle here. */
    readonly angle: number;
    readonly toward?: number;
}
/** Lines gathered on `at`, clear round it; `at`, `inner` and `vary` are percentages of the box. */
export interface FocusLines extends Inked {
    readonly lines: 'focus';
    readonly at: readonly [number, number];
    readonly count: number;
    readonly inner: number;
    readonly vary: number;
    readonly seed: number;
}
/** Lines running toward `angle`, each up to `vary` percent shorter than the box. */
export interface SpeedLines extends Inked {
    readonly lines: 'speed';
    readonly angle: number;
    readonly count: number;
    readonly vary: number;
    readonly seed: number;
}
export type Pattern = Tone | FocusLines | SpeedLines;
/** What a shape is filled with: a colour, or a pattern. */
export type CardFill = CardColor | Pattern;

/** Each kind of pattern as it is where nothing more is said. */
export const PATTERNS = {
    dots: { tone: 'dots', density: 30, pitch: 8, angle: 45, color: 'black', ground: 'white' },
    lines: { tone: 'lines', density: 30, pitch: 8, angle: 45, color: 'black', ground: 'white' },
    gradient: { tone: 'dots', density: [10, 60], pitch: 8, angle: 45, toward: 90, color: 'black', ground: 'white' },
    focus: { lines: 'focus', at: [50, 50], count: 60, inner: 40, vary: 30, seed: 1, color: 'black', ground: 'white' },
    speed: { lines: 'speed', angle: 0, count: 30, vary: 30, seed: 1, color: 'black', ground: 'white' }
} as const satisfies Readonly<Record<string, Pattern>>;
export type PatternKind = keyof typeof PATTERNS;

export const patternKind = (pattern: Pattern): PatternKind =>
    'lines' in pattern ? pattern.lines : pattern.tone === 'lines' ? 'lines' : typeof pattern.density === 'number' ? 'dots' : 'gradient';

export const isPattern = (fill: CardFill | null | undefined): fill is Pattern => typeof fill === 'object' && fill !== null;

/** Whether what is behind shows through `fill`, so that it casts no shadow. */
export const isSeenThrough = (fill: CardFill): boolean => (isPattern(fill) ? fill.ground : fill) === 'none';

/** What CSS paints under everything else of `fill`: the colour itself, or a pattern's ground. */
export const groundColor = (fill: CardFill): string => cssColor(isPattern(fill) ? fill.ground : fill);

// ── Reading ─────────────────────────────────────────────────────────────────

/** The numbers each part of a pattern may be: least, greatest, and whether only whole ones. */
export const LIMITS = {
    density: [0, 100, false], pitch: [4, 200, false], angle: [-360, 360, false], toward: [-360, 360, false],
    at: [-1000, 1000, false], count: [1, 1000, true], inner: [0, 200, false], vary: [0, 100, false], seed: [0, 0xffffffff, true]
} as const satisfies Readonly<Record<string, readonly [number, number, boolean]>>;
export type NumberPart = keyof typeof LIMITS;

const isPart = (part: NumberPart, value: unknown): value is number => {
    const [least, greatest, whole] = LIMITS[part];
    return typeof value === 'number' && value >= least && value <= greatest && (!whole || Number.isInteger(value));
};

/**
 * `parts` as a pattern, each part that cannot be used left as it is where
 * nothing is said and told of in `problems`; null where it names no pattern.
 */
const patternOf = (parts: Readonly<Record<string, unknown>>, problems: string[]): Pattern | null => {
    const { tone, lines } = parts;
    if ((tone === undefined) === (lines === undefined)) {
        problems.push("a pattern is { tone: 'dots' }, { tone: 'lines' }, { lines: 'focus' } or { lines: 'speed' }");
        return null;
    }
    if (tone !== undefined && tone !== 'dots' && tone !== 'lines') {
        problems.push("tone is 'dots' or 'lines'");
        return null;
    }
    if (lines !== undefined && lines !== 'focus' && lines !== 'speed') {
        problems.push("lines is 'focus' or 'speed'");
        return null;
    }
    const range = (part: NumberPart): string => `${LIMITS[part][2] ? 'a whole number' : 'a number'} from ${LIMITS[part][0]} to ${LIMITS[part][1]}`;
    const number = (part: NumberPart, otherwise: number): number => {
        const value = parts[part];
        if (value === undefined) return otherwise;
        if (isPart(part, value)) return value;
        problems.push(`${part} is ${range(part)}`);
        return otherwise;
    };
    const two = (part: NumberPart): readonly [number, number] | null => {
        const value = parts[part];
        if (!Array.isArray(value) || value.length !== 2) return null;
        const [first, second] = value as unknown[];
        return isPart(part, first) && isPart(part, second) ? [first, second] : null;
    };
    const color = (part: 'color' | 'ground', otherwise: CardColor): CardColor => {
        const value = parts[part];
        if (value === undefined) return otherwise;
        if (isCardColor(value)) return value;
        problems.push(`${part} is not a colour; ${COLOUR_NAMES}`);
        return otherwise;
    };
    const inked = (kind: PatternKind): Inked => ({ color: color('color', PATTERNS[kind].color), ground: color('ground', PATTERNS[kind].ground) });
    const known = (keys: readonly string[]): void => {
        const unknown = Object.keys(parts).filter((key) => !keys.includes(key));
        if (unknown.length > 0) problems.push(`${unknown.join(', ')} ${unknown.length === 1 ? 'is not a key' : 'are not keys'} this pattern reads; it reads ${keys.join(', ')}`);
    };
    if (lines === 'focus') {
        const usual = PATTERNS.focus;
        known(Object.keys(usual));
        const at = parts.at === undefined ? usual.at : two('at');
        if (!at) problems.push(`at is [ across down ], each ${range('at')}`);
        return { lines, at: at ?? usual.at, count: number('count', usual.count), inner: number('inner', usual.inner), vary: number('vary', usual.vary), seed: number('seed', usual.seed), ...inked('focus') };
    }
    if (lines === 'speed') {
        const usual = PATTERNS.speed;
        known(Object.keys(usual));
        return { lines, angle: number('angle', usual.angle), count: number('count', usual.count), vary: number('vary', usual.vary), seed: number('seed', usual.seed), ...inked('speed') };
    }
    const usual = PATTERNS[tone as 'dots' | 'lines'];
    const lattice = { pitch: number('pitch', usual.pitch), angle: number('angle', usual.angle), ...inked('dots') };
    if (tone === 'dots' && Array.isArray(parts.density)) {
        known(Object.keys(PATTERNS.gradient));
        const density = two('density');
        if (!density) problems.push(`density is ${range('density')}, or two of them, from and to`);
        return { tone, density: density ?? PATTERNS.gradient.density, toward: number('toward', PATTERNS.gradient.toward), ...lattice };
    }
    known(Object.keys(usual));
    return { tone: tone as 'dots' | 'lines', density: number('density', usual.density), ...lattice };
};

/** A fill saved with a workbook, read back as untrusted: of a pattern, each well-formed part is kept; null for what is no fill. */
export const savedFill = (value: unknown): CardFill | null => {
    if (isCardColor(value)) return value;
    return value !== null && typeof value === 'object' && !Array.isArray(value) ? patternOf(value as Record<string, unknown>, []) : null;
};

/** The pattern a formula's Record says, in any language, or why it says none. A part that is NIL is as if not written. */
export const readPattern = (value: GuestValue & { t: 'record' }): Pattern | { readonly problem: string } => {
    const plain = (each: GuestValue): unknown =>
        each.t === 'str' ? each.v.trim().toLowerCase() : each.t === 'list' ? each.items.map(plain) : numberOf(each);
    const parts: Record<string, unknown> = {};
    for (const [name, each] of value.entries) {
        if (name.t !== 'str') return { problem: 'a pattern\'s keys are names' };
        if (each.t === 'nil') continue;
        const key = name.v.toLowerCase();
        if (key === 'color' || key === 'colour') parts.color = colourOf(each);
        else parts[key] = key === 'ground' ? colourOf(each) : plain(each);
    }
    const problems: string[] = [];
    const pattern = patternOf(parts, problems);
    return pattern && problems.length === 0 ? pattern : { problem: problems.join('; ') };
};

// ── Where the dots and the lines lie ────────────────────────────────────────

export interface Box {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
}

/**
 * What a pattern is drawn with: filled non-zero, a hole taking away from the
 * polygon drawn last before it. Each polygon with its holes, and each dot,
 * may be filled by itself or all as one path, and the picture is the same.
 */
export interface PatternPen {
    /** Whether it fills what it is given a part at a time: an even ground full of holes then comes in bands, each followed by its own holes, rather than whole. */
    readonly inParts?: boolean;
    /** A polygon, its corners (x, y, x, y…) clockwise as seen. */
    polygon(points: readonly number[]): void;
    circle(x: number, y: number, radius: number, hole: boolean): void;
}

/** The density, in percent, at which dots touch: past it the gaps between them are drawn instead, as round holes. */
export const DOTS_TOUCH = 100 * (Math.PI / 4);

/** The radius of dots `pitch` apart that cover `density` percent. */
export const dotRadius = (density: number, pitch: number): number => pitch * Math.sqrt(density / 100 / Math.PI);

/** How far inked squares lie over each other, in steps of the lattice, so that no seam shows between two filled as one path. */
const LAP = 0.02;

/**
 * As `LAP`, between two that may be filled one after the other: wide enough
 * to cover the soft edges of both, and short of the widest hole, which comes
 * within 0.23 of its square's edge.
 */
const LAP_APART = 0.2;

/** How many rows of the lattice a band of an even ground spans. */
const BAND_ROWS = 2;

const radians = (degrees: number): number => (degrees * Math.PI) / 180;

/** The lattice a tone stands on: its two axes, `pitch` long, and where a point lies along them. */
const latticeOf = ({ pitch, angle }: Tone) => {
    const [cos, sin] = [Math.cos(radians(angle)) * pitch, Math.sin(radians(angle)) * pitch];
    const square = pitch * pitch;
    return {
        point: (u: number, v: number): [number, number] => [u * cos - v * sin, u * sin + v * cos],
        along: (x: number, y: number): [number, number] => [(x * cos + y * sin) / square, (y * cos - x * sin) / square]
    };
};

/**
 * A point near 0, 0 round which `tone` looks just as it does round `x`,
 * `y`: what is drawn once for a shape serves wherever the shape is moved.
 */
export const samePlace = (tone: Tone, x: number, y: number): { readonly x: number; readonly y: number } => {
    const { along, point } = latticeOf(tone);
    const [u, v] = along(x, y);
    // A hair's breadth from a whole step is that step, so a place is not told apart from itself by rounding.
    const part = (at: number): number => at - Math.floor(at + 1e-9);
    const [nearX, nearY] = point(part(u), part(v));
    return { x: nearX, y: nearY };
};

const cornersOf = ({ x, y, width, height }: Box): [number, number][] => [[x, y], [x + width, y], [x + width, y + height], [x, y + height]];

const traceTone = (tone: Tone, box: Box, window: Box, pen: PatternPen): void => {
    const { point, along } = latticeOf(tone);
    const { pitch, density } = tone;
    const corners = cornersOf(window).map(([x, y]) => along(x, y));
    const [us, vs] = [corners.map(([u]) => u), corners.map(([, v]) => v)];
    const [left, right, top, bottom] = [Math.floor(Math.min(...us)) - 1, Math.ceil(Math.max(...us)) + 1, Math.floor(Math.min(...vs)) - 1, Math.ceil(Math.max(...vs)) + 1];
    const all = (): void => pen.polygon(cornersOf(window).flat());
    const inParts = pen.inParts === true;
    /** Inks what lies between two corners of the lattice. */
    const ink = (u: number, v: number, toU: number, toV: number): void => pen.polygon([...point(u, v), ...point(toU, v), ...point(toU, toV), ...point(u, toV)]);
    if (tone.tone === 'lines') {
        const half = (density as number) / 200;
        if (half >= 0.5) return all();
        if (half > 0) for (let v = top; v <= bottom; v += 1) pen.polygon([...point(left, v - half), ...point(right, v - half), ...point(right, v + half), ...point(left, v + half)]);
        return;
    }
    // A square whose one corner is this far off may still show.
    const near = 1.5 * pitch;
    const inSight = (x: number, y: number): boolean =>
        x > window.x - near && y > window.y - near && x < window.x + window.width + near && y < window.y + window.height + near;
    /** The density at a point: the same all over, or so far along from the one to the other. */
    let densityAt = (_x: number, _y: number): number => density as number;
    if (typeof density !== 'number') {
        const way = radians(tone.toward ?? PATTERNS.gradient.toward);
        const [dx, dy] = [Math.cos(way), Math.sin(way)];
        const reach = Math.abs(box.width * dx) + Math.abs(box.height * dy) || 1;
        const [middleX, middleY] = [box.x + box.width / 2, box.y + box.height / 2];
        densityAt = (x, y) => density[0] + (density[1] - density[0]) * Math.max(0, Math.min(1, ((x - middleX) * dx + (y - middleY) * dy) / reach + 0.5));
    }
    const isDark = (u: number, v: number): boolean => densityAt(...point(u, v)) > DOTS_TOUCH;
    const even = typeof density === 'number';
    const ground = even && density > DOTS_TOUCH;
    const inBands = ground && density < 100 && inParts;
    if (ground && !inBands) all();
    for (let v = top; v <= bottom; v += 1) {
        if (inBands && (v - top) % BAND_ROWS === 0) ink(left, v - LAP_APART, right + 1, v + BAND_ROWS + LAP_APART);
        for (let u = left; u <= right; u += 1) {
            const [x, y] = point(u, v);
            if (!inSight(x, y)) continue;
            const here = densityAt(x, y);
            // A dot, unless the dark squares round it cover it.
            if (here > 0 && !(even ? here > DOTS_TOUCH : isDark(u - 0.5, v - 0.5) && isDark(u + 0.5, v - 0.5) && isDark(u - 0.5, v + 0.5) && isDark(u + 0.5, v + 0.5))) {
                pen.circle(x, y, Math.min(pitch / 2, dotRadius(here, pitch)), false);
            }
            // Between four dots, where they would run together: the square inked, but for a round hole.
            const [gapX, gapY] = point(u + 0.5, v + 0.5);
            const gap = densityAt(gapX, gapY);
            if (gap <= DOTS_TOUCH) continue;
            if (!even) {
                // Further only over a dark one: a pale one shows what it is laid over.
                const over = (du: number, dv: number): number => (inParts && isDark(u + 0.5 + du, v + 0.5 + dv) ? LAP_APART : LAP);
                ink(u - over(-1, 0), v - over(0, -1), u + 1 + over(1, 0), v + 1 + over(0, 1));
            }
            if (gap < 100) pen.circle(gapX, gapY, dotRadius(100 - gap, pitch), true);
        }
    }
};

/** Numbers from 0 up to 1 that are the same for the same seed, on every machine (mulberry32). */
const randomFrom = (seed: number): (() => number) => {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let mixed = Math.imul(state ^ (state >>> 15), state | 1);
        mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
        return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
    };
};

const traceFocus = ({ at, count, inner, vary, seed }: FocusLines, box: Box, pen: PatternPen): void => {
    const random = randomFrom(seed);
    const [x, y] = [box.x + (box.width * at[0]) / 100, box.y + (box.height * at[1]) / 100];
    // Past the farthest corner, so that no line ends in sight; further for a wide one, whose far side is straight.
    const reach = 1.03 * Math.max(...cornersOf(box).map(([cornerX, cornerY]) => Math.hypot(cornerX - x, cornerY - y))) + 1;
    for (let index = 0; index < count; index += 1) {
        // Three numbers a line whatever it is, so changing one part leaves the rest of the picture.
        const [turned, widened, shortened] = [random(), random(), random()];
        const way = ((index + (turned - 0.5) * 0.9) * 2 * Math.PI) / count;
        const half = Math.min(0.2, (Math.PI / count) * (0.2 + 0.6 * widened));
        // Clear within an ellipse, of the box's proportions.
        const clear = (inner + vary * shortened) / 200;
        const from = clear <= 0 ? 0 : 1 / Math.hypot(Math.cos(way) / (box.width * clear), Math.sin(way) / (box.height * clear));
        if (!(from < reach)) continue;
        const out = (angle: number, distance: number): [number, number] => [x + Math.cos(angle) * distance, y + Math.sin(angle) * distance];
        pen.polygon([...out(way, from), ...out(way - half, reach), ...out(way + half, reach)]);
    }
};

const traceSpeed = ({ angle, count, vary, seed }: SpeedLines, box: Box, pen: PatternPen): void => {
    const random = randomFrom(seed);
    const [dx, dy] = [Math.cos(radians(angle)), Math.sin(radians(angle))];
    const length = Math.abs(box.width * dx) + Math.abs(box.height * dy);
    const breadth = Math.abs(box.width * dy) + Math.abs(box.height * dx);
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    for (let index = 0; index < count; index += 1) {
        const [moved, widened, shortened] = [random(), random(), random()];
        const across = ((index + 0.5 + (moved - 0.5) * 0.9) / count - 0.5) * breadth;
        const half = (breadth / count) * (0.05 + 0.2 * widened);
        const put = (along: number, aside: number): [number, number] => [x + along * dx - aside * dy, y + along * dy + aside * dx];
        // As wide as it is where it starts, and to a point where it ends.
        pen.polygon([...put(-length / 2, across - half), ...put(length / 2 - (length * vary * shortened) / 100, across), ...put(-length / 2, across + half)]);
    }
};

/**
 * Draws `pattern`, as it fills `box`, with `pen`: at least what of it shows
 * in `window`, and it may run over. A tone stands on a lattice through 0, 0
 * of the page (or of the drawing), not of the box, so the dots of two boxes
 * side by side run on from one into the other.
 */
export const tracePattern = (pattern: Pattern, box: Box, window: Box, pen: PatternPen): void => {
    if ('tone' in pattern) traceTone(pattern, box, window, pen);
    else if (pattern.lines === 'focus') traceFocus(pattern, box, pen);
    else traceSpeed(pattern, box, pen);
};

/** `pattern` as the `d` of an SVG path. */
export const patternPath = (pattern: Pattern, box: Box, window: Box = box): string => {
    const parts: string[] = [];
    const short = (n: number): number => Math.round(n * 1000) / 1000;
    tracePattern(pattern, box, window, {
        polygon: (points) => {
            parts.push(`M${points.map(short).join(' ')}z`);
        },
        circle: (x, y, radius, hole) => {
            const [r, across, way] = [short(radius), short(2 * radius), hole ? 0 : 1];
            parts.push(`M${short(x - radius)} ${short(y)}a${r} ${r} 0 1 ${way} ${across} 0a${r} ${r} 0 1 ${way} ${-across} 0z`);
        }
    });
    return parts.join('');
};

/** How many dots or holes are filled at once: the time a path takes grows with the square of them. */
const DOTS_AT_ONCE = 256;

/** Fills what `context` is clipped to with `pattern`, as it fills `box`; only what shows in `window` is drawn. */
export const paintPattern = (context: CanvasRenderingContext2D, pattern: Pattern, box: Box, window: Box): void => {
    if (pattern.ground !== 'none') {
        context.fillStyle = cssColor(pattern.ground);
        context.fillRect(window.x, window.y, window.width, window.height);
    }
    context.fillStyle = cssColor(pattern.color);
    let dots = 0;
    /** Fills what is drawn so far once it is enough; never before a hole, which belongs with the polygon before it. */
    const pause = (): void => {
        if (dots < DOTS_AT_ONCE) return;
        context.fill();
        context.beginPath();
        dots = 0;
    };
    context.beginPath();
    tracePattern(pattern, box, window, {
        inParts: true,
        polygon: (points) => {
            pause();
            for (let index = 0; index < points.length; index += 2) {
                if (index === 0) context.moveTo(points[0]!, points[1]!);
                else context.lineTo(points[index]!, points[index + 1]!);
            }
            context.closePath();
        },
        circle: (x, y, radius, hole) => {
            if (!hole) pause();
            dots += 1;
            context.moveTo(x + radius, y);
            context.arc(x, y, radius, 0, Math.PI * 2, hole);
            context.closePath();
        }
    });
    context.fill();
};
