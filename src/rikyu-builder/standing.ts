// Symbols standing on the ground of a picture (SPECIFICATION.md, Sheet): one
// placed in a shape with vanishing points is as large as its foot, its base
// point, is far from the horizon, so moved into the distance it grows
// smaller. Every size is worked out from the one it had as it was stood or
// last stretched, never from the last one, so that moved there and back it is
// as it was. How large is eye.ts's sum; which horizon, perspective-placing.ts's.
// No DOM here: every rule is tested on its own.

import { cardRect, rectHolds, rectsOverlap, SQUARE, type Card, type PlacedSymbol, type Rect } from './card-model';
import type { Point } from './drawing';
import { LEAST_OFF, sizeAt, staysOff } from './eye';
import { belowHorizon, type Horizon } from './perspective';
import { footOf, horizonRound } from './perspective-placing';
import { cornerFor, pointPlaced, spotBox, symbolBox, symbolScale, type SymbolArt } from './symbol-art';

/** The picture of a symbol placed; null where its symbol is not there, or nothing is in it. */
export type ArtOf = (card: Card) => SymbolArt | null;

/** Kept to a thousandth of a pixel, so that a foot moved there and back is where it was. */
const round3 = (at: number): number => Math.round(at * 1000) / 1000;

/** `card` standing with its foot at `foot`, `scale` times its own size: in the box on its grid that holds it. */
const stoodAt = (card: Card, art: SymbolArt, [x, y]: Point, scale: number, from: { readonly scale: number; readonly off: number }): Card => {
    const placed = card.symbol!;
    const held = spotBox({ ...art, edge: 0 }, { x, y, anchor: art.base, scale, turn: placed.turn, flip: placed.flip });
    const span = (low: number, size: number, line: number): readonly [number, number] => {
        const first = Math.floor((low - line) / SQUARE + 1e-6);
        return [line + first * SQUARE, Math.max(1, Math.ceil((low + size - line) / SQUARE - 1e-6) - first)];
    };
    const [left, columns] = span(held.x, held.width, card.x);
    const [top, rows] = span(held.y, held.height, card.y);
    return { ...card, x: left, y: top, rows, columns, symbol: { ...placed, stands: { scale, foot: [round3(x - left), round3(y - top)], from } } };
};

/** The same, the size all others are then worked out from; null where its foot would be too near `horizon`. */
const stoodFrom = (card: Card, art: SymbolArt, foot: Point, scale: number, horizon: Horizon): Card | null => {
    const now = stoodAt(card, art, foot, scale, { scale, off: 1 });
    // Measured where the foot is kept, to the last bit, so that the size comes out the same again.
    const off = belowHorizon(horizon, footOf(now)!);
    return Math.abs(off) < LEAST_OFF ? null : { ...now, symbol: { ...now.symbol!, stands: { ...now.symbol!.stands!, from: { scale, off } } } };
};

/** `card`, a symbol placed as large as it is now, as one that stands on no ground: in the nearest box on the grid, its foot as near where it was. */
export const lain = (card: Card, art: SymbolArt): Card => {
    const { stands: _stands, ...placed } = card.symbol!;
    const size = symbolBox(art, placed, symbolScale(art, card.symbol!, card.columns * SQUARE, card.rows * SQUARE));
    const middle = pointPlaced(art, card, card.symbol!, [art.box.x + art.box.width / 2, art.box.y + art.box.height / 2]);
    return { ...card, ...size, ...cornerFor(middle, size, { x: card.x, y: card.y }), symbol: placed };
};

/** `card`, a symbol placed, standing where it is, as large as it is: the size all others are then worked out from. Null where there is no ground, or its foot is too near the horizon. */
export const stood = (card: Card, art: SymbolArt, cards: readonly Card[]): Card | null => {
    const horizon = horizonRound(card, cards);
    if (!horizon) return null;
    const [x, y] = pointPlaced(art, card, card.symbol!, art.base);
    return stoodFrom(card, art, [round3(x), round3(y)], symbolScale(art, card.symbol!, card.columns * SQUARE, card.rows * SQUARE), horizon);
};

