// The perspective layer (SPECIFICATION.md, Sheet): the lines to the shapes'
// vanishing points, over the shapes and the canvas round the page, and, for
// the shape chosen, its horizon and the points to drag. The lines are all
// of one faint strength, in the shape and out of it, so the shape chosen is
// brought out instead by the others' blurring. It lies on the
// canvas, not on the page, so a point off the sheet is shown where it is,
// one out of sight by a mark at the canvas's edge, pointing to it and
// dragged as it is, and none of it is ever printed. Only the points take a
// press: everything else on the layer lets it through to what is under it.

import { cardRect, descendantsOf, enclosingRect, SQUARE, type Card, type Rect } from './card-model';
import { SVG_NS } from './dom';
import { formRings, ringsPath, type Point } from './drawing';
import { tr } from './menu-text';
import { edgeLines, fanLines, hasEdges, horizonOf, lineOver, offHorizon, vanishingPoints, type Segment } from './perspective';
import { dragEdge, dragPoint, heldPerspectives, perspectiveAt, placedPerspective } from './perspective-placing';

export interface PerspectiveHost {
    /** The canvas, which the layer covers. */
    readonly canvas: HTMLElement;
    /** The part of it that scrolls, where the page is seen. */
    readonly view: HTMLElement;
    /** The page. */
    readonly surface: HTMLElement;
    readonly zoom: () => number;
    /** The shapes of the page shown, or null while no perspective is to be seen. */
    readonly cards: () => readonly Card[] | null;
    /** The shape worked on, whose points are dragged; null while none is. */
    readonly chosen: () => Card | null;
    /** While a line is drawn: what the pen finds, by id, so what it has drawn since is known; no point is then in its way. */
    readonly drawing: () => ReadonlySet<string> | null;
    /** A point is taken hold of. */
    readonly taken: () => void;
    /** A point is being dragged, or was put back: what stands on the ground goes by it. */
    readonly moved: () => void;
    /** A point was dragged and let go: a change to keep. */
    readonly changed: () => void;
}

export interface PerspectiveLayer {
    /** Draws the layer as the page now lies; with `moving`, shapes of it as they are while dragged, their perspectives with them or, `stays`, left where they are. */
    readonly paint: (moving?: ReadonlyMap<string, Card>, stays?: boolean) => void;
}

/** How near the canvas's edge the mark of a point out of sight stands, in pixels of the screen. */
const EDGE = 24;
/** A mark this far from its point moves it as fast as the pointer; one further off, as much faster, so a far point is brought in by one drag. */
const AS_FAST = 300;

const svgEl = (tag: string, attributes: Readonly<Record<string, string | number>>, ...inside: Element[]): SVGElement => {
    const element = document.createElementNS(SVG_NS, tag);
    for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
    element.append(...inside);
    return element;
};

