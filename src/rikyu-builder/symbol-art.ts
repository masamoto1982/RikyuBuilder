// A symbol's picture (SPECIFICATION.md, Sheet): a symbol's shapes as what is
// painted of them, and that picture painted on a canvas at any size, turned
// and flipped. A symbol placed on a sheet and one a drawing's `use` names are
// both painted here, so the two never differ. Where a placed one's box lies
// for its size and turn is worked out here too. No DOM but the canvas painted
// on: every rule is tested on its own.

import {
    cardRect, cssColor, enclosingRect, lineDashes, SQUARE, TEXT_LINE_PX, TEXT_SIZE_PX,
    type Card, type CardAlign, type CardFont, type CardImage, type PlacedSymbol, type Rect
} from './card-model';
import { isPattern, LIMITS, paintPattern, type CardFill, type Pattern } from './tones';
import { seenLine } from './smooth-line';
import { formRings, lineWithHeads, placeOfText, toPixels, type Point, type Ring, type Turn } from './drawing';

/** One thing painted of a symbol, in pixels of the page its shapes lie on; `clip` is the box of what the shape is inside, outside which it is not seen. */
export type Mark = { readonly clip?: Rect } & (
    | { readonly kind: 'outline'; readonly rings: readonly Ring[]; readonly fill: CardFill | null; readonly image?: CardImage; readonly box: Rect; readonly line: string | null; readonly width: number; readonly dashes: readonly number[] }
    | { readonly kind: 'line'; readonly points: readonly Point[]; readonly heads: readonly Ring[]; readonly line: string; readonly width: number; readonly dashes: readonly number[] }
    | { readonly kind: 'text'; readonly text: string; readonly box: Rect; readonly align: CardAlign; readonly color: string; readonly size: number; readonly leading: number; readonly font: CardFont }
);

export interface SymbolArt {
    readonly marks: readonly Mark[];
    /** The box on the grid that holds its shapes: a placed one's box is this, scaled and turned. */
    readonly box: Rect;
    /** What is seen of it, edge to edge: its height is the `size` a drawing's `use` gives. */
    readonly ink: Rect;
    /** Its base point, on the page its shapes lie on. */
    readonly base: Point;
    /** How far its lines reach past `box`, at the most. */
    readonly edge: number;
}

const around = (points: readonly Point[], room = 0): Rect => {
    const xs = points.map(([x]) => x);
    const ys = points.map(([, y]) => y);
    const [left, top] = [Math.min(...xs) - room, Math.min(...ys) - room];
    return { x: left, y: top, width: Math.max(...xs) + room - left, height: Math.max(...ys) + room - top };
};
const cornersOf = ({ x, y, width, height }: Rect): Point[] => [[x, y], [x + width, y], [x + width, y + height], [x, y + height]];
const within = (rect: Rect, clip: Rect | undefined): Rect => {
    if (!clip) return rect;
    const [left, top] = [Math.max(rect.x, clip.x), Math.max(rect.y, clip.y)];
    return {
        x: left, y: top,
        width: Math.max(0, Math.min(rect.x + rect.width, clip.x + clip.width) - left),
        height: Math.max(0, Math.min(rect.y + rect.height, clip.y + clip.height) - top)
    };
};

/** The characters a shape of a symbol shows: its text, as its cell writes it. */
const textOf = (card: Card): string => (card.cell?.kind === 'text' ? card.cell.text.trim() : card.cell?.kind === 'string' ? card.cell.text : '');

/** What is painted of `card`, one of `cards`, back to front. */
const marksOf = (card: Card, cards: readonly Card[]): Mark[] => {
    const box = cardRect(card);
    const clip = enclosingRect(card, cards) ?? undefined;
    const { style } = card;
    const line = style.line === 'none' || style.lineWidth === 0 ? null : cssColor(style.line);
    const dashes = (lineDashes(style.lineStyle, style.lineWidth) ?? '').split(/[ ,]+/u).filter(Boolean).map(Number);
    const marks: Mark[] = [];
    const add = (mark: Mark): void => void marks.push(clip ? { ...mark, clip } : mark);
    if (card.line) {
        if (!line) return [];
        const { run, heads } = lineWithHeads(seenLine(card).map(([x, y]) => [box.x + x, box.y + y] as const), card.line.arrows, Math.max(1, style.lineWidth));
        add({ kind: 'line', points: run, heads, line, width: style.lineWidth, dashes });
        return marks;
    }
    const fill = style.fill === 'none' ? null : style.fill;
    if (fill || line || card.image) {
        add({ kind: 'outline', rings: toPixels(formRings(card), box), fill, line, width: line ? style.lineWidth : 0, dashes, box, ...(card.image ? { image: card.image } : {}) });
    }
    const text = textOf(card);
    if (text.trim() !== '') {
        // The room a shape's text has on the sheet: 8 pixels from each edge, less over and under it in a low shape.
        const place = placeOfText(card);
        const leading = TEXT_LINE_PX[style.textSize];
        const down = Math.min(SQUARE, Math.max(0, (box.height - leading) / 2));
        add({
            kind: 'text', text, align: card.align, color: cssColor(style.textColor), size: TEXT_SIZE_PX[style.textSize], leading, font: style.font,
            box: {
                x: box.x + place.left * box.width + SQUARE, y: box.y + place.top * box.height + down,
                width: Math.max(1, place.width * box.width - 2 * SQUARE), height: Math.max(1, place.height * box.height - 2 * down)
            }
        });
    }
    return marks;
};