/** `card`, a symbol standing, as the horizon round it now has it; lain where there is none any more. */
export const settled = (card: Card, art: SymbolArt, cards: readonly Card[]): Card => {
    const foot = footOf(card)!;
    const { from } = card.symbol!.stands!;
    const horizon = horizonRound(card, cards);
    return horizon ? stoodAt(card, art, foot, sizeAt(from.scale, from.off, belowHorizon(horizon, foot)), from) : lain(card, art);
};

const PLACE = ['x', 'y', 'rows', 'columns', 'symbol'] as const;
/** Lays `card` as `now` has it; whether that is anywhere else. */
const lay = (card: Card, now: Card): boolean => {
    const same = PLACE.every((part) => JSON.stringify(card[part]) === JSON.stringify(now[part]));
    if (!same) for (const part of PLACE) Object.assign(card, { [part]: now[part] });
    return !same;
};

/**
 * Settles every symbol standing among `cards`, a page's shapes back to
 * front, and puts those in one shape in order, the nearer the horizon the
 * further back, in the places they have; whether anything changed.
 */
export const settleAll = (cards: Card[], artOf: ArtOf): boolean => {
    let changed = false;
    const groups = new Map<string, { readonly at: number; readonly card: Card; readonly off: number }[]>();
    cards.forEach((card, at) => {
        const art = card.symbol?.stands ? artOf(card) : null;
        if (!art) return;
        if (lay(card, settled(card, art, cards))) changed = true;
        const foot = footOf(card);
        const horizon = foot && horizonRound(card, cards);
        if (horizon) groups.set(card.parent!, [...(groups.get(card.parent!) ?? []), { at, card, off: Math.abs(belowHorizon(horizon, foot)) }]);
    });
    for (const group of groups.values()) {
        [...group].sort((a, b) => a.off - b.off).forEach(({ card }, index) => {
            const { at } = group[index]!;
            if (cards[at] !== card) changed = true;
            cards[at] = card;
        });
    }
    return changed;
};

/** Of `chosen`, symbols placed, whether all stand, and those that could: null where none is on a ground. */
export const standingOf = (chosen: readonly Card[], cards: readonly Card[]): { readonly all: boolean; readonly grounded: readonly Card[] } | null => {
    const grounded = chosen.filter((card) => card.symbol && horizonRound(card, cards));
    return grounded.length === 0 ? null : { all: grounded.every((card) => card.symbol!.stands), grounded };
};
/** Stands `chosen` on the ground, or lays them, each as large as it is and where it is; those whose foot is too near the horizon to stand. */
export const setStanding = (chosen: readonly Card[], cards: readonly Card[], artOf: ArtOf, stand: boolean): Card[] =>
    chosen.filter((card) => {
        const art = artOf(card);
        if (!art || stand === (card.symbol!.stands !== undefined)) return false;
        const now = stand ? stood(card, art, cards) : lain(card, art);
        if (now) lay(card, now);
        return !now;
    });

/** After `cards` of `all` were turned or stretched, each that stands keeps its size, and is worked out from it from now on. */
export const stoodAnew = (chosen: readonly Card[], all: readonly Card[], artOf: ArtOf): void => {
    for (const card of chosen) {
        const art = card.symbol?.stands ? artOf(card) : null;
        const now = art && stood(card, art, all);
        if (now) lay(card, now);
    }
};

/** `card`, a symbol standing, turned to be as `now` is, `move` taking a point where the turn does: as large as it was. */
export const turnedStanding = (card: Card, art: SymbolArt, now: PlacedSymbol, move: (point: Point) => Point): Card => {
    const [x, y] = move(footOf(card)!);
    const { scale, from } = card.symbol!.stands!;
    return stoodAt({ ...card, symbol: now }, art, [round3(x), round3(y)], scale, from);
};
/** `shown`, `card` as an effect has it: moved, it is as large as it is there; sized, it fills its box as any symbol placed does. */
export const drivenStanding = (shown: Card, card: Card, art: SymbolArt, cards: readonly Card[]): Card => {
    if (shown.rows === card.rows && shown.columns === card.columns) return settled(shown, art, cards);
    const { stands: _stands, ...placed } = shown.symbol!;
    return { ...shown, symbol: placed };
};

