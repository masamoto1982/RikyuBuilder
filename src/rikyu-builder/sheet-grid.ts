// Grid paper under the shapes while Show grid is on (SPECIFICATION.md,
// Sheet), a setting the workbook keeps and the page prints. Not plain
// squares: a dot where each square's lines cross (8 pixels, where shapes
// snap), a dotted line every 4 squares (32) and a pale line every 8 (64).
// The inner trim is not drawn.

import { pageRect, pageTrim, SQUARE, type Orientation } from './card-model';
import { SVG_NS } from './dom';

const gridOf = (orientation: Orientation): SVGSVGElement => {
    const gridLayer = document.createElementNS(SVG_NS, 'svg');
    gridLayer.setAttribute('class', 'canvas-grid');
    gridLayer.setAttribute('aria-hidden', 'true');
    const { width, height } = pageRect(orientation);
    gridLayer.setAttribute('width', String(width));
    gridLayer.setAttribute('height', String(height));
    gridLayer.setAttribute('viewBox', `0 0 ${width} ${height}`);
    const parts: string[] = [];
    const line = (x1: number, y1: number, x2: number, y2: number, kind: string): void => {
        parts.push(`<line class="${kind}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`);
    };
    // Laid out from the inner trim, inside it, so whole blocks of 8 squares fill it and nothing is drawn at the edge.
    const trim = pageTrim(orientation);
    const [left, top, right, bottom] = [trim.x, trim.y, width - trim.x, height - trim.y];
    const dots: string[] = [];
    for (let y = top + SQUARE; y < bottom; y += SQUARE) {
        for (let x = left + SQUARE; x < right; x += SQUARE) {
            if ((x - left) % (4 * SQUARE) !== 0 && (y - top) % (4 * SQUARE) !== 0) dots.push(`M${x} ${y}h0`);
        }
    }
    parts.push(`<path class="grid-dot" d="${dots.join('')}"/>`);
    for (let x = left + 4 * SQUARE; x < right; x += 4 * SQUARE) line(x, top, x, bottom, (x - left) % (8 * SQUARE) === 0 ? 'grid-pale' : 'grid-dotted');
    for (let y = top + 4 * SQUARE; y < bottom; y += 4 * SQUARE) line(left, y, right, y, (y - top) % (8 * SQUARE) === 0 ? 'grid-pale' : 'grid-dotted');
    gridLayer.innerHTML = parts.join('');
    return gridLayer;
};

/** Gives each page its grid, drawn again only when the page stands the other way. */
export const sheetGrids = (): ((on: HTMLElement, orientation: Orientation) => SVGSVGElement) => {
    const gridLayers = new WeakMap<HTMLElement, { readonly orientation: Orientation; readonly layer: SVGSVGElement }>();
    return (on, orientation) => {
        const kept = gridLayers.get(on);
        if (kept?.orientation === orientation) return kept.layer;
        const layer = gridOf(orientation);
        gridLayers.set(on, { orientation, layer });
        return layer;
    };
};
