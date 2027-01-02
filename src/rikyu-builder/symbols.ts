// The workbook's symbols (SPECIFICATION.md, Sheet): a drawing made of shapes
// and lines, registered under a name, which shapes on the sheets and the
// `use` of a drawing's formula show as often as wanted. What may be
// registered, what it may be named, how it is saved and read back, and a
// placed one made, renamed, carried to another workbook or taken apart into
// shapes again. How one looks is symbol-art.ts's. No DOM here: every rule is
// tested on its own.

import {
    cardRect, cardsFitPage, DEFAULT_ALIGN, DEFAULT_STYLE, ELLIPSE, gridOffset, inputKind, LINE_WIDTHS, placeRect, readSavedCards, saveCards, SQUARE, TEXT_SIZES, TEXT_SIZE_PX,
    type Card, type Orientation, type PlacedSymbol, type Rect, type SavedSymbol, type TextSize
} from './card-model';
import { boxRings, formRings, outlineRings, toPixels, type Point, type Ring } from './drawing';
import { shapeFormulas } from './kashin';
import { holdWhereTheyLie } from './line-ends';
import { heldAnew } from './line-holds';
import { seenLine } from './smooth-line';
import { isPattern } from './tones';
import { artOf, cornerFor, placedPattern, pointPlaced, symbolBox, symbolPlace, symbolScale, type SymbolArt } from './symbol-art';

/** A symbol: its name, its base point as fractions of what is seen of it, and its shapes as they lie on the page it is edited on. */
export interface CardSymbol {
    name: string;
    base: readonly [number, number];
    cards: Card[];
}

/** Where a figure stands: the middle of its foot. */
export const DEFAULT_BASE: readonly [number, number] = [0.5, 1];
export const MAX_SYMBOL_NAME = 40;

const sameName = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();
/** The symbol `name` of `symbols`, whatever its case. */
export const symbolNamed = (symbols: readonly CardSymbol[], name: string): CardSymbol | undefined => symbols.find((each) => sameName(each.name, name));

/**
 * Why `name` cannot name a symbol of `symbols` (but `own`), or null. It is
 * written in quotes in a formula, never read as a name, so it may be in any
 * script; what it may not hold is what a String cannot be relied on to.
 */
export const symbolNameProblem = (name: string, symbols: readonly CardSymbol[], own?: CardSymbol): string | null => {
    if (name === '') return 'A name cannot be empty';
    if (name.length > MAX_SYMBOL_NAME) return `A name has at most ${MAX_SYMBOL_NAME} characters`;
    if (!/^[\p{L}\p{M}\p{N}_-]+$/u.test(name)) return `'${name}' cannot be a name: use letters, digits, _ and - only`;
    const other = symbolNamed(symbols, name);
    return other && other !== own ? `The symbol ${other.name} has that name` : null;
};

/** The first of `stem`, `stem2`, `stem3`, … no symbol has. */
export const freshSymbolName = (stem: string, symbols: readonly CardSymbol[]): string => {
    for (let n = 1; ; n += 1) {
        const name = n === 1 ? stem : `${stem.slice(0, MAX_SYMBOL_NAME - 4)}${n}`;
        if (!symbolNamed(symbols, name)) return name;
    }
};

/** The letters to add, drop or change to make `a` of `b`. */
const distance = (a: string, b: string): number => {
    let row = Array.from({ length: b.length + 1 }, (_, index) => index);
    [...a].forEach((char, i) => {
        const next = [i + 1];
        for (let j = 0; j < b.length; j += 1) next.push(Math.min(row[j + 1]! + 1, next[j]! + 1, row[j]! + (char === b[j] ? 0 : 1)));
        row = next;
    });
    return row[b.length]!;
};

/** Why there is no symbol `name`, with the names of `symbols` nearest it. */
export const noSuchSymbol = (name: string, symbols: readonly CardSymbol[]): string => {
    if (symbols.length === 0) return `there is no symbol '${name}'; the workbook has none yet`;
    const wanted = name.toLowerCase();
    const near = symbols.map((each) => ({ name: each.name, off: distance(wanted, each.name.toLowerCase()) }))
        .filter((each) => each.off <= Math.max(2, Math.floor(wanted.length / 2)) || (wanted !== '' && each.name.toLowerCase().includes(wanted)))
        .sort((a, b) => a.off - b.off).slice(0, 3).map((each) => `'${each.name}'`);
    return near.length > 0 ? `there is no symbol '${name}'; did you mean ${near.join(' or ')}?`
        : `there is no symbol '${name}'; the workbook has ${symbols.slice(0, 5).map((each) => `'${each.name}'`).join(', ')}${symbols.length > 5 ? ', …' : ''}`;
};