/**
 * `card`, a symbol standing, its box dragged by the handle `at` by (`dx`,
 * `dy`): in its own proportions, the corner or edge across staying put, and
 * all its sizes worked out from this one. Null where its foot would come to
 * the horizon.
 */
export const stretchedStanding = (card: Card, art: SymbolArt, at: string, dx: number, dy: number, cards: readonly Card[]): Card | null => {
    const foot = footOf(card)!;
    const { scale, from } = card.symbol!.stands!;
    const held = spotBox({ ...art, edge: 0 }, { x: foot[0], y: foot[1], anchor: art.base, scale, turn: card.symbol!.turn, flip: card.symbol!.flip });
    const across = (held.width + (at.includes('w') ? -dx : at.includes('e') ? dx : 0)) / held.width;
    const down = (held.height + (at.includes('n') ? -dy : at.includes('s') ? dy : 0)) / held.height;
    const times = at === 'e' || at === 'w' ? across : at === 'n' || at === 's' ? down : Math.max(across, down);
    if (times * Math.max(held.width, held.height) < SQUARE) return null;
    const fixed: Point = [at.includes('w') ? held.x + held.width : held.x, at.includes('n') ? held.y + held.height : held.y];
    const to: Point = [0, 1].map((axis) => round3(fixed[axis]! + (foot[axis]! - fixed[axis]!) * times)) as unknown as Point;
    const horizon = horizonRound(card, cards);
    return horizon && staysOff(belowHorizon(horizon, to), from.off) ? stoodFrom(card, art, to, scale * times, horizon) : null;
};

// ── Moving ──────────────────────────────────────────────────────────────────

/** Given how far, those standing among `moved`, shapes of `cards`, as they then are, by id; and whether each stays on its side of the horizon and, grown, within `roomOf` it. */
const standingMoved = (moved: readonly Card[], cards: readonly Card[], artOf: ArtOf, roomOf: (card: Card) => Rect): ((by: Point) => { readonly fits: boolean; readonly stood: ReadonlyMap<string, Card> }) => {
    const ids = new Set(moved.map((card) => card.id));
    const standing = cards.filter((card) => card.symbol?.stands && ids.has(card.id) && artOf(card));
    return ([dx, dy]) => {
        const all = cards.map((card) => (ids.has(card.id) ? { ...card, x: card.x + dx, y: card.y + dy } : card));
        const now = new Map<string, Card>();
        let fits = true;
        for (const card of standing) {
            const there = all.find((each) => each.id === card.id)!;
            const horizon = horizonRound(there, all);
            const { off: was } = card.symbol!.stands!.from;
            const stays = !horizon || staysOff(belowHorizon(horizon, footOf(there)!), was);
            const settledThere = settled(there, artOf(card)!, all);
            now.set(card.id, settledThere);
            const carried = card.parent !== undefined && ids.has(card.parent);
            if (!carried && (!stays || (rectHolds(roomOf(card), cardRect(card)) && !rectHolds(roomOf(card), cardRect(settledThere))))) fits = false;
        }
        return { fits, stood: now };
    };
};

/**
 * Follows `moved`, shapes of `cards` about to be moved together: given how
 * far, answers how far they may go, on the grid, for each standing among
 * them to stay on its side of the horizon and, grown, within `roomOf` it;
 * and those standing as they then are, by id.
 */
export const movingStanding = (moved: readonly Card[], cards: readonly Card[], artOf: ArtOf, roomOf: (card: Card) => Rect): ((by: Point) => { readonly by: Point; readonly stood: ReadonlyMap<string, Card> }) => {
    const at = standingMoved(moved, cards, artOf, roomOf);
    return (by) => {
        const whole = at(by);
        if (whole.fits) return { by, stood: whole.stood };
        // Drawn back a square at a time, along the one way or the other, or both: as little as will do.
        const back = (part: number, squares: number): number => Math.sign(part) * Math.max(0, Math.abs(part) - squares * SQUARE);
        const most = Math.ceil(Math.max(Math.abs(by[0]), Math.abs(by[1])) / SQUARE);
        for (let squares = 1; squares <= most; squares += 1) {
            for (const less of [[by[0], back(by[1], squares)], [back(by[0], squares), by[1]], [back(by[0], squares), back(by[1], squares)]] as const) {
                const there = at(less);
                if (there.fits) return { by: less, stood: there.stood };
            }
        }
        return { by: [0, 0], stood: at([0, 0]).stood };
    };
};

