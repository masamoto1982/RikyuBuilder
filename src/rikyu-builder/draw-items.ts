// A drawing (Rikyu Builder specification, Sheet): a board whose picture is
// a List of things to draw, each a Record of one of five kinds — `rect`,
// `oval`, `path`, `text` and `use`, a symbol by its name — with `fill`, `line`, `width` and `size`, and
// one `view` that sets the drawing's own width and height. Lists given
// where a number or a colour goes draw one thing per element, so a bar
// chart is one Record, not a loop; nested Lists are drawn flat, and NIL
// draws nothing, so a part of a drawing can be left out by a formula. A
// fill is a colour or a pattern (tones.ts), which is drawn in the box's own
// pixels whatever the view, as a line's width is.

import type { GuestValue } from './guest-language';
import { colourOf, COLOUR_NAMES, cssColor, TEXT_SIZE_PX, type CardColor, type TextSize } from './card-model';
import { numberOf } from './effects';
import { field, readEye, type EyeGiven } from './drawing-eye';
import { artHasPatterns, paintSymbol, type PictureOf, type SymbolArt } from './symbol-art';

/** The symbol of a name: its picture, null while nothing is in it, or why there is none. */
export type SymbolOf = (name: string) => SymbolArt | null | { readonly problem: string };
const NO_SYMBOLS: SymbolOf = (name) => ({ problem: `there is no symbol '${name}'` });
import { isPattern, paintPattern, readPattern, type Box, type Pattern } from './tones';

/** Which side of its point a text stands on: `center` (the default) has the point at its middle, `left` at its start, `right` at its end. */
export type TextAlign = 'left' | 'center' | 'right';
const ALIGNS: readonly TextAlign[] = ['left', 'center', 'right'];

/** One thing drawn, in the drawing's own units (`view`), its colours already read. */
export type DrawItem = (
    | { readonly kind: 'rect' | 'oval'; readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly fill: string | Pattern | null; readonly line: string | null; readonly width: number }
    | { readonly kind: 'path'; readonly points: readonly number[]; readonly fill: string | Pattern | null; readonly line: string | null; readonly width: number }
    | { readonly kind: 'text'; readonly text: string; readonly x: number; readonly y: number; readonly color: string; readonly size: number; readonly align: TextAlign }
    /** A symbol, its base point at (`x`, `y`), `size` high (its own height without one), flipped left to right, then turned clockwise by degrees; one standing on the ground (`ground`) has there how high its base point is off it, and is laid in the picture, as large as it is seen, by the eye (`seenDrawing`). */
    | { readonly kind: 'use'; readonly art: SymbolArt; readonly x: number; readonly y: number; readonly size: number; readonly turn: number; readonly flip: boolean; readonly ground?: number }
) & {
    /** The box `[ x y width height ]` outside which nothing of it is drawn, if it is given one. */
    readonly clip?: readonly [number, number, number, number];
};

export interface Drawing {
    readonly items: readonly DrawItem[];
    /** The drawing's own width and height, stretched to fill the shape's box; the box's own pixels when none is given. */
    readonly view: readonly [number, number] | null;
    /** The eye that sees what stands on the ground; none where the drawing has none. */
    readonly eye?: EyeGiven;
    /** Why an item could not be drawn, by its place among the items (counted from 1). */
    readonly problems: readonly string[];
}

const KINDS = ['rect', 'oval', 'path', 'text', 'use'] as const;
/** Every key an item is read by; any other is said, and the rest drawn. */
const KEYS: readonly string[] = [...KINDS, 'view', 'eye', 'at', 'fill', 'line', 'width', 'size', 'align', 'clip', 'turn', 'flip', 'across'];

/** Whether `value` is a Record that draws something, or sets the view or the eye. */
const isItem = (value: GuestValue): boolean =>
    value.t === 'record' && (KINDS.some((kind) => field(value, kind) !== undefined) || field(value, 'view') !== undefined || field(value, 'eye') !== undefined);