/** What is seen of `mark`, edge to edge. */
const inkOf = (mark: Mark): Rect => {
    if (mark.kind === 'text') return within(mark.box, mark.clip);
    const points = mark.kind === 'line' ? [...mark.points, ...mark.heads.flat()] : mark.rings.flat();
    return within(around(points, mark.width / 2), mark.clip);
};

/** The picture of a symbol of `cards`, its base point at `base`, fractions of what is seen of it; null where nothing is. */
export const artOf = (cards: readonly Card[], base: readonly [number, number]): SymbolArt | null => {
    const marks = cards.flatMap((card) => marksOf(card, cards));
    const seen = marks.map(inkOf).filter(({ width, height }) => width > 0 && height > 0);
    if (seen.length === 0) return null;
    const ink = around(seen.flatMap(cornersOf));
    return {
        marks,
        box: around(cards.filter((card) => card.parent === undefined).flatMap((card) => cornersOf(cardRect(card)))),
        ink,
        base: [ink.x + base[0] * ink.width, ink.y + base[1] * ink.height],
        edge: Math.max(...marks.map((mark) => (mark.kind === 'text' ? 0 : mark.width / 2)))
    };
};

/** Whether anything in `art` is filled with a pattern, whose fine dots and lines want drawing as large as they are shown. */
export const artHasPatterns = (art: SymbolArt): boolean => art.marks.some((mark) => mark.kind === 'outline' && isPattern(mark.fill));

// ── Where a symbol placed lies ──────────────────────────────────────────────

/** The turn `placed` has once `turn` is done to it too: a flip across the upright middle turns the other way round, one across the level middle is that and half a turn. */
export const turnedSymbol = (placed: PlacedSymbol, turn: Turn): PlacedSymbol => {
    const whole = (degrees: number): number => Math.round((((degrees % 360) + 360) % 360) * 1e4) / 1e4 % 360;
    if ('degrees' in turn) return { ...placed, turn: whole(placed.turn + turn.degrees) };
    return { ...placed, flip: !placed.flip, turn: whole((turn.flip === 'horizontal' ? 0 : 180) - placed.turn) };
};

/** `point`, from the middle of a symbol's box, flipped, turned and scaled as it is placed. */
const placedPoint = ([x, y]: Point, { turn, flip }: Omit<PlacedSymbol, 'name'>, scale: number): Point => {
    const quarter = turn % 90 === 0;
    const radians = (turn * Math.PI) / 180;
    const [cos, sin] = [Math.cos(radians), Math.sin(radians)].map((n) => (quarter ? Math.round(n) : n)) as [number, number];
    const across = (flip ? -x : x) * scale;
    const down = y * scale;
    return [across * cos - down * sin, across * sin + down * cos];
};

const middleOf = ({ x, y, width, height }: Rect): Point => [x + width / 2, y + height / 2];

/** The width and height of the upright box that holds a symbol's own, turned, at its own size. */
const turnedSize = (art: SymbolArt, placed: PlacedSymbol): { width: number; height: number } =>
    around(cornersOf({ x: -art.box.width / 2, y: -art.box.height / 2, width: art.box.width, height: art.box.height }).map((corner) => placedPoint(corner, placed, 1)));

/** How many times its own size a symbol is drawn in a box `width` by `height`: whole in it, in its own proportions; or, standing, as large as it says. */
export const symbolScale = (art: SymbolArt, placed: PlacedSymbol, width: number, height: number): number => {
    if (placed.stands) return placed.stands.scale;
    const size = turnedSize(art, placed);
    return Math.min(width / size.width, height / size.height);
};

