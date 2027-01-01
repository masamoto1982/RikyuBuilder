// A shape's fill on the page: its colour behind everything in its cell, and,
// where it is filled with a pattern (tones.ts), a layer over that colour and
// under the shape's image and value, cut with the cell to its outline. The
// layer is drawn in lines, not in pixels, so it stays sharp enlarged and
// printed; a shape only moved shows another stretch of the same picture, so
// no dot is worked out again while it follows the pointer.

import { SVG_NS } from './dom';
import { groundColor, isPattern, LIMITS, patternPath, samePlace, type Box, type CardFill, type Pattern } from './tones';
import { cssColor } from './card-model';

/** What of a pattern is drawn for a shape at `box`, and the stretch of it that shows. */
export const patternView = (pattern: Pattern, box: Box): { readonly drawn: Box; readonly window: Box; readonly view: string } => {
    const { width, height } = box;
    const from = 'tone' in pattern ? samePlace(pattern, box.x, box.y) : { x: 0, y: 0 };
    const view = `${from.x} ${from.y} ${width} ${height}`;
    const drawn = { ...from, width, height };
    // Lines lie as their box does, and a tone that runs from one density to another changes along it.
    if (!('tone' in pattern) || typeof pattern.density !== 'number') return { drawn, window: drawn, view };
    // An even tone is drawn a step of its lattice past the box, to serve wherever the shape is.
    const more = Math.ceil(pattern.pitch * Math.SQRT2);
    const all = { x: -more, y: -more, width: width + 2 * more, height: height + 2 * more };
    return { drawn: all, window: all, view };
};

/** An SVG picture of `pattern` filling `box`. */
const patternSvg = (pattern: Pattern): { readonly svg: SVGSVGElement; readonly lay: (box: Box) => void } => {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('fill', cssColor(pattern.color));
    svg.append(path);
    let laid = '';
    return {
        svg,
        lay: (box) => {
            const { drawn, window, view } = patternView(pattern, box);
            svg.setAttribute('viewBox', view);
            const now = JSON.stringify(drawn);
            if (now === laid) return;
            laid = now;
            path.setAttribute('d', patternPath(pattern, drawn, window));
        }
    };
};

/** A small picture of `fill` for a menu, `side` pixels of the page square. */
export const patternSample = (pattern: Pattern, side: number): SVGSVGElement => {
    const { svg, lay } = patternSvg('tone' in pattern ? { ...pattern, pitch: Math.max(LIMITS.pitch[0], Math.min(pattern.pitch, side / 4)) } : { ...pattern, count: Math.min(pattern.count, 16) });
    svg.setAttribute('class', 'canvas-pattern-sample');
    svg.style.backgroundColor = groundColor(pattern);
    lay({ x: 0, y: 0, width: side, height: side });
    return svg;
};

interface Layer {
    readonly key: string;
    readonly svg: SVGSVGElement;
    readonly lay: (box: Box) => void;
}

export interface FillLayers {
    /** Notes that the shape `element` is at `box` on its page, and lays its pattern there. */
    place(element: Element, box: Box): void;
    /** Fills `cell`, the cell of the shape `element`. */
    paint(element: Element, cell: HTMLElement, fill: CardFill): void;
}

export const fillLayers = (): FillLayers => {
    const boxes = new WeakMap<Element, Box>();
    const layers = new WeakMap<Element, Layer>();
    return {
        place: (element, box) => {
            boxes.set(element, box);
            layers.get(element)?.lay(box);
        },
        paint: (element, cell, fill) => {
            cell.style.backgroundColor = groundColor(fill);
            const before = layers.get(element);
            const box = boxes.get(element);
            const key = isPattern(fill) ? JSON.stringify(fill) : null;
            if (before && before.key === key && before.svg.parentNode === cell) return;
            before?.svg.remove();
            layers.delete(element);
            if (!isPattern(fill) || key === null || !box) return;
            const { svg, lay } = patternSvg(fill);
            svg.setAttribute('class', 'card-pattern');
            lay(box);
            cell.prepend(svg);
            layers.set(element, { key, svg, lay });
        }
    };
};