/**
 * `value` as a drawing: a Record that draws, or a List (Lists inside it
 * drawn flat) whose every element is such a Record or NIL. Anything else is
 * not a drawing (null), and is written as any value is. What a `use` names
 * is found by `symbolOf`: the formula gives the name alone, so a symbol
 * changed is drawn again without working any formula out.
 */
export const readDrawing = (value: GuestValue, show: (value: GuestValue) => string, symbolOf: SymbolOf = NO_SYMBOLS): Drawing | null => {
    const flat: GuestValue[] = [];
    const gather = (each: GuestValue): boolean => {
        if (each.t === 'nil') return true;
        if (each.t === 'list') return each.items.every(gather);
        if (!isItem(each)) return false;
        flat.push(each);
        return true;
    };
    if (value.t !== 'list' && value.t !== 'record') return null;
    if (!gather(value) || flat.length === 0) return null;
    const items: DrawItem[] = [];
    const problems: string[] = [];
    let view: [number, number] | null = null;
    let eye: EyeGiven | undefined;
    let told = false;
    const grounded: number[] = [];
    flat.forEach((each, index) => {
        const unknown = each.t === 'record'
            ? each.entries.flatMap(([name]) => (name.t === 'str' && KEYS.includes(name.v.toLowerCase()) ? [] : [name.t === 'str' ? name.v : show(name)]))
            : [];
        if (unknown.length > 0) {
            problems.push(`Item ${index + 1}: ${unknown.join(', ')} ${unknown.length === 1 ? 'is not a key' : 'are not keys'} a drawing reads; it reads ${KEYS.join(', ')}`);
        }
        const looking = field(each, 'eye');
        const given = looking === undefined ? undefined : readEye(looking, show);
        told ||= looking !== undefined;
        if (given && 'problem' in given) problems.push(`Item ${index + 1}: ${given.problem}`);
        else eye = given ?? eye;
        const before = items.length;
        const problem = readItem(each, show, items, (seen) => (view = seen), symbolOf);
        if (problem) problems.push(`Item ${index + 1}: ${problem}`);
        if (items.slice(before).some((item) => item.kind === 'use' && item.ground !== undefined)) grounded.push(index);
    });
    // The eye may be told after what it sees.
    if (!told) {
        for (const index of grounded) problems.push(`Item ${index + 1}: at: [ x y z ] stands on the ground, which only an eye sees: give the drawing eye: { at: [ x y z ] }`);
    }
    return { items, view, problems, ...(eye ? { eye } : {}) };
};

/** How high `art` is drawn to be `size` high, or `across` wide before it is turned; given both, as large as fits in both; given neither, its own height. */
const heightWithin = (art: SymbolArt, size: number | null, across: number | null): number => {
    if (across === null) return size ?? art.ink.height;
    const wide = (across * art.ink.height) / art.ink.width;
    return size === null ? wide : Math.min(size, wide);
};

/** One value or, given a List, one per element: what a place in an item holds, broadcast. */
type Spread = { readonly one: GuestValue } | { readonly many: readonly GuestValue[] };
const spread = (value: GuestValue): Spread => (value.t === 'list' ? { many: value.items } : { one: value });
const at = (place: Spread, index: number): GuestValue => ('one' in place ? place.one : place.many[index]!);

/**
 * Reads `item` into `into`, one thing per element where Lists are given
 * (every List given the same length, a single value standing for all);
 * the problem that keeps it from being drawn, if any.
 */
