// Select and Draw (SPECIFICATION.md, Sheet): what a press on the page does,
// offered on the panel's brush and in the empty canvas's menu. The canvas
// itself is left clear, but that while lines are drawn Select stands over it,
// so that drawing is never under way unseen and one press always ends it. A
// stylus draws whichever is pressed.

import { el } from './dom';
import { ICONS, strokeIcon } from './icons';
import { tr } from './menu-text';
import type { MenuEntry } from './popup-menu';

export interface PenTools {
    /** Select, over the canvas, seen only while lines are drawn. */
    readonly element: HTMLElement;
    /** The two as menu items, the one in use ticked. */
    readonly entries: (drawing: boolean) => MenuEntry[];
    readonly show: (drawing: boolean) => void;
}

const selectTitle = (): string => tr('Back to the start: nothing is being drawn and nothing is chosen, and a press chooses and moves shapes');
const drawTitle = (): string => tr('Every drag draws a line, until Select is pressed: back at its start, a line closes into a shape. Shift holds it level, upright or at 45°');

export const penTools = (select: () => void, draw: () => void): PenTools => {
    const element = el('div', 'canvas-pen');
    element.hidden = true;
    const button = el('button', 'canvas-tool');
    button.type = 'button';
    // The word beside the icon, which a phone leaves out.
    const word = el('span', 'canvas-pen-word');
    button.append(strokeIcon(ICONS.select, 18), word);
    button.addEventListener('click', select);
    element.append(button);
    return {
        element,
        entries: (drawing) => [
            { label: `${tr('Select')}${drawing ? '' : ' ✓'}`, icon: strokeIcon(ICONS.select, 16), title: selectTitle(), run: select },
            { label: `${tr('Draw')}${drawing ? ' ✓' : ''}`, icon: strokeIcon(ICONS.stroke, 16), title: drawTitle(), run: draw }
        ],
        show: (drawing) => {
            element.hidden = !drawing;
            // Named as it is shown, in the menus' language of the time.
            word.textContent = tr('Select');
            button.setAttribute('aria-label', tr('Select'));
            button.title = `${tr('Select')}: ${selectTitle()}`;
        }
    };
};

/** Whether a press is a stylus's, to draw with: on the page or a shape, not on a control or a handle, which it works as a mouse does. */
export const drawsByStylus = (event: PointerEvent): boolean =>
    event.pointerType === 'pen' && event.button === 0 && event.isTrusted &&
    !(event.target as Element).closest('.card-handle, .card-check, .card-drop, .card-button, .card-square, .card-range, input, textarea, button');