/** Why shapes `cards` cannot be a symbol, naming the first that keeps them from it, or null: a symbol is a drawing, so nothing in it is worked out or used. */
export const symbolProblem = (cards: readonly Card[]): string | null => {
    for (const card of cards) {
        if (card.line) continue;
        if (card.symbol) return `${card.name} is a symbol placed: break its link first`;
        const kind = card.cell?.kind;
        if (kind === 'formula') return `${card.name} holds a formula`;
        if (kind !== undefined && kind !== 'text' && kind !== 'string') return `${card.name} is ${inputKind(card) === 'drawing' ? 'a drawing worked out by a formula' : 'an input'}`;
        if (shapeFormulas(card).length > 0 || (card.rules?.length ?? 0) > 0 || (card.effects?.length ?? 0) > 0) return `${card.name} has a formula of its own (a conditional style, an effect, Show when or a validation)`;
    }
    return null;
};

/** The way the page stands that a symbol is edited on: wide, unless only a high one holds it. */
export const symbolPage = (symbol: Pick<CardSymbol, 'cards'>): Orientation =>
    !cardsFitPage(symbol.cards, 'landscape') && cardsFitPage(symbol.cards, 'portrait') ? 'portrait' : 'landscape';

/** A symbol named `name` of copies of `cards` (shapes chosen, those inside them and the lines between them), laid in the middle of its page. */
export const symbolOf = (name: string, base: readonly [number, number], cards: readonly Card[], makeId: () => string): CardSymbol => {
    const ids = new Map(cards.map((card) => [card.id, makeId()]));
    const copies = structuredClone(cards as Card[]).map((card): Card => {
        const copy: Card = { ...card, id: ids.get(card.id)! };
        const into = card.parent && ids.get(card.parent);
        if (into) copy.parent = into;
        else delete copy.parent;
        if (card.line?.free) copy.line = heldAnew(card.line, (id) => ids.get(id));
        else if (card.line) copy.line = { ...card.line, from: ids.get(card.line.from!), to: ids.get(card.line.to!) } as Card['line'];
        return copy;
    });
    const rects = copies.map(cardRect);
    const [left, top] = [Math.min(...rects.map((each) => each.x)), Math.min(...rects.map((each) => each.y))];
    const columns = (Math.max(...rects.map((each) => each.x + each.width)) - left) / SQUARE;
    const rows = (Math.max(...rects.map((each) => each.y + each.height)) - top) / SQUARE;
    const wide = placeRect('landscape');
    const page = rows * SQUARE <= wide.height && columns * SQUARE <= wide.width ? 'landscape' : 'portrait';
    const room = placeRect(page);
    const corner = cornerFor([room.x + room.width / 2, room.y + room.height / 2], { rows, columns }, gridOffset(page));
    for (const copy of copies) {
        copy.x += corner.x - left;
        copy.y += corner.y - top;
    }
    return { name, base, cards: copies };
};

// ── Saving and reading ──────────────────────────────────────────────────────

export const saveSymbols = (symbols: readonly CardSymbol[]): SavedSymbol[] =>
    symbols.map(({ name, base, cards }) => ({ name, base, children: saveCards(cards) }));

/** The symbols of a saved workbook, `book.symbols`, read back as untrusted: one without a name of its own, or whose shapes are none or not a drawing's, is passed over. */
export const readSymbols = (value: unknown, makeId: () => string): CardSymbol[] => {
    const symbols: CardSymbol[] = [];
    for (const item of Array.isArray(value) ? value as unknown[] : []) {
        if (item === null || typeof item !== 'object') continue;
        const { name, base, children } = item as Record<string, unknown>;
        if (typeof name !== 'string' || symbolNameProblem(name, symbols) !== null || !Array.isArray(children)) continue;
        const cards = readSavedCards(children, makeId);
        if ((cards.length === 0 && children.length > 0) || symbolProblem(cards) !== null) continue;
        const fraction = (at: unknown): at is number => typeof at === 'number' && at >= 0 && at <= 1;
        const point = Array.isArray(base) && base.length === 2 && fraction(base[0]) && fraction(base[1]) ? [base[0], base[1]] as const : DEFAULT_BASE;
        symbols.push({ name, base: point, cards });
    }
    return symbols;
};

