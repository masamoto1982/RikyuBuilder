// The pen (SPECIFICATION.md, Sheet): a button over the canvas that turns
// drawing on and off, and beside it, while it is on, one that holds lines
// straight as Shift does, for a hand with no keyboard. A stylus draws
// whether it is on or not.

import { el } from './dom';
import { ICONS, strokeIcon } from './icons';
import { tr } from './menu-text';

export interface PenTools {
    readonly element: HTMLElement;
    /** Whether lines are held straight without Shift. */
    readonly straight: () => boolean;
    readonly show: (on: boolean) => void;
}

export const penTools = (toggle: () => void): PenTools => {
    const element = el('div', 'canvas-pen');
    const button = (icon: string, run: () => void): HTMLButtonElement => {
        const made = el('button', 'canvas-tool');
        made.type = 'button';
        made.append(strokeIcon(icon, 18));
        made.addEventListener('click', run);
        return made;
    };
    let held = false;
    const pen = button(ICONS.stroke, toggle);
    const hold = button(ICONS.straight, () => {
        held = !held;
        hold.setAttribute('aria-pressed', String(held));
    });
    hold.setAttribute('aria-pressed', 'false');
    const show = (on: boolean): void => {
        // Named as it is shown, in the menus' language of the time.
        pen.setAttribute('aria-label', tr('Pen'));
        pen.title = tr('Draws lines until it is turned off: back at its start, a line closes into a shape');
        hold.setAttribute('aria-label', tr('Straight lines'));
        hold.title = tr('Level, upright and 45° lines only, as with Shift held');
        pen.setAttribute('aria-pressed', String(on));
        hold.hidden = !on;
    };
    show(false);
    element.append(pen, hold);
    return { element, straight: () => held, show };
};

/** Whether a press is a stylus's, to draw with: on the page or a shape, not on a control or a handle, which it works as a mouse does. */
export const drawsByStylus = (event: PointerEvent): boolean =>
    event.pointerType === 'pen' && event.button === 0 && event.isTrusted &&
    !(event.target as Element).closest('.card-handle, .card-check, .card-drop, .card-button, .card-square, .card-range, input, textarea, button');
