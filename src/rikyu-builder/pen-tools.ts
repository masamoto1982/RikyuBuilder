// Select and Draw (SPECIFICATION.md, Sheet): two buttons over the canvas,
// one of them always pressed, so that what a press on the page does is always
// seen, and Select always leads back to where the app starts: nothing being
// drawn, nothing chosen. A stylus draws whichever is pressed.

import { el } from './dom';
import { ICONS, strokeIcon } from './icons';
import { tr } from './menu-text';
import type { MenuEntry } from './popup-menu';

export interface PenTools {
    readonly element: HTMLElement;
    /** The same two as menu items, the one in use ticked. */
    readonly entries: (drawing: boolean) => MenuEntry[];
    readonly show: (drawing: boolean) => void;
}

export const penTools = (select: () => void, draw: () => void): PenTools => {
    const element = el('div', 'canvas-pen');
    const tools = [
        { icon: ICONS.select, run: select, draws: false, label: () => tr('Select'), title: () => tr('Back to the start: nothing is being drawn and nothing is chosen, and a press chooses and moves shapes') },
        { icon: ICONS.stroke, run: draw, draws: true, label: () => tr('Draw'), title: () => tr('Every drag draws a line, until Select is pressed: back at its start, a line closes into a shape. Shift holds it level, upright or at 45°') }
    ].map((tool) => {
        const button = el('button', 'canvas-tool');
        button.type = 'button';
        // The word beside the icon, which a phone leaves out.
        const word = el('span', 'canvas-pen-word');
        button.append(strokeIcon(tool.icon, 18), word);
        button.addEventListener('click', tool.run);
        element.append(button);
        return { ...tool, button, word };
    });
    return {
        element,
        entries: (drawing) => tools.map(({ icon, run, draws, label, title }) => ({ label: `${label()}${draws === drawing ? ' ✓' : ''}`, icon: strokeIcon(icon, 16), title: title(), run })),
        show: (drawing) => {
            for (const { button, word, draws, label, title } of tools) {
                // Named as it is shown, in the menus' language of the time.
                button.setAttribute('aria-label', label());
                word.textContent = label();
                button.title = `${label()}: ${title()}`;
                button.setAttribute('aria-pressed', String(draws === drawing));
            }
        }
    };
};

/** Whether a press is a stylus's, to draw with: on the page or a shape, not on a control or a handle, which it works as a mouse does. */
export const drawsByStylus = (event: PointerEvent): boolean =>
    event.pointerType === 'pen' && event.button === 0 && event.isTrusted &&
    !(event.target as Element).closest('.card-handle, .card-check, .card-drop, .card-button, .card-square, .card-range, input, textarea, button');
