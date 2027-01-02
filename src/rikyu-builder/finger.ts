// What a finger is told, and not told (SPECIFICATION.md, The app): a screen
// touched has no pointer resting on things, so a tooltip there is opened by a
// press held, or by a control taking the keyboard, and lies over the little
// there is to see. While fingers work the page its tooltips are kept for
// assistive technology alone; a mouse brings them back.

/** Where a tooltip's text waits while fingers work the page. */
const KEPT = 'data-tooltip';

/** Whether the page was last worked with a finger, or has no mouse to be worked with. */
export const byFinger = (): boolean => document.documentElement.dataset.finger !== undefined;

const around = (target: EventTarget | null, attribute: string): Element[] => {
    const found: Element[] = [];
    for (let each = target instanceof Element ? target.closest(`[${attribute}]`) : null; each; each = each.parentElement?.closest(`[${attribute}]`) ?? null) found.push(each);
    return found;
};

/** Takes the tooltips off `target` and what it lies in, leaving what they say as its description. */
export const hushTooltips = (target: EventTarget | null): void => {
    for (const each of around(target, 'title')) {
        const text = each.getAttribute('title')!;
        each.removeAttribute('title');
        if (text === '') continue;
        each.setAttribute(KEPT, text);
        each.setAttribute('aria-description', text);
    }
};

/** Gives `target` and what it lies in their tooltips back, but one written anew meanwhile. */
export const restoreTooltips = (target: EventTarget | null): void => {
    for (const each of around(target, KEPT)) {
        if (!each.hasAttribute('title')) each.setAttribute('title', each.getAttribute(KEPT)!);
        each.removeAttribute(KEPT);
        each.removeAttribute('aria-description');
    }
};

/** Follows what the page is worked with from here on. */
export const watchFingers = (): void => {
    const root = document.documentElement;
    const work = (finger: boolean): void => {
        if (finger) root.dataset.finger = '';
        else delete root.dataset.finger;
    };
    work(typeof window.matchMedia === 'function' && window.matchMedia('(hover: none)').matches);
    window.addEventListener('pointerdown', (event) => {
        work(event.pointerType === 'touch');
        if (byFinger()) hushTooltips(event.target);
    }, { capture: true });
    window.addEventListener('pointerover', (event) => {
        if (event.pointerType === 'mouse') restoreTooltips(event.target);
    }, { capture: true });
    window.addEventListener('focusin', (event) => {
        if (byFinger()) hushTooltips(event.target);
    }, { capture: true });
    // Walked with a keyboard, the page shows where the keyboard is.
    window.addEventListener('keydown', (event) => {
        if (event.key === 'Tab' || event.key.startsWith('Arrow')) work(false);
    }, { capture: true });
};