/**
 * The box on the grid, its rows and columns, for a symbol `scale` times its
 * own size: its longer side the nearest whole squares, which is then its
 * size, and the other side as many as hold it, so that a box worked out
 * again from itself is the same box.
 */
export const symbolBox = (art: SymbolArt, placed: PlacedSymbol, scale: number): { rows: number; columns: number } => {
    const { width, height } = turnedSize(art, placed);
    const long = Math.max(width, height);
    const most = Math.max(1, Math.round((long * scale) / SQUARE));
    const least = Math.max(1, Math.ceil((Math.min(width, height) * most) / long - 1e-6));
    return width >= height ? { columns: most, rows: least } : { columns: least, rows: most };
};

/** The top-left on the grid (its lines `offset` from the page's edge) of a box of `size` whose middle is nearest `middle`. */
export const cornerFor = ([x, y]: Point, size: { readonly rows: number; readonly columns: number }, offset: { readonly x: number; readonly y: number }): { x: number; y: number } => {
    const snap = (at: number, from: number): number => Math.round((at - from) / SQUARE) * SQUARE + from;
    return { x: snap(x - (size.columns * SQUARE) / 2, offset.x), y: snap(y - (size.rows * SQUARE) / 2, offset.y) };
};

/**
 * The box on the grid for a symbol `scale` times its own size, its middle
 * nearest `middle`, held within `room`: moved in from the edge it would run
 * past, and smaller where the room is.
 */
export const symbolPlace = (art: SymbolArt, placed: PlacedSymbol, scale: number, middle: Point, room: Rect, offset: { readonly x: number; readonly y: number }): { x: number; y: number; rows: number; columns: number } => {
    const fits = (size: { rows: number; columns: number }): boolean => size.rows * SQUARE <= room.height && size.columns * SQUARE <= room.width;
    let size = symbolBox(art, placed, scale);
    for (let less = symbolScale(art, placed, room.width, room.height); !fits(size) && size.rows + size.columns > 2; less *= 0.95) size = symbolBox(art, placed, less);
    const { x, y } = cornerFor(middle, size, offset);
    const held = (at: number, least: number, most: number, from: number): number =>
        Math.max(Math.ceil((least - from) / SQUARE) * SQUARE + from, Math.min(Math.floor((most - from) / SQUARE) * SQUARE + from, at));
    return {
        ...size,
        x: held(x, room.x, room.x + room.width - size.columns * SQUARE, offset.x),
        y: held(y, room.y, room.y + room.height - size.rows * SQUARE, offset.y)
    };
};

/**
 * `pattern` as a shape of its own has it once flipped, turned and `scale`
 * times as large, as a symbol placed shows it: its dots and lines as far
 * apart and its angles turned; `at` answers where a point of its box, in
 * percentages, comes to be.
 */
export const placedPattern = (pattern: Pattern, { turn, flip }: Omit<PlacedSymbol, 'name'>, scale: number, at: (point: readonly [number, number]) => readonly [number, number]): Pattern => {
    const turned = (angle: number): number => Math.round(((flip ? 180 - angle : angle) + turn) * 100) / 100 % 360;
    const held = (part: 'pitch' | 'at', value: number): number => Math.min(LIMITS[part][1], Math.max(LIMITS[part][0], Math.round(value * 100) / 100));
    if ('tone' in pattern) {
        return { ...pattern, pitch: held('pitch', pattern.pitch * scale), angle: turned(pattern.angle), ...(pattern.toward === undefined ? {} : { toward: turned(pattern.toward) }) };
    }
    if (pattern.lines === 'speed') return { ...pattern, angle: turned(pattern.angle) };
    const [x, y] = at(pattern.at);
    return { ...pattern, at: [held('at', x), held('at', y)] };
};

/** Where the point `point` of a symbol's own page lies on the sheet, for it placed as `card` is. */
export const pointPlaced = (art: SymbolArt, card: Card, placed: PlacedSymbol, point: Point): Point => {
    const spot = spotInBox(art, placed, card.columns * SQUARE, card.rows * SQUARE);
    const [dx, dy] = placedPoint([point[0] - spot.anchor[0], point[1] - spot.anchor[1]], placed, spot.scale);
    return [card.x + spot.x + dx, card.y + spot.y + dy];
};