/** What a saved workbook keeps its symbols in. */
export const savedSymbolsOf = (saved: unknown): unknown =>
    (saved !== null && typeof saved === 'object' ? (saved as { book?: { symbols?: unknown } }).book?.symbols : undefined);

// ── Placed ones ─────────────────────────────────────────────────────────────

/** The shapes of `cards` that show the symbol `name`. */
export const usesOf = (name: string, cards: readonly Card[]): Card[] => cards.filter((card) => card.symbol && sameName(card.symbol.name, name));

/** Whether a formula of `card` writes `name` in quotes, as the `use` of a drawing does, whatever its language. */
export const quotesName = (card: Card, name: string): boolean => {
    const wanted = name.toLowerCase();
    return shapeFormulas(card).some((text) => [`'${wanted}'`, `"${wanted}"`].some((quoted) => text.toLowerCase().includes(quoted)));
};

/** Renames `symbol`, and with it what each of `cards` places; a name within a formula is the formula's own, and stays. */
export const renameSymbol = (symbol: CardSymbol, name: string, cards: readonly Card[]): void => {
    for (const card of usesOf(symbol.name, cards)) card.symbol = { ...card.symbol!, name };
    symbol.name = name;
};

/**
 * A shape named `name` that places `symbol`, its base point at `at`, at its
 * own size, or as large as `room` holds; null where nothing of it is seen.
 */
export const placedCard = (symbol: CardSymbol, id: string, name: string, at: Point, room: Rect, offset: { readonly x: number; readonly y: number }): Card | null => {
    const art = artOf(symbol.cards, symbol.base);
    if (!art) return null;
    const placed: PlacedSymbol = { name: symbol.name, turn: 0, flip: false };
    // Where the middle of its box goes, for its base point to lie at `at`; the room may hold it smaller or further in.
    const own: Card = {
        id, name, x: 0, y: 0, ...symbolBox(art, placed, 1), corners: 4, align: DEFAULT_ALIGN, style: { ...DEFAULT_STYLE, fill: 'none', line: 'none' }, cell: null, symbol: placed
    };
    const [bx, by] = pointPlaced(art, own, placed, art.base);
    const middle: Point = [at[0] - bx + (own.columns * SQUARE) / 2, at[1] - by + (own.rows * SQUARE) / 2];
    return { ...own, ...symbolPlace(art, placed, 1, middle, room, offset) };
};

/**
 * `card`, a symbol placed, taken apart into shapes and lines of its own,
 * looking as it did, all in one group: each outline laid where the symbol
 * shows it, lines and text in the nearest width and size a shape can have,
 * and text read upright, as any shape turned has it. `nameFor` gives each
 * shape a name free on the sheet, from the one it has in the symbol.
 */
