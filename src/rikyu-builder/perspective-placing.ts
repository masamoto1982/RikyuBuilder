// Where the shapes' perspectives lie on their sheet (SPECIFICATION.md,
// Sheet). A perspective is kept from the top-left of the shape it goes with:
// the nearest shape round its own that has one, whose picture its own is a
// part of, else its own shape. So a frame moved takes along the vanishing
// points of all that is drawn in it, and a thing moved within the frame
// leaves its own where they are, as a thing moved without being turned keeps
// its vanishing points. The horizon is the frame's, for all in it.

import { ancestorsOf, type Card } from './card-model';
import { turner, type Point, type Turn } from './drawing';
import { draggedEdge, hasEdges, horizonOf, horizonStep, offHorizon, shifted, standOn, turnedPerspective, type Horizon, type Perspective, type PointsPerspective } from './perspective';

const sceneOf = (card: Card, cards: readonly Card[]): Card | undefined => ancestorsOf(card, cards).find((each) => each.perspective);
/** The shape whose perspective `card` is drawn in: itself, or the nearest round it that has one. */
export const perspectiveAt = (card: Card, cards: readonly Card[]): Card | undefined => (card.perspective ? card : sceneOf(card, cards));

/** The horizon of the picture `card` is in, where it can stand on its ground: that of the nearest shape round it that has a perspective, unless two edge lines give that. */
export const horizonRound = (card: Card, cards: readonly Card[]): Horizon | null => {
    const scene = sceneOf(card, cards);
    const placed = scene && placedPerspective(scene, cards);
    return placed && !hasEdges(placed) ? horizonOf(placed) : null;
};
/** Where the foot of `card`, a symbol standing, is on the page. */
export const footOf = ({ x, y, symbol }: Card): Point | null => (symbol?.stands ? [x + symbol.stands.foot[0], y + symbol.stands.foot[1]] : null);

/** `card`'s perspective as it lies on the page, on the horizon it shares. */
export const placedPerspective = (card: Card, cards: readonly Card[]): Perspective | undefined => {
    if (!card.perspective) return undefined;
    const scene = sceneOf(card, cards);
    const { x, y } = scene ?? card;
    const own = shifted(card.perspective, x, y);
    const around = scene && placedPerspective(scene, cards);
    return around && !hasEdges(around) && !hasEdges(own) ? standOn(own, horizonOf(around)) : own;
};

/** Gives `card` the perspective `placed` on the page, or none. */
export const placePerspective = (card: Card, cards: readonly Card[], placed: Perspective | undefined): void => {
    if (!placed) {
        delete card.perspective;
        return;
    }
    const { x, y } = sceneOf(card, cards) ?? card;
    card.perspective = shifted(placed, -x, -y);
};

/**
 * Notes where every perspective of `cards` lies; called with the shapes as
 * they then are, what is given back lays each there again, whatever moved
 * their corners or what they are inside in between: a shape stretched, put
 * into another or taken out. With `turning`, those that go with the shapes
 * turned are turned with them. `except` keeps what it has been given since.
 */
export const heldPerspectives = (cards: readonly Card[], turning?: { readonly cards: readonly Card[]; readonly how: Turn }): ((now: readonly Card[], except?: Card) => void) => {
    const move = turning && turner(turning.cards, turning.how);
    const held = new Map<string, Perspective>();
    for (const card of cards) {
        const placed = placedPerspective(card, cards);
        if (!placed) continue;
        const turns = move && turning.cards.includes(sceneOf(card, cards) ?? card);
        held.set(card.id, turns ? turnedPerspective(placed, move, turning.how) : placed);
    }
    return (now, except) => {
        for (const card of now) {
            const placed = card === except ? undefined : held.get(card.id);
            if (placed) placePerspective(card, now, placed);
        }
    };
};

/** `chosen`, some of `cards`, about to be copied apart from the rest: each perspective then goes with a shape copied too. */
export const takenApart = (chosen: readonly Card[], cards: readonly Card[]): Card[] => {
    const ids = new Set(chosen.map((card) => card.id));
    const settle = heldPerspectives(cards);
    const apart = chosen.map((card): Card => {
        if (card.parent === undefined || ids.has(card.parent)) return { ...card };
        const { parent: _parent, ...alone } = card;
        return alone;
    });
    settle(apart);
    return apart;
};

/** The shape whose horizon `card`'s vanishing points stand on. */
const horizonHolder = (card: Card, cards: readonly Card[]): Card => {
    const scene = sceneOf(card, cards);
    return scene?.perspective && !hasEdges(scene.perspective) ? horizonHolder(scene, cards) : card;
};

/**
 * Drags the vanishing point `index` of `card` to `to` on the page: one of
 * the first two takes the horizon along, for every shape that shares it, or
 * with `level` slides along it; the third goes where it is put. The horizon
 * stops short of the feet of what stands on the ground it is the end of.
 */
export const dragPoint = (card: Card, cards: readonly Card[], index: number, to: Point, level: boolean): void => {
    const placed = placedPerspective(card, cards);
    if (!placed || hasEdges(placed) || !placed.points[index]) return;
    if (index < 2) {
        const holder = horizonHolder(card, cards);
        const feet = cards.flatMap((each) => {
            const foot = footOf(each);
            const scene = foot && sceneOf(each, cards);
            return scene && horizonHolder(scene, cards) === holder ? [foot] : [];
        });
        const [dx, dy] = level ? [0, 0] : horizonStep(horizonOf(placed), offHorizon(horizonOf(placed), to), feet);
        const around = placedPerspective(holder, cards) as PointsPerspective;
        placePerspective(holder, cards, { ...around, points: around.points.map((point, at) => (at < 2 ? [point[0] + dx, point[1] + dy] as const : point)) });
    }
    const now = placedPerspective(card, cards) as PointsPerspective;
    const points = now.points.map((point, at) => (at === index ? to : point));
    // Put on the horizon as it now lies, which the other point and the line's lean give.
    placePerspective(card, cards, index < 2 ? standOn({ ...now, points }, horizonOf(now)) : { ...now, points });
};

/** Drags the end `index` of `card`'s edge lines to `to` on the page, as far as the ends stay apart. */
export const dragEdge = (card: Card, cards: readonly Card[], index: number, to: Point): void => {
    const placed = placedPerspective(card, cards);
    const edges = placed && hasEdges(placed) ? draggedEdge(placed.edges, index, to) : null;
    if (placed && edges) placePerspective(card, cards, { ...placed, edges } as Perspective);
};