/** The box that holds all of `art` painted at `spot`, its lines' edges too. */
export const spotBox = (art: SymbolArt, { x, y, anchor, scale, turn, flip }: SymbolSpot): Rect =>
    around(cornersOf(art.box).map(([px, py]) => {
        const [dx, dy] = placedPoint([px - anchor[0], py - anchor[1]], { turn, flip }, scale);
        return [x + dx, y + dy] as const;
    }), art.edge * scale);

/**
 * Where `card`, a symbol placed when its picture was `was`, lies now that it
 * is `now`: as large, what did not change of the picture staying where it was,
 * as far as `room` holds it so.
 */
export const refitSymbol = (card: Card, placed: PlacedSymbol, was: SymbolArt, now: SymbolArt, room: Rect, offset: { readonly x: number; readonly y: number }): { x: number; y: number; rows: number; columns: number } => {
    const same = (['x', 'y', 'width', 'height'] as const).every((part) => was.box[part] === now.box[part]);
    if (same) return { x: card.x, y: card.y, rows: card.rows, columns: card.columns };
    const box = cardRect(card);
    return symbolPlace(now, placed, symbolScale(was, placed, box.width, box.height), pointPlaced(was, card, placed, middleOf(now.box)), room, offset);
};

/** The box for a symbol whose box was dragged by its handle `at` to `dragged`: in its own proportions, the corner or edge across from the handle staying put. */
export const draggedSymbol = (art: SymbolArt, placed: PlacedSymbol, before: Rect, dragged: Rect, at: string): Rect => {
    const own = turnedSize(art, placed);
    const across = dragged.width / own.width;
    const down = dragged.height / own.height;
    const size = symbolBox(art, placed, at === 'e' || at === 'w' ? across : at === 'n' || at === 's' ? down : Math.max(across, down));
    const [width, height] = [size.columns * SQUARE, size.rows * SQUARE];
    return {
        x: at.includes('w') ? before.x + before.width - width : before.x,
        y: at.includes('n') ? before.y + before.height - height : before.y,
        width, height
    };
};

// ── Painting ────────────────────────────────────────────────────────────────

/** Where a symbol is painted: `anchor`, a point of its own page, at (`x`, `y`), at `scale`, flipped left to right and then turned clockwise. */
export interface SymbolSpot {
    readonly x: number;
    readonly y: number;
    readonly anchor: Point;
    readonly scale: number;
    readonly turn: number;
    readonly flip: boolean;
}

/** The fonts a shape's text is set in (`rikyu-builder.css`, `.font-…`), for a canvas, which reads no style sheet. */
export const FONT_STACKS: Readonly<Record<CardFont, string>> = {
    mono: '"SF Mono", Consolas, "Liberation Mono", Monaco, monospace',
    sans: 'system-ui, -apple-system, "Hiragino Sans", "Noto Sans JP", sans-serif',
    serif: 'ui-serif, Georgia, "Hiragino Mincho ProN", "Noto Serif JP", serif',
    rounded: 'ui-rounded, "Hiragino Maru Gothic ProN", "Arial Rounded MT Bold", "M PLUS Rounded 1c", sans-serif'
};

/**
 * `text` broken into lines no wider than `width`, as a shape breaks it: at
 * its own line ends, then after a space or beside a Japanese character, and
 * inside a word only where the word alone is too wide.
 */
export const textLines = (text: string, width: number, widthOf: (text: string) => number): string[] =>
    text.split('\n').flatMap((paragraph) => {
        const lines: string[] = [];
        let line = '';
        for (const word of paragraph.match(/[\u3000-\u9fff\uf900-\ufaff\uff00-\uffef]|[^\s\u3000-\u9fff\uf900-\ufaff\uff00-\uffef]+|\s+/gu) ?? []) {
            if (word.trim() === '' || widthOf(line + word) <= width) {
                line += word;
                continue;
            }
            if (line.trim() !== '') {
                lines.push(line.trimEnd());
                line = '';
            }
            for (const char of word) {
                if (line !== '' && widthOf(line + char) > width) {
                    lines.push(line);
                    line = '';
                }
                line += char;
            }
        }
        return [...lines, line.trimEnd()];
    });

/** A picture loaded, by its data URL, or null while it is not. */
export type PictureOf = (src: string) => CanvasImageSource | null;

const trace = (context: CanvasRenderingContext2D, points: readonly Point[], closed: boolean): void => {
    points.forEach(([x, y], index) => (index === 0 ? context.moveTo(x, y) : context.lineTo(x, y)));
    if (closed) context.closePath();
};