export const brokenLink = (card: Card, symbol: CardSymbol, art: SymbolArt, group: string, makeId: () => string, nameFor: (name: string) => string): Card[] => {
    const placed = card.symbol!;
    const scale = symbolScale(art, placed, card.columns * SQUARE, card.rows * SQUARE);
    const move = (ring: Ring): Point[] => ring.map((point) => pointPlaced(art, card, placed, point));
    const upright = placed.turn % 90 === 0;
    const ids = new Map(symbol.cards.map((each) => [each.id, makeId()]));
    const apart = symbol.cards.map((each): Card => {
        // Smoothing is by a radius of its own size: where the symbol is not at its own size, it goes into the outline itself.
        const baked = each.smooth !== undefined && (Math.abs(scale - 1) > 1e-3 || !upright);
        const rings = each.line ? [baked ? seenLine(each).map(([x, y]) => [x / cardRect(each).width, y / cardRect(each).height] as const) : each.line.points] : baked ? formRings(each) : outlineRings(each);
        const box = boxRings(toPixels(rings, cardRect(each)).map(move));
        const { lineWidth, textSize } = each.style;
        const width = lineWidth === 0 ? 0 : Math.min(LINE_WIDTHS.at(-1)!, Math.max(1, Math.round(lineWidth * scale)));
        const size = TEXT_SIZES.reduce((best, one): TextSize =>
            Math.abs(TEXT_SIZE_PX[one] - TEXT_SIZE_PX[textSize] * scale) < Math.abs(TEXT_SIZE_PX[best] - TEXT_SIZE_PX[textSize] * scale) ? one : best);
        const made: Card = {
            ...structuredClone(each), id: ids.get(each.id)!, name: each.line ? '' : nameFor(each.name),
            x: box.x, y: box.y, rows: box.rows, columns: box.columns, style: { ...each.style, lineWidth: width, textSize: size },
            groups: [...(card.groups ?? []), group, ...(each.groups ?? []).map((inner) => `${inner}-${group}`.slice(-40))]
        };
        const into = each.parent ? ids.get(each.parent) : card.parent;
        if (into) made.parent = into;
        else delete made.parent;
        // Its guides were drawn for the original, where they stay.
        delete made.perspective;
        if (each.line) {
            const { points: _points, from, to, ...rest } = heldAnew(each.line, (id) => ids.get(id));
            if (baked) delete made.smooth;
            made.line = { ...rest, points: box.rings[0]!, ...(from ? { from: ids.get(from)! } : {}), ...(to ? { to: ids.get(to)! } : {}) };
            return made;
        }
        // A rectangle or an ellipse stays one where its box, upright, lies on the grid as it is.
        const fills = [0, 1].every((axis) => [0, 1].every((edge) => box.rings[0]!.some((point) => Math.abs(point[axis]! - edge) < 1e-3)));
        if (isPattern(each.style.fill)) {
            const own = cardRect(each);
            const now = cardRect(made);
            made.style = {
                ...made.style,
                fill: placedPattern(each.style.fill, placed, scale, ([across, down]) => {
                    const [x, y] = pointPlaced(art, card, placed, [own.x + (across / 100) * own.width, own.y + (down / 100) * own.height]);
                    return [((x - now.x) / now.width) * 100, ((y - now.y) / now.height) * 100];
                })
            };
        }
        if (baked) delete made.smooth;
        if (upright && fills && !baked && !each.path && (each.corners === 4 || each.corners === ELLIPSE)) delete made.path;
        else made.path = box.rings;
        return made;
    });
    holdWhereTheyLie(apart);
    return apart;
};

// ── To another workbook ─────────────────────────────────────────────────────

/** Of `symbols`, those `cards` show: placed, or named in quotes in a formula. */
export const usedSymbols = (cards: readonly Card[], symbols: readonly CardSymbol[]): CardSymbol[] =>
    symbols.filter((symbol) => usesOf(symbol.name, cards).length > 0 || cards.some((card) => quotesName(card, symbol.name)));

const contentOf = (symbol: CardSymbol): string => JSON.stringify(saveSymbols([{ ...symbol, name: '' }]));

/**
 * Brings `brought`, the symbols of shapes pasted from another workbook, into
 * `symbols`: one the same as one there is that one; one whose name another
 * has, looking otherwise, is named apart, and `cards`, the shapes pasted, place it by that name.
 * Answers the symbols named apart that a formula of `cards` names, which
 * then shows the one that was there.
 */
export const bringSymbols = (symbols: CardSymbol[], brought: readonly CardSymbol[], cards: readonly Card[]): string[] => {
    const apart: string[] = [];
    const renamed = new Map<string, string>();
    for (const symbol of brought) {
        const there = symbolNamed(symbols, symbol.name);
        const content = contentOf(symbol);
        if (there && contentOf(there) === content) continue;
        const same = there && symbols.find((each) => contentOf(each) === content);
        const name = same?.name ?? freshSymbolName(symbol.name, symbols);
        if (!same) symbols.push({ ...structuredClone(symbol), name });
        if (!there) continue;
        renamed.set(symbol.name.toLowerCase(), name);
        if (cards.some((card) => quotesName(card, symbol.name))) apart.push(symbol.name);
    }
    for (const card of cards) {
        const name = card.symbol && renamed.get(card.symbol.name.toLowerCase());
        if (name) card.symbol = { ...card.symbol!, name };
    }
    return apart;
};
