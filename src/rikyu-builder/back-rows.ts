// What the paper itself is set to, on a back (SPECIFICATION.md, Sheet): the
// items of the right-click menus that are of the sheet or of the shape as
// paper (what lies under the work, how it is bound, the lines to draw by),
// laid out as a row of buttons, in the menus' own words and language.

import { el } from './dom';
import { englishOf } from './menu-text';
import type { MenuEntry } from './popup-menu';

/** The empty canvas's items that lie under the work, and those of the book, as the menus name them in English. */
export const UNDERLAY = /^Show (grid|names|shapes|perspective)$/u;
export const BINDING = /^Bind on the right$/u;

const TICK = / ✓$/u;

/** A button for each of `entries` that does something at once, and is named by `named` if given; a ticked one is pressed. */
export const entryButtons = (entries: readonly MenuEntry[], named?: RegExp): HTMLButtonElement[] =>
    entries.flatMap((entry) => {
        if (entry === 'separator' || !entry.run) return [];
        const label = entry.label.replace(TICK, '');
        if (named && !named.test(englishOf(label))) return [];
        const button = el('button', 'btn sheet-back-btn', label);
        button.type = 'button';
        button.title = entry.title ?? label;
        button.setAttribute('aria-pressed', String(TICK.test(entry.label)));
        button.addEventListener('click', entry.run);
        return [button];
    });