const readItem = (item: GuestValue, show: (value: GuestValue) => string, into: DrawItem[], setView: (view: [number, number]) => void, symbolOf: SymbolOf): string | null => {
    const view = field(item, 'view');
    if (view !== undefined) {
        const size = view.t === 'list' && view.items.length === 2 ? view.items.map(numberOf) : null;
        if (!size || size.some((n) => n === null || n <= 0)) return 'view is [ width height ], two numbers above 0';
        setView([size[0]!, size[1]!]);
    }
    if (!KINDS.some((kind) => field(item, kind) !== undefined)) return null;
    const kind = KINDS.find((each) => field(item, each) !== undefined)!;
    const body = field(item, kind)!;
    const places: Spread[] = [];
    /** The List written in `[ ]` that holds each place, so a name left there as a Symbol is shown in it. */
    const holders: (GuestValue | undefined)[] = [];
    const style = { fill: field(item, 'fill'), line: field(item, 'line'), width: field(item, 'width'), size: field(item, 'size'), align: field(item, 'align'), at: field(item, 'at') };
    const add = (value: GuestValue | undefined, holder?: GuestValue): number => {
        if (value === undefined) return -1;
        places.push(spread(value));
        holders.push(holder ?? (value.t === 'list' ? value : undefined));
        return places.length - 1;
    };
    // A name written inside [ ] is a Symbol, data, in Ajisai: said with how to write it so its value is used (S-07).
    const symbolHint = (name: string, holder: GuestValue | undefined): string => {
        const written = holder?.t === 'list' ? holder.items.map((each) => (each.t === 'sym' ? each.v : show(each))).join(' ') : name;
        return `${name} is a name inside [ ]; write { ${written} } to use its value`;
    };
    // Where the thing is: four numbers for a rect or an oval, the text or the symbol's name and its point for a text or a use.
    let coordinates: number[] = [];
    let namePlace = -1;
    if (kind === 'rect' || kind === 'oval') {
        if (body.t !== 'list' || body.items.length !== 4) return `${kind} is [ x y width height ]`;
        coordinates = body.items.map((each) => add(each, body));
    } else if (kind === 'text' || kind === 'use') {
        namePlace = add(body);
        if (style.at === undefined) return `${kind} needs at: [ x y ]`;
        if (style.at.t !== 'list' || !(style.at.items.length === 2 || (kind === 'use' && style.at.items.length === 3))) return kind === 'use' ? 'at is [ x y ], or [ x y z ] on the ground an eye sees' : 'at is [ x y ]';
        const at = style.at;
        coordinates = at.items.map((each) => add(each, at));
    } else {
        if (body.t !== 'list') return 'path is [ x1 y1 x2 y2 … ], or [ xs ys ], two Lists';
    }
    const clipGiven = field(item, 'clip');
    let clip: [number, number, number, number] | undefined;
    if (clipGiven !== undefined && clipGiven.t !== 'nil') {
        const box = clipGiven.t === 'list' && clipGiven.items.length === 4 ? clipGiven.items.map(numberOf) : null;
        const named = clipGiven.t === 'list' ? clipGiven.items.find((each) => each.t === 'sym') : undefined;
        if (named?.t === 'sym') return symbolHint(named.v, clipGiven);
        if (!box || box.some((n) => n === null) || box[2]! < 0 || box[3]! < 0) return 'clip is [ x y width height ], four numbers, the width and height not below 0';
        clip = box as [number, number, number, number];
    }
    const clipped = <T extends DrawItem>(drawn: T): T => (clip ? { ...drawn, clip } : drawn);
    const fillPlace = add(style.fill);
    const linePlace = add(style.line);
    const widthPlace = add(style.width);
    const sizePlace = add(style.size);
    const alignPlace = add(style.align);
    const acrossPlace = kind === 'use' ? add(field(item, 'across')) : -1;
    const turnPlace = kind === 'use' ? add(field(item, 'turn')) : -1;
    const flipPlace = kind === 'use' ? add(field(item, 'flip')) : -1;
    const lengths = new Set(places.flatMap((place) => ('many' in place ? [place.many.length] : [])));
    if (lengths.size > 1) return `the Lists it is given are of different lengths (${[...lengths].join(', ')})`;
    const count = lengths.size === 0 ? 1 : [...lengths][0]!;
    const number = (place: number, index: number, name: string): number => {
        const value = at(places[place]!, index);
        if (value.t === 'sym') throw new Error(symbolHint(value.v, holders[place]));
        const n = numberOf(value);
        if (n === null) throw new Error(`${name} must be a number`);
        return n;
    };
    const colour = (place: number, index: number, name: string): string | null => {
        if (place < 0) return null;
        const value = at(places[place]!, index);
        if (value.t === 'nil') return null;
        if (value.t === 'sym') throw new Error(symbolHint(value.v, holders[place]));
        const read = colourOf(value);
        if (read === null) throw new Error(`${name} is not a colour: ${show(value)}; ${COLOUR_NAMES}`);
        return read === 'none' ? null : cssColor(read as CardColor);
    };
    const filling = (index: number): string | Pattern | null => {
        const value = fillPlace < 0 ? null : at(places[fillPlace]!, index);
        if (value?.t !== 'record') return colour(fillPlace, index, 'fill');
        const pattern = readPattern(value);
        if ('problem' in pattern) throw new Error(`fill: ${pattern.problem}`);
        return pattern;
    };
    try {
        if (kind === 'path') {
            if (body.t !== 'list') return null;
            const named = body.items.flatMap((each) => (each.t === 'list' ? each.items : [each])).find((each) => each.t === 'sym');
            if (named?.t === 'sym') return symbolHint(named.v, body);
            const points = pathPoints(body, show);
            if (typeof points === 'string') return points;
            const fill = filling(0);
            const line = colour(linePlace, 0, 'line');
            into.push(clipped({ kind, points, fill, line: line ?? (fill ? null : '#1f1f1f'), width: widthPlace < 0 ? 1 : number(widthPlace, 0, 'width') }));
            return null;
        }
        const drawn: DrawItem[] = [];
        for (let index = 0; index < count; index += 1) {
            if (kind === 'use') {
                const name = at(places[namePlace]!, index);
                if (name.t === 'nil') continue;
                if (name.t !== 'str') throw new Error(`use is a symbol's name in quotes, not ${show(name)}`);
                const flip = flipPlace < 0 ? null : at(places[flipPlace]!, index);
                if (flip && flip.t !== 'bool' && flip.t !== 'nil') throw new Error(`flip is TRUE or FALSE, not ${show(flip)}`);
                const size = sizePlace < 0 ? null : number(sizePlace, index, 'size');
                if (size !== null && size < 0) throw new Error('size is how high the symbol is drawn, not below 0');
                const across = acrossPlace < 0 ? null : number(acrossPlace, index, 'across');
                if (across !== null && across < 0) throw new Error('across is how wide the symbol is drawn, not below 0');
                const art = symbolOf(name.v);
                if (art && 'problem' in art) throw new Error(art.problem);
                const [x, y] = [number(coordinates[0]!, index, 'x'), number(coordinates[1]!, index, 'y')];
                const turn = turnPlace < 0 ? 0 : number(turnPlace, index, 'turn');
                if (art) drawn.push(clipped({ kind, art, x, y, size: heightWithin(art, size, across), turn, flip: flip?.t === 'bool' && flip.v, ...(coordinates[2] === undefined ? {} : { ground: number(coordinates[2], index, 'z') }) }));
                continue;
            }
            if (kind === 'text') {
                const text = at(places[namePlace]!, index);
                if (text.t === 'nil') continue;
                const size = sizePlace < 0 ? 1 : number(sizePlace, index, 'size');
                if (![1, 2, 3, 4].includes(size)) throw new Error('size is 1 to 4');
                const alignGiven = alignPlace < 0 ? null : at(places[alignPlace]!, index);
                const align = alignGiven === null || alignGiven.t === 'nil' ? 'center' : ALIGNS.find((each) => alignGiven.t === 'str' && alignGiven.v.toLowerCase() === each);
                if (!align) throw new Error(`align is 'left', 'center' or 'right', not ${show(alignGiven!)}`);
                drawn.push(clipped({
                    kind, text: text.t === 'str' ? text.v : show(text),
                    x: number(coordinates[0]!, index, 'x'), y: number(coordinates[1]!, index, 'y'),
                    color: colour(fillPlace, index, 'fill') ?? '#1f1f1f', size: TEXT_SIZE_PX[size as TextSize], align
                }));
                continue;
            }
            const [x, y, w, h] = coordinates.map((place, part) => number(place, index, ['x', 'y', 'width', 'height'][part]!));
            const fill = filling(index);
            const line = colour(linePlace, index, 'line');
            drawn.push(clipped({ kind, x: x!, y: y!, w: w!, h: h!, fill, line: line ?? (fill ? null : '#1f1f1f'), width: widthPlace < 0 ? 1 : number(widthPlace, index, 'width') }));
        }
        into.push(...drawn);
        return null;
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
};

/**
 * A path's points as x, y, x, y…: written so, or as two Lists of the same
 * length, the xs and the ys. A point with NIL in it is a gap (V-08): the line
 * stops there and starts again at the next point, as a chart line stops
 * where a value is missing; the gap is kept as NaN, NaN. Anything else that
 * is not a number is said, by the point it stands in.
 */
const pathPoints = (body: GuestValue & { t: 'list' }, show: (value: GuestValue) => string): number[] | string => {
    const [xs, ys] = body.items;
    const pairs: [GuestValue, GuestValue][] = [];
    if (body.items.length === 2 && xs?.t === 'list' && ys?.t === 'list') {
        if (xs.items.length !== ys.items.length) return `path is [ xs ys ], two Lists of the same length, not ${xs.items.length} xs and ${ys.items.length} ys`;
        xs.items.forEach((x, index) => pairs.push([x, ys.items[index]!]));
    } else {
        if (body.items.length % 2 !== 0) return `path is [ x1 y1 x2 y2 … ], an even count of numbers, or [ xs ys ], two Lists; it has ${body.items.length}`;
        for (let index = 0; index < body.items.length; index += 2) pairs.push([body.items[index]!, body.items[index + 1]!]);
    }
    const points: number[] = [];
    for (const [index, [x, y]] of pairs.entries()) {
        if (x.t === 'nil' || y.t === 'nil') {
            points.push(NaN, NaN);
            continue;
        }
        const read = [numberOf(x), numberOf(y)];
        const wrong = read[0] === null ? x : read[1] === null ? y : null;
        if (wrong) return `path's point ${index + 1} has ${show(wrong)}, which is not a number (NIL leaves a gap in the line)`;
        points.push(read[0]!, read[1]!);
    }
    return points;
};

/**
 * The point `x`, `y` pixels from the top-left of a box `width` by `height`
 * in the drawing's units (`view`, or the box's own pixels), each rounded to
 * a hundredth, as exact numbers: what a click on a drawing makes its value.
 */
export const drawingPoint = (x: number, y: number, width: number, height: number, view: readonly [number, number] | null): GuestValue => {
    const across = view ? (x * view[0]) / width : x;
    const down = view ? (y * view[1]) / height : y;
    const exact = (n: number): GuestValue => {
        let top = Math.round(n * 100);
        let bottom = 100;
        const gcd = (a: number, b: number): number => (b === 0 ? Math.abs(a) : gcd(b, a % b));
        const common = gcd(top, bottom) || 1;
        top /= common;
        bottom /= common;
        return { t: 'num', n: String(top), d: String(bottom) };
    };
    return { t: 'list', items: [exact(across), exact(down)] };
};

/** Draws `drawing` on `context`, a canvas `width` by `height` CSS pixels, its view stretched to fill it; the pictures in its symbols are `pictureOf`'s. */
export const paintDrawing = (context: CanvasRenderingContext2D, drawing: Drawing, width: number, height: number, pictureOf: PictureOf = () => null): void => {
    const [sx, sy] = drawing.view ? [width / drawing.view[0], height / drawing.view[1]] : [1, 1];
    for (const item of drawing.items) {
        context.save();
        if (item.clip) {
            const [x, y, w, h] = item.clip;
            context.beginPath();
            context.rect(x * sx, y * sy, w * sx, h * sy);
            context.clip();
        }
        const scale = Math.min(sx, sy);
        if (item.kind === 'use') {
            // A symbol keeps its proportions, as a text's letters do, however the view is stretched.
            paintSymbol(context, item.art, { x: item.x * sx, y: item.y * sy, anchor: item.art.base, scale: (item.size * scale) / item.art.ink.height, turn: item.turn, flip: item.flip }, pictureOf);
        } else paintItem(context, item, sx, sy, scale, { x: 0, y: 0, width, height });
        context.restore();
    }
};

/** Draws one item, its units scaled by `sx` and `sy`, and a text's letters by `textScale`, the smaller of the two, so they keep their shape (V-09). */
const paintItem = (context: CanvasRenderingContext2D, item: Exclude<DrawItem, { kind: 'use' }>, sx: number, sy: number, textScale: number, window: Box): void => {
    if (item.kind === 'text') {
        context.fillStyle = item.color;
        context.font = `${item.size * textScale}px ui-monospace, SFMono-Regular, Menlo, monospace`;
        context.textAlign = item.align;
        context.textBaseline = 'middle';
        context.fillText(item.text, item.x * sx, item.y * sy);
        return;
    }
    outlineItem(context, item, sx, sy);
    if (isPattern(item.fill)) {
        context.save();
        context.clip();
        paintPattern(context, item.fill, boxOf(item, sx, sy), window);
        context.restore();
        // The pattern was a path of its own.
        outlineItem(context, item, sx, sy);
    } else if (item.fill) {
        context.fillStyle = item.fill;
        context.fill();
    }
    if (item.line && item.width > 0) {
        context.strokeStyle = item.line;
        context.lineWidth = item.width;
        context.lineJoin = 'round';
        context.stroke();
    }
};

type Figure = Exclude<DrawItem, { kind: 'text' | 'use' }>;

/** The box a figure fills, in pixels. */
const boxOf = (item: Figure, sx: number, sy: number): Box => {
    const [xs, ys] = item.kind === 'path'
        ? [0, 1].map((odd) => item.points.filter((each, index) => index % 2 === odd && !Number.isNaN(each)))
        : [[item.x, item.x + item.w], [item.y, item.y + item.h]];
    const least = (all: readonly number[]): number => all.reduce((a, b) => Math.min(a, b), Infinity);
    const greatest = (all: readonly number[]): number => all.reduce((a, b) => Math.max(a, b), -Infinity);
    if (xs!.length === 0) return { x: 0, y: 0, width: 0, height: 0 };
    const [x, y] = [least(xs!) * sx, least(ys!) * sy];
    return { x, y, width: greatest(xs!) * sx - x, height: greatest(ys!) * sy - y };
};

/** Whether any of `drawing`, or of a symbol it uses, is filled with a pattern, whose fine dots and lines want drawing as large as they are shown. */
export const hasPatterns = (drawing: Drawing): boolean => drawing.items.some((item) => (item.kind === 'use' ? artHasPatterns(item.art) : item.kind !== 'text' && isPattern(item.fill)));

/** Makes the outline of a figure the path of `context`. */
const outlineItem = (context: CanvasRenderingContext2D, item: Figure, sx: number, sy: number): void => {
    context.beginPath();
    if (item.kind === 'rect') context.rect(item.x * sx, item.y * sy, item.w * sx, item.h * sy);
    else if (item.kind === 'oval') context.ellipse((item.x + item.w / 2) * sx, (item.y + item.h / 2) * sy, Math.abs(item.w * sx) / 2, Math.abs(item.h * sy) / 2, 0, 0, Math.PI * 2);
    else if (item.kind === 'path') {
        let starting = true;
        for (let index = 0; index + 1 < item.points.length; index += 2) {
            const x = item.points[index]! * sx;
            const y = item.points[index + 1]! * sy;
            if (Number.isNaN(x)) {
                if (!starting && item.fill) context.closePath();
                starting = true;
            } else if (starting) {
                context.moveTo(x, y);
                starting = false;
            } else context.lineTo(x, y);
        }
        if (item.fill && !starting) context.closePath();
    }
};
