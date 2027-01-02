// The eye of a drawing (SPECIFICATION.md, Sheet): what a formula says of it,
// read; and what stands on the ground, each at its `at: [ x y z ]`, laid in
// the picture as the eye sees it, the further off behind. The eye may be
// taken from the vanishing points of the shape the drawing is in, which is
// done as it is drawn: they moved, the picture is another with no formula
// worked out again. The sums are eye.ts's.

import type { GuestValue } from './guest-language';
import type { Rect } from './card-model';
import type { Drawing, DrawItem } from './draw-items';
import { numberOf } from './effects';
import { focalOf, lookingOf, seenFrom, USUAL_WIDE, type Eye, type Looking, type Place } from './eye';
import { hasEdges, type Perspective } from './perspective';
import { spotBox } from './symbol-art';

/** The value of the entry `key` of a Record, ignoring case. */
export const field = (value: GuestValue, key: string): GuestValue | undefined =>
    value.t === 'record' ? value.entries.find(([name]) => name.t === 'str' && name.v.toLowerCase() === key)?.[1] : undefined;

/** An eye as a formula gives it, in the drawing's units and degrees. */
export interface EyeGiven {
    /** Where it is; taken from a perspective, it may be left out. */
    readonly at?: Place;
    readonly turn: number;
    readonly wide: number;
    /** How far down the picture the horizon is; its middle where not told. */
    readonly horizon?: number;
    /** Whether it looks as the vanishing points round the drawing have it. */
    readonly perspective: boolean;
}

const KEYS: readonly string[] = ['at', 'turn', 'wide', 'horizon', 'perspective'];

/** `value` as an eye, or what is wrong with it. */
export const readEye = (value: GuestValue, show: (value: GuestValue) => string): EyeGiven | { readonly problem: string } => {
    if (value.t !== 'record') return { problem: 'eye is a Record such as { at: [ x y z ] }' };
    const unknown = value.entries.flatMap(([name]) => (name.t === 'str' && KEYS.includes(name.v.toLowerCase()) ? [] : [name.t === 'str' ? name.v : show(name)]));
    if (unknown.length > 0) return { problem: `${unknown.join(', ')} ${unknown.length === 1 ? 'is not a key' : 'are not keys'} an eye reads; it reads ${KEYS.join(', ')}` };
    const perspective = field(value, 'perspective');
    if (perspective && perspective.t !== 'bool' && perspective.t !== 'nil') return { problem: `an eye's perspective is TRUE or FALSE, not ${show(perspective)}` };
    const from = perspective?.t === 'bool' && perspective.v;
    const at = field(value, 'at');
    const place = at?.t === 'list' && at.items.length === 3 ? at.items.map(numberOf) : null;
    if (at ? !place || place.some((each) => each === null) : !from) return { problem: 'an eye needs at: [ x y z ], three numbers: across, into the distance, and up from the ground' };
    const numbers: Record<string, number> = {};
    for (const key of ['turn', 'wide', 'horizon']) {
        const given = field(value, key);
        if (given === undefined) continue;
        const read = numberOf(given);
        if (read === null) return { problem: `an eye's ${key} is a number, not ${show(given)}` };
        numbers[key] = read;
    }
    const { turn = 0, wide = USUAL_WIDE, horizon } = numbers;
    if (wide <= 0 || wide >= 180) return { problem: 'an eye\'s wide is more than 0 and less than 180 degrees' };
    return { ...(place ? { at: place as unknown as Place } : {}), turn, wide, ...(horizon === undefined ? {} : { horizon }), perspective: from };
};

/** The perspective a drawing is in, as it lies on the page, and the drawing's own box there. */
export interface Scene {
    readonly perspective: Perspective | undefined;
    readonly box: Rect;
}

/** How the vanishing points of `scene` have an eye look, in the units of a drawing `width` by `height`, or why they do not. */
const lookingIn = ({ perspective, box }: Scene, width: number, height: number): Looking | string => {
    if (!perspective) return 'the drawing is in no shape with vanishing points';
    if (hasEdges(perspective)) return 'two edge lines give no eye: give the shape 1, 2 or 3 vanishing points';
    const looking = lookingOf(perspective.points, perspective.tilt ?? 0, [box.x + box.width / 2, box.y + box.height / 2], box.width);
    if (!looking) return 'its first two vanishing points lie to one side of its middle, where no eye sees them both';
    const [across, down] = [width / box.width, height / box.height];
    return { ...looking, focal: looking.focal * across, middle: [(looking.middle[0] - box.x) * across, (looking.middle[1] - box.y) * down] };
};

/** What is drawn more than this many times as large as the picture is too near to be seen. */
const TOO_NEAR = 20;

/**
 * `drawing` as its eye sees it in `scene`: each thing standing on the ground
 * at its place in the picture and as large as it is there, those that follow
 * one another the furthest first, and those behind the eye, too near it or
 * out of the picture left out. All else is as it was.
 */
export const seenDrawing = (drawing: Drawing, scene: Scene): Drawing => {
    const grounded = (item: DrawItem): boolean => item.kind === 'use' && item.ground !== undefined;
    const { eye: given } = drawing;
    if (!given) return drawing.items.some(grounded) ? { ...drawing, items: drawing.items.filter((item) => !grounded(item)) } : drawing;
    const [width, height] = drawing.view ?? [scene.box.width, scene.box.height];
    const found = given.perspective ? lookingIn(scene, width, height) : null;
    const looking: Looking = found !== null && typeof found !== 'string' ? found
        : { turn: given.turn, focal: focalOf(width, given.wide), middle: [width / 2, given.horizon ?? height / 2], lean: 0 };
    // Told of no place, it stands where what is in the middle of the picture's foot is seen its own size.
    const eye: Eye = { ...looking, at: given.at ?? standingBack(looking, height) };
    const items: DrawItem[] = [];
    let run: { readonly item: DrawItem; readonly deep: number }[] = [];
    const endRun = (): void => {
        items.push(...run.sort((a, b) => b.deep - a.deep).map(({ item }) => item));
        run = [];
    };
    for (const item of drawing.items) {
        if (item.kind !== 'use' || item.ground === undefined) {
            endRun();
            items.push(item);
            continue;
        }
        const seen = seenFrom(eye, [item.x, item.y, item.ground]);
        if (!seen) continue;
        const { ground: _ground, ...rest } = item;
        const { art } = item;
        const laid = { ...rest, x: seen.spot[0], y: seen.spot[1], size: item.size * seen.scale };
        const box = spotBox(art, { x: laid.x, y: laid.y, anchor: art.base, scale: laid.size / art.ink.height, turn: laid.turn, flip: laid.flip });
        if (Math.max(box.width, box.height) > TOO_NEAR * Math.max(width, height)) continue;
        if (box.x >= width || box.y >= height || box.x + box.width <= 0 || box.y + box.height <= 0) continue;
        run.push({ item: laid, deep: seen.deep });
    }
    endRun();
    return { ...drawing, items, ...(typeof found === 'string' ? { problems: [...drawing.problems, `eye: ${found}; it looks as it would without perspective`] } : {}) };
};

/** Where an eye looking so stands, told of no place, over a picture `height` high: the middle of the picture's foot is then the ground at [ 0 0 0 ], seen its own size. */
const standingBack = ({ turn, focal, middle }: Looking, height: number): Place => {
    const angle = (turn * Math.PI) / 180;
    return [-focal * Math.sin(angle), -focal * Math.cos(angle), height - middle[1]];
};
