// The sheets shown round the one worked on (SPECIFICATION.md, The app): each
// drawn as it is, on a page of its own beside the shown sheet's, and taken
// by a press anywhere on it. Where they lie is `page-turning.ts`'s; what is
// on them is drawn by the workspace, as the shown sheet is.

import { el } from './dom';
import type { SheetSpread } from './page-turning';

/** One sheet beside the shown one: the page its shapes are drawn on. */
export interface NeighbourPage {
    readonly index: number;
    readonly surface: HTMLElement;
}

export interface SheetNeighbours {
    /** Holds every neighbour, cut to the canvas, so a page running past its edge makes nothing to scroll to. */
    readonly layer: HTMLElement;
    /** The pages shown now. */
    readonly pages: () => readonly NeighbourPage[];
    /** Lays the pages of `others`, each of the size `page`, beside `shown`, the shown sheet's page, drawn `zoom` times its size; those no longer shown go. */
    readonly place: (others: SheetSpread['others'], page: { readonly width: number; readonly height: number }, shown: HTMLElement, zoom: number) => void;
    /** The place among the sheets of the page pressed, or null for a press on none. */
    readonly pressed: (target: EventTarget | null) => number | null;
}

export const sheetNeighbours = (): SheetNeighbours => {
    const layer = el('div', 'canvas-neighbours');
    // Every sheet is reached by the turn buttons and the list of sheets; these are for the eye and the pointer.
    layer.setAttribute('aria-hidden', 'true');
    const shownNow = new Map<number, { readonly holder: HTMLElement; readonly surface: HTMLElement }>();
    return {
        layer,
        pages: () => [...shownNow].map(([index, { surface }]) => ({ index, surface })),
        place: (others, { width, height }, shown, zoom) => {
            const wanted = new Set(others.map((each) => each.index));
            for (const [index, { holder }] of shownNow) {
                if (wanted.has(index)) continue;
                holder.remove();
                shownNow.delete(index);
            }
            if (others.length === 0) return;
            const from = layer.getBoundingClientRect();
            const at = shown.getBoundingClientRect();
            for (const { index, x, whole } of others) {
                let page = shownNow.get(index);
                if (!page) {
                    page = { holder: el('div', 'canvas-neighbour'), surface: el('div', 'canvas-surface') };
                    // Nothing on it is used until its sheet is the one worked on: the press is the page's.
                    page.surface.inert = true;
                    page.holder.append(page.surface);
                    layer.append(page.holder);
                    shownNow.set(index, page);
                }
                const { holder, surface } = page;
                holder.dataset.sheet = String(index);
                holder.classList.toggle('is-whole', whole);
                Object.assign(holder.style, { left: `${at.left - from.left + x * zoom}px`, top: `${at.top - from.top}px` });
                Object.assign(surface.style, { width: `${width}px`, height: `${height}px`, zoom: String(zoom) });
                surface.style.setProperty('--zoom', String(zoom));
            }
        },
        pressed: (target) => {
            const holder = target instanceof Element ? target.closest<HTMLElement>('.canvas-neighbour') : null;
            return holder && layer.contains(holder) ? Number(holder.dataset.sheet) : null;
        }
    };
};