// ── Copying ─────────────────────────────────────────────────────────────────

/** A symbol standing and the shape it stood in, as both were when it was copied. */
export interface StoodIn { readonly card: Card; readonly home: Card }

/** Those of `chosen`, some of `cards`, that stand in a shape not chosen with them. */
export const standingApart = (chosen: readonly Card[], cards: readonly Card[]): StoodIn[] =>
    chosen.flatMap((card) => {
        const home = card.symbol?.stands && !chosen.some((each) => each.id === card.parent) && cards.find((each) => each.id === card.parent);
        return home ? [{ card, home }] : [];
    });

/**
 * Keeps in the shapes they stood in the copies of `stood`, where those shapes
 * still are among `cards`, `copies` (of `originals`, side by side) among them
 * too: those of one shape together, where they stood in it if that is clear of
 * all that stand there, else the least way aside that is, else the least that
 * shows them; whole in its room if they can be; and worked out from the sizes
 * the originals were. A copy with no such place is left as it was laid.
 */
export const keepStanding = (stood: readonly StoodIn[], originals: readonly Card[], copies: readonly Card[], cards: Card[], artOf: ArtOf, roomOf: (card: Card) => Rect): void => {
    const shapes = originals.filter((card) => !card.line);
    const laid = copies.filter((card) => !card.line);
    const copyOf = (card: Card): Card => laid[shapes.findIndex((each) => each.id === card.id)]!;
    const before = cards.filter((card) => !copies.includes(card));
    for (const parent of new Set(stood.map(({ home }) => home.id))) {
        const now = before.find((card) => card.id === parent);
        if (!now) continue;
        // As they stood, gone along with their shape if it was moved since.
        const standing = stood.filter(({ card, home }) => home.id === parent && artOf(copyOf(card)))
            .map(({ card, home }): Card => ({ ...card, x: card.x + now.x - home.x, y: card.y + now.y - home.y, symbol: { ...copyOf(card).symbol!, stands: card.symbol!.stands! } }));
        if (standing.length === 0) continue;
        const ids = new Set(standing.map((card) => card.id));
        const at = standingMoved(standing, [...before.filter((card) => !ids.has(card.id)), ...standing], artOf, roomOf);
        const room = roomOf(standing[0]!);
        const there = before.filter((card) => card.parent === parent && card.symbol?.stands).map(cardRect);
        // Aside along the ground, nearest first and to the right before the left.
        const asides = [0, ...Array.from({ length: Math.ceil(room.width / SQUARE) }, (_, index) => [(index + 1) * SQUARE, -(index + 1) * SQUARE]).flat()];
        const places = asides.map((aside) => ({ aside, ...at([aside, 0]) })).filter(({ fits }) => fits)
            .map(({ aside, stood: placed }) => ({ aside, placed, rects: [...placed.values()].map(cardRect) }));
        const clear = ({ rects }: { readonly rects: readonly Rect[] }): boolean => !rects.some((rect) => there.some((each) => rectsOverlap(rect, each)));
        const whole = places.filter(({ rects }) => rects.every((rect) => rectHolds(room, rect)));
        // One grown out of its shape's room is as far in it as it can be seen.
        const held = whole.length > 0 ? whole : places.filter(({ rects }) => rects.every((rect) => rectsOverlap(room, rect)));
        const chosen = held.find(clear) ?? held.find(({ aside }) => aside !== 0);
        for (const [id, { x, y, rows, columns, symbol }] of chosen?.placed ?? []) {
            const copy = copyOf(standing.find((card) => card.id === id)!);
            Object.assign(copy, { x, y, rows, columns, symbol, parent });
            // In front of its original, or of those standing there, not of all that is in the shape.
            cards.splice(cards.indexOf(copy), 1);
            const original = cards.findIndex((card) => card.id === id);
            const last = original >= 0 ? original : Math.max(-1, ...cards.map((card, index) => (card.parent === parent && card.symbol?.stands ? index : -1)));
            cards.splice(last >= 0 ? last + 1 : cards.length, 0, copy);
        }
    }
};
