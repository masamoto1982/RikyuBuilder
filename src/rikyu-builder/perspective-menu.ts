// Perspective, in the shape menu, and the layers of the Sheet, in the empty
// canvas's (SPECIFICATION.md, Sheet): which vanishing points a shape has and
// how many lines run to them; and, once any shape has a perspective, whether
// the shapes and the perspectives are seen.

import { cardRect, type Card } from './card-model';
import { el } from './dom';
import { tr } from './menu-text';
import { freshPerspective, hasEdges, kindOfPerspective, LINE_COUNTS, PART_COUNTS, PERSPECTIVE_KINDS, type Perspective, type PerspectiveKind } from './perspective';
import { heldPerspectives, perspectiveAt, placedPerspective, placePerspective } from './perspective-placing';
import type { MenuEntry } from './popup-menu';

const kindName = (kind: PerspectiveKind): string =>
    (kind === 'edges' ? tr('From two edge lines') : kind === 1 ? tr('1 vanishing point') : tr('{n} vanishing points', { n: kind }));

/** Gives `card`, of `cards`, a perspective of `kind`, or none; one that had more points, or fewer, keeps those it can. */
export const setPerspective = (card: Card, cards: readonly Card[], kind: PerspectiveKind | null): void => {
    const was = placedPerspective(card, cards);
    // The shapes inside keep theirs where they lie, whichever shape they then go with.
    const settle = heldPerspectives(cards);
    delete card.perspective;
    const scene = perspectiveAt(card, cards);
    const fresh = kind === null ? undefined : freshPerspective(kind, cardRect(card), cardRect(scene ?? card), scene && placedPerspective(scene, cards));
    let next: Perspective | undefined = fresh;
    if (fresh && was && !hasEdges(fresh) && !hasEdges(was)) {
        // From one point to two, or back, the points themselves change; a third is only added or taken away.
        const keeps = was.points.length >= 2 && fresh.points.length >= 2;
        next = { ...was, points: keeps ? [...was.points.slice(0, 2), ...fresh.points.slice(2)] : fresh.points.map(([x]) => [x, was.points[0]![1]]) };
    }
    placePerspective(card, cards, next);
    settle(cards, card);
};

export interface PerspectiveChoice {
    /** The one shape chosen, or null where several are. */
    readonly card: Card | null;
    readonly cards: () => readonly Card[];
    /** The shape's perspective was changed. */
    readonly changed: () => void;
}

export const perspectiveEntry = ({ card, cards, changed }: PerspectiveChoice): MenuEntry => {
    if (!card) return { label: tr('Perspective'), disabled: true, title: tr('Choose one shape to give it vanishing points') };
    const own = card.perspective;
    const now = own ? kindOfPerspective(own) : null;
    const choice = (label: string, on: boolean, run: () => void): MenuEntry => ({ label: on ? `${label} ✓` : label, run: () => { run(); changed(); } });
    return {
        label: tr('Perspective'),
        title: tr('Lines to vanishing points, to draw by: on screen only, never printed'),
        detail: el('span', undefined, now === null ? '' : kindName(now)),
        side: [
            choice(tr('None'), now === null, () => setPerspective(card, cards(), null)),
            ...PERSPECTIVE_KINDS.map((kind) => choice(kindName(kind), kind === now, () => { if (kind !== now) setPerspective(card, cards(), kind); })),
            ...(own ? [
                'separator' as const,
                ...(hasEdges(own) ? PART_COUNTS : LINE_COUNTS).map((lines) => choice(tr(hasEdges(own) ? '{n} parts' : '{n} lines', { n: lines }), own.lines === lines, () => { card.perspective = { ...own, lines }; }))
            ] : [])
        ]
    };
};

/** A layer's item, ticked while it is seen. */
export const layerEntry = (label: string, title: string, shown: boolean, show: (on: boolean) => void): MenuEntry =>
    ({ label: `${label}${shown ? ' ✓' : ''}`, title, run: () => show(!shown) });