export const perspectiveLayer = (host: PerspectiveHost): PerspectiveLayer => {
    const layer = document.createElementNS(SVG_NS, 'svg');
    layer.setAttribute('class', 'canvas-perspective');
    layer.setAttribute('aria-hidden', 'true');
    host.canvas.append(layer);
    let dragging = false;

    /** Where the page's corner lies on the canvas, and the part of the canvas the page is seen in. */
    const lie = (): { readonly x: number; readonly y: number; readonly zoom: number; readonly view: Rect } => {
        const canvas = host.canvas.getBoundingClientRect();
        const page = host.surface.getBoundingClientRect();
        const view = host.view.getBoundingClientRect();
        return {
            x: page.left - canvas.left, y: page.top - canvas.top, zoom: host.zoom(),
            view: { x: view.left - canvas.left, y: view.top - canvas.top, width: host.view.clientWidth, height: host.view.clientHeight }
        };
    };

    /** Follows a drag from the press `event`: `move` is given how far the pointer went, in pixels of the page. */
    const follow = (event: PointerEvent, move: (dx: number, dy: number, held: boolean) => void): void => {
        event.preventDefault();
        event.stopPropagation();
        if (event.button !== 0 || dragging) return;
        dragging = true;
        host.taken();
        const cards = host.cards() ?? [];
        const before = cards.map((card) => card.perspective);
        let moved = false;
        const onMove = (now: PointerEvent): void => {
            if (now.pointerId !== event.pointerId) return;
            moved = true;
            move((now.clientX - event.clientX) / host.zoom(), (now.clientY - event.clientY) / host.zoom(), now.shiftKey);
            host.moved();
            paint();
        };
        const onUp = (last: PointerEvent): void => {
            if (last.pointerId !== event.pointerId) return;
            dragging = false;
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
            window.removeEventListener('pointercancel', onUp);
            if (last.type === 'pointercancel') {
                cards.forEach((card, index) => {
                    if (before[index]) card.perspective = before[index];
                });
                host.moved();
                paint();
            } else if (moved) host.changed();
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
    };

    /** Blurs every shape of the page but `card`, what is in it, the lines drawn free on it, and what the pen has drawn; or, given none, no shape. */
    const bringOut = (card: Card | null | undefined, cards: readonly Card[]): void => {
        if (!card) {
            host.surface.classList.remove('has-perspective');
            host.surface.querySelectorAll('.card.is-brought-out').forEach((each) => each.classList.remove('is-brought-out'));
            return;
        }
        host.surface.classList.add('has-perspective');
        const found = host.drawing();
        const box = cardRect(card);
        const drawnOn = (each: Card): boolean => {
            const own = cardRect(each);
            return !!each.line?.free && own.x >= box.x && own.y >= box.y && own.x + own.width <= box.x + box.width && own.y + own.height <= box.y + box.height;
        };
        const sharp = new Set([card, ...descendantsOf(card, cards), ...cards.filter((each) => drawnOn(each) || (found && !found.has(each.id)))].map((each) => each.id));
        host.surface.querySelectorAll<HTMLElement>('.card').forEach((each) => each.classList.toggle('is-brought-out', sharp.has(each.dataset.card ?? '')));
    };

    const paint = (moving?: ReadonlyMap<string, Card>, stays = false): void => {
        const given = host.cards();
        if (!given?.some((card) => card.perspective)) {
            layer.replaceChildren();
            bringOut(null, []);
            return;
        }
        const cards = moving ? given.map((card) => ({ ...(moving.get(card.id) ?? card) })) : given;
        if (moving && stays) heldPerspectives(given)(cards);
        const { x: left, y: top, zoom, view } = lie();
        const onCanvas = ([x, y]: Point): Point => [left + x * zoom, top + y * zoom];
        const line = ([from, to]: Segment, kind: string): SVGElement => {
            const [[x1, y1], [x2, y2]] = [onCanvas(from), onCanvas(to)];
            return svgEl('line', { class: kind, x1, y1, x2, y2 });
        };
        const chosen = host.chosen();
        const now = chosen && cards.find((card) => card.id === chosen.id);
        const held = now && perspectiveAt(now, cards);
        bringOut(held && now, cards);
        const clips: SVGElement[] = [];
        const clip = (shape: SVGElement): string => {
            clips.push(svgEl('clipPath', { id: `perspective-${clips.length}` }, shape));
            return `url(#perspective-${clips.length - 1})`;
        };
        const seen = clip(svgEl('rect', { ...view }));
        const drawn: SVGElement[] = [];
        const handles: SVGElement[] = [];
        for (const card of held ? [held] : cards) {
            const placed = placedPerspective(card, cards);
            if (!placed) continue;
            const box = cardRect(card);
            const from = vanishingPoints(placed);
            const lines: (readonly [Segment, string])[] = hasEdges(placed)
                ? edgeLines(placed, box).map((each) => [each, ORDER[0]])
                : from.flatMap((point, at) => fanLines(point, box, placed.lines, placed.tilt).map((each) => [each, ORDER[at]!] as const));
            if (card !== held) {
                // Seen within the shape's outline, and within what the shape lies in.
                const outline = svgEl('path', { d: ringsPath(formRings(card), box.width, box.height), 'clip-rule': 'evenodd', transform: `translate(${left + box.x * zoom} ${top + box.y * zoom}) scale(${zoom})` });
                const inside = svgEl('g', { 'clip-path': clip(outline) }, ...lines.map(([each, order]) => line(each, `perspective-line ${order}`)));
                const around = enclosingRect(card, cards);
                drawn.push(around
                    ? svgEl('g', { 'clip-path': clip(svgEl('rect', { x: left + around.x * zoom, y: top + around.y * zoom, width: around.width * zoom, height: around.height * zoom })) }, inside)
                    : inside);
                continue;
            }
            // The chosen shape's run on to their vanishing point, wherever it lies.
            const horizon = hasEdges(placed) ? null : horizonOf(placed);
            for (const [each, order] of lines) {
                // The horizon is drawn once, by itself: lines lying over one another would show stronger.
                if (horizon && Math.hypot(...offHorizon(horizon, each[0])) + Math.hypot(...offHorizon(horizon, each[1])) < 1e-3) continue;
                const whole = lineOver(each, box, hasEdges(placed) ? [...placed.edges, ...from] : [each[0]]);
                if (whole) drawn.push(line(whole, `perspective-line ${order}`));
            }
            if (hasEdges(placed)) {
                const [a, b, c, d] = placed.edges;
                drawn.push(line([a, c], 'perspective-upright'), line([b, d], 'perspective-upright'));
                placed.edges.forEach((end, index) => handles.push(endHandle(card, index, end, onCanvas(end))));
            } else {
                const { through: [hx, hy], tilt } = horizonOf(placed);
                const [ux, uy] = [Math.cos((tilt * Math.PI) / 180), Math.sin((tilt * Math.PI) / 180)];
                const reach = (view.width + view.height) / zoom + Math.hypot(hx, hy) + 2000;
                drawn.push(line([[hx - ux * reach, hy - uy * reach], [hx + ux * reach, hy + uy * reach]], 'perspective-horizon'));
            }
            from.forEach((point, at) => handles.push(pointHandle(card, at, point, onCanvas(point), view, zoom, !hasEdges(placed))));
        }
        layer.replaceChildren(svgEl('defs', {}, ...clips), svgEl('g', { 'clip-path': seen }, ...drawn, ...(host.drawing() ? [] : handles)));
    };

    /** An end of an edge line, to drag. */
    const endHandle = (card: Card, index: number, end: Point, [x, y]: Point): SVGElement => {
        const handle = svgEl('g', { class: 'perspective-end', 'data-at': index }, svgEl('circle', { class: 'perspective-reach', cx: x, cy: y, r: 16 }), svgEl('circle', { cx: x, cy: y, r: 7 }));
        handle.addEventListener('pointerdown', (event) => follow(event as PointerEvent, (dx, dy) => dragEdge(card, host.cards() ?? [], index, [Math.round(end[0] + dx), Math.round(end[1] + dy)])));
        return handle;
    };
    /** A vanishing point, or the mark of one out of sight, with how many squares off it is; dragged, but for one two edge lines give. */
    const pointHandle = (card: Card, index: number, point: Point, [x, y]: Point, view: Rect, zoom: number, drags: boolean): SVGElement => {
        const shown: Point = [
            Math.max(view.x + EDGE, Math.min(view.x + view.width - EDGE, x)),
            Math.max(view.y + EDGE, Math.min(view.y + view.height - EDGE, y))
        ];
        const off = Math.hypot(x - shown[0], y - shown[1]);
        const parts = [svgEl('circle', { class: 'perspective-reach', cx: shown[0], cy: shown[1], r: 18 })];
        // Just past the edge, a point would be a mark over itself: there it is still the point.
        if (off > 1) {
            const way = (Math.atan2(y - shown[1], x - shown[0]) * 180) / Math.PI;
            const last = shown[0] > view.x + view.width / 2;
            const text = svgEl('text', { x: shown[0] + (last ? -18 : 18), y: shown[1] - 14, 'text-anchor': last ? 'end' : 'start' });
            text.textContent = tr('{n} squares off', { n: Math.round(off / zoom / SQUARE) });
            parts.push(svgEl('path', { d: 'M14 0L-7 -11V11Z', transform: `translate(${shown[0]} ${shown[1]}) rotate(${way})` }), text);
        } else parts.push(svgEl('circle', { cx: shown[0], cy: shown[1], r: 7 }));
        const handle = svgEl('g', { class: `perspective-point ${ORDER[index]}${off > 1 ? ' is-off' : ''}${drags ? '' : ' is-given'}`, 'data-at': index }, ...parts);
        if (drags) {
            const faster = Math.max(1, off / AS_FAST);
            handle.addEventListener('pointerdown', (event) => follow(event as PointerEvent, (dx, dy, level) =>
                // Across the horizon a far point still goes as the pointer does, so the horizon is set finely.
                dragPoint(card, host.cards() ?? [], index, [Math.round(point[0] + dx * faster), Math.round(point[1] + dy * (index < 2 ? 1 : faster))], level)));
        }
        return handle;
    };
    return { paint };
};

/** Each vanishing point's colour, by its place. */
const ORDER = ['is-first', 'is-second', 'is-third'] as const;