const paintImage = (context: CanvasRenderingContext2D, image: CardImage, box: Rect, picture: CanvasImageSource): void => {
    const [across, down] = [box.width / image.width, box.height / image.height];
    const scale = image.fit === 'fit' ? Math.min(across, down) : Math.max(across, down);
    const [width, height] = image.fit === 'stretch' ? [box.width, box.height] : [image.width * scale, image.height * scale];
    context.drawImage(picture, box.x + (box.width - width) / 2, box.y + (box.height - height) / 2, width, height);
};

const paintText = (context: CanvasRenderingContext2D, mark: Mark & { kind: 'text' }, flip: boolean): void => {
    const { box, align, size, leading } = mark;
    context.beginPath();
    context.rect(box.x, box.y - size, box.width, box.height + 2 * size);
    context.clip();
    if (flip) {
        // Flipped back about its own middle: its letters stay readable.
        context.translate(2 * box.x + box.width, 0);
        context.scale(-1, 1);
    }
    context.fillStyle = mark.color;
    context.font = `${size}px ${FONT_STACKS[mark.font]}`;
    context.textAlign = align.across;
    context.textBaseline = 'alphabetic';
    const lines = textLines(mark.text, box.width, (text) => context.measureText(text).width);
    const x = align.across === 'left' ? box.x : align.across === 'right' ? box.x + box.width : box.x + box.width / 2;
    // Set in the middle, a shape's text is centred by its capitals' height (.card-text.align-middle); else by its lines.
    const capital = size * 0.72;
    const run = (lines.length - 1) * leading;
    const inLine = (leading + capital) / 2;
    const first = align.down === 'top' ? box.y + inLine
        : align.down === 'bottom' ? box.y + box.height - run - leading + inLine
            : box.y + (box.height - run + capital) / 2;
    lines.forEach((line, index) => context.fillText(line, x, first + index * leading));
};

/** Paints the symbol `art` on `context` at `spot`; a picture in it not yet loaded is left out. */
export const paintSymbol = (context: CanvasRenderingContext2D, art: SymbolArt, spot: SymbolSpot, pictureOf: PictureOf): void => {
    context.save();
    context.translate(spot.x, spot.y);
    context.rotate((spot.turn * Math.PI) / 180);
    context.scale(spot.flip ? -spot.scale : spot.scale, spot.scale);
    context.translate(-spot.anchor[0], -spot.anchor[1]);
    for (const mark of art.marks) {
        context.save();
        if (mark.clip) {
            context.beginPath();
            context.rect(mark.clip.x, mark.clip.y, mark.clip.width, mark.clip.height);
            context.clip();
        }
        if (mark.kind === 'text') paintText(context, mark, spot.flip);
        else {
            const tracing = (): void => {
                context.beginPath();
                if (mark.kind === 'line') trace(context, mark.points, false);
                else for (const ring of mark.rings) trace(context, ring, true);
            };
            if (mark.kind === 'outline') {
                tracing();
                if (isPattern(mark.fill)) {
                    context.save();
                    context.clip('evenodd');
                    paintPattern(context, mark.fill, mark.box, mark.box);
                    context.restore();
                    // The pattern was a path of its own.
                    tracing();
                } else if (mark.fill) {
                    context.fillStyle = cssColor(mark.fill);
                    context.fill('evenodd');
                }
                const picture = mark.image ? pictureOf(mark.image.src) : null;
                if (mark.image && picture) {
                    context.save();
                    context.clip('evenodd');
                    paintImage(context, mark.image, mark.box, picture);
                    context.restore();
                }
            }
            if (mark.line && mark.width > 0) {
                tracing();
                context.strokeStyle = mark.line;
                context.lineWidth = mark.width;
                context.lineJoin = mark.kind === 'line' ? 'round' : 'miter';
                context.setLineDash([...mark.dashes]);
                context.stroke();
            }
            if (mark.kind === 'line') {
                context.fillStyle = mark.line;
                for (const head of mark.heads) {
                    context.beginPath();
                    trace(context, head, true);
                    context.fill();
                }
            }
        }
        context.restore();
    }
    context.restore();
};

/** Where a symbol placed is painted in its box, `width` by `height`, from the box's top-left: in the middle, whole, as it is turned; or, standing, its base point at its foot. */
export const spotInBox = (art: SymbolArt, placed: PlacedSymbol, width: number, height: number): SymbolSpot => {
    const [[x, y], anchor] = placed.stands ? [placed.stands.foot, art.base] : [[width / 2, height / 2] as const, middleOf(art.box)];
    return { x, y, anchor, scale: symbolScale(art, placed, width, height), turn: placed.turn, flip: placed.flip };
};
