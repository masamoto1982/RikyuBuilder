// The dialogs of the workbook's symbols (SPECIFICATION.md, Sheet): the one
// that registers the chosen shapes under a name, and the list a symbol is
// placed from, found by its name, edited, renamed and deleted in. What a symbol is and may be is
// symbols.ts's; what each press does is the workspace's, which opens them
// from its menus.

import { composing, el, keepInWindow } from './dom';
import { ICONS, strokeIcon } from './icons';
import { tr } from './menu-text';
import type { SideMenu } from './popup-menu';
import { artOf, paintSymbol, type PictureOf } from './symbol-art';
import { DEFAULT_BASE, type CardSymbol } from './symbols';
import { nameHolds, SEARCHED_FROM } from './symbol-search';

type Base = readonly [number, number];
/** The nine base points offered, over the picture: its corners, the middles of its edges and its middle. */
const PLACES: readonly (readonly [string, number])[] = [['top', 0], ['middle', 0.5], ['bottom', 1]];
const SIDES: readonly (readonly [string, number])[] = [['left', 0], ['centre', 0.5], ['right', 1]];
/** How wide and high a symbol's small picture is, in pixels. */
const THUMB = 48;

const button = (label: string, run: () => void, className = 'canvas-rule-add'): HTMLButtonElement => {
    const made = el('button', className, label);
    made.type = 'button';
    made.addEventListener('click', run);
    return made;
};

/** The choice of a base point, three places across by three down; `chosen` gives the one pressed. */
const baseChoice = (start: Base): { readonly element: HTMLElement; readonly chosen: () => Base } => {
    let base = start;
    const element = el('div', 'canvas-symbol-base');
    element.setAttribute('role', 'group');
    element.setAttribute('aria-label', tr('Base point'));
    for (const [down, y] of PLACES) for (const [across, x] of SIDES) {
        const title = tr(down === 'middle' && across === 'centre' ? 'Centre' : `${down[0]!.toUpperCase()}${down.slice(1)} ${across}`);
        const spot = button('', () => {
            base = [x, y];
            mark();
        }, 'canvas-symbol-spot');
        spot.title = title;
        spot.setAttribute('aria-label', title);
        spot.dataset.at = `${x} ${y}`;
        element.append(spot);
    }
    const mark = (): void => element.querySelectorAll<HTMLElement>('.canvas-symbol-spot').forEach((spot) => spot.setAttribute('aria-pressed', String(spot.dataset.at === `${base[0]} ${base[1]}`)));
    mark();
    return { element, chosen: () => base };
};

/** A field for a symbol's name and its base point, `done` with both: why they are refused, or null, when it is over. */
const nameFields = (name: string, base: Base, act: string, done: (name: string, base: Base) => string | null): HTMLElement => {
    const fields = el('div', 'canvas-check-fields canvas-symbol-fields');
    const input = el('input', 'canvas-rule-when');
    input.type = 'text';
    input.spellcheck = false;
    input.autocomplete = 'off';
    input.value = name;
    input.setAttribute('aria-label', tr('Symbol name'));
    const points = baseChoice(base);
    const status = el('div', 'canvas-rule-status');
    status.setAttribute('role', 'status');
    const apply = (): void => {
        const problem = done(input.value.trim(), points.chosen());
        status.textContent = problem ?? '';
        status.classList.toggle('is-error', problem !== null);
    };
    input.addEventListener('keydown', (event) => {
        if (composing(event)) return;
        if (event.key === 'Enter') {
            event.preventDefault();
            apply();
        }
        if (event.key !== 'Escape') event.stopPropagation();
    });
    fields.append(input, el('span', 'canvas-symbol-label', tr('Base point')), points.element, button(act, apply), status);
    window.setTimeout(() => input.select(), 0);
    return fields;
};

const dialogNamed = (label: string): HTMLElement => {
    const dialog = el('div', 'canvas-choices is-rules is-symbols');
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-label', label);
    return dialog;
};

/** The dialog that registers the chosen shapes: `register` with the name and base point given, answering why it is refused. */
export const registerDialog = (suggested: string, register: (name: string, base: Base) => string | null): SideMenu => (close) => {
    const dialog = dialogNamed(tr('Register as symbol'));
    dialog.append(
        el('p', 'canvas-rules-note', tr('The shapes become one symbol, placed here and wherever it is wanted; changed once, it changes everywhere. The base point is what at: gives in a drawing')),
        nameFields(suggested, DEFAULT_BASE, tr('Register'), (name, base) => {
            const problem = register(name, base);
            if (problem === null) close();
            return problem;
        })
    );
    return dialog;
};

export interface SymbolListHost {
    readonly symbols: () => readonly CardSymbol[];
    readonly pictureOf: PictureOf;
    /** In how many places a symbol is used: shapes that place it, and formulas that name it. */
    readonly uses: (symbol: CardSymbol) => { readonly placed: number; readonly formulas: number };
    readonly place: (symbol: CardSymbol) => void;
    readonly edit: (symbol: CardSymbol) => void;
    /** Renames it and moves its base point; why it may not be, or null. */
    readonly rename: (symbol: CardSymbol, name: string, base: Base) => string | null;
    readonly remove: (symbol: CardSymbol) => void;
}

const paintThumb = (canvas: HTMLCanvasElement, symbol: CardSymbol, pictureOf: PictureOf): void => {
    const fine = window.devicePixelRatio || 1;
    canvas.width = Math.round(THUMB * fine);
    canvas.height = Math.round(THUMB * fine);
    const art = artOf(symbol.cards, symbol.base);
    const context = canvas.getContext('2d');
    if (!art || !context) return;
    const room = THUMB - 4;
    const scale = Math.min(room / art.ink.width, room / art.ink.height);
    context.setTransform(fine, 0, 0, fine, 0, 0);
    paintSymbol(context, art, { x: THUMB / 2, y: THUMB / 2, anchor: [art.ink.x + art.ink.width / 2, art.ink.y + art.ink.height / 2], scale, turn: 0, flip: false }, pictureOf);
};

/** The small pictures of a list that scrolls in `list`, each drawn only as it comes in sight: a pattern in one takes a while, and there may be hundreds. */
const thumbsIn = (list: HTMLElement, pictureOf: PictureOf): ((symbol: CardSymbol) => HTMLCanvasElement) => {
    const waiting = new WeakMap<Element, CardSymbol>();
    const seen = new IntersectionObserver((entries) => {
        for (const { target, isIntersecting } of entries) {
            const symbol = waiting.get(target);
            if (!isIntersecting || !symbol) continue;
            seen.unobserve(target);
            paintThumb(target as HTMLCanvasElement, symbol, pictureOf);
        }
    }, { root: list });
    return (symbol) => {
        const canvas = el('canvas', 'canvas-symbol-thumb');
        waiting.set(canvas, symbol);
        seen.observe(canvas);
        return canvas;
    };
};

/** The symbols by picture and name, found by typing some of it where there are many: one pressed is placed; beside each, what else is done with it. */
export const symbolListDialog = (host: SymbolListHost): SideMenu => (close) => {
    const dialog = dialogNamed(tr('Symbols'));
    const thumb = thumbsIn(dialog, host.pictureOf);
    let typed = '';
    const placed = (symbol: CardSymbol): void => {
        close();
        host.place(symbol);
    };
    const row = (symbol: CardSymbol): HTMLElement => {
        const element = el('div', 'canvas-symbol-row');
        element.setAttribute('role', 'group');
        element.setAttribute('aria-label', symbol.name);
        const place = button('', () => placed(symbol), 'canvas-symbol-place');
        place.title = tr('Places {name}', { name: symbol.name });
        place.append(thumb(symbol), el('span', undefined, symbol.name));
        const tool = (label: string, title: string, icon: string, run: () => void): HTMLButtonElement => {
            const made = button('', run, 'canvas-symbol-tool');
            made.title = title;
            made.setAttribute('aria-label', label);
            made.append(strokeIcon(icon));
            return made;
        };
        element.append(
            place,
            tool(tr('Edit'), tr('Opens the original: what is changed there changes wherever it is placed'), ICONS.expand, () => {
                close();
                host.edit(symbol);
            }),
            tool(tr('Rename…'), tr('Its name and base point'), ICONS.rename, () => renaming(element, symbol)),
            tool(tr('Delete…'), tr('Delete the symbol'), ICONS.trash, () => removing(element, symbol))
        );
        return element;
    };
    const renaming = (element: HTMLElement, symbol: CardSymbol): void => {
        element.replaceChildren(nameFields(symbol.name, symbol.base, tr('Change'), (name, base) => {
            const problem = host.rename(symbol, name, base);
            if (problem === null) show();
            return problem;
        }));
        keepInWindow(dialog);
    };
    const removing = (element: HTMLElement, symbol: CardSymbol): void => {
        const { placed: places, formulas } = host.uses(symbol);
        const asked = el('div', 'canvas-symbol-asked');
        asked.append(el('p', 'canvas-rules-note', [
            places === 0 && formulas === 0 ? tr('{name} is used nowhere.', { name: symbol.name }) : tr('{name} is placed in {n} places, which become shapes of their own.', { name: symbol.name, n: places }),
            ...(formulas > 0 ? [tr('{n} formulas name it, and will draw nothing there.', { n: formulas })] : [])
        ].join(' ')), button(tr('Delete the symbol'), () => {
            host.remove(symbol);
            show();
        }), button(tr('Keep it'), show));
        element.replaceChildren(asked);
        asked.querySelector('button')?.focus();
        keepInWindow(dialog);
    };
    /** The field that leaves of `rows`, one for each of `symbols`, those whose names hold what is typed; Enter places the only one left. */
    const finding = (symbols: readonly CardSymbol[], rows: readonly HTMLElement[]): HTMLElement => {
        const element = el('div', 'canvas-symbol-find');
        const input = el('input', 'canvas-rule-when');
        input.type = 'text';
        input.spellcheck = false;
        input.autocomplete = 'off';
        input.value = typed;
        input.placeholder = tr('Find by name');
        input.setAttribute('aria-label', tr('Find by name'));
        const status = el('div', 'canvas-rule-status');
        status.setAttribute('role', 'status');
        const found = (): CardSymbol[] => symbols.filter(({ name }) => nameHolds(name, typed));
        const narrow = (): void => {
            const left = new Set(found());
            symbols.forEach((symbol, index) => { rows[index]!.hidden = !left.has(symbol); });
            status.textContent = left.size === 0 ? tr('No symbol has that in its name') : '';
        };
        input.addEventListener('input', () => {
            // The dialog stays as large as it opened, so the field does not move from under what is typed.
            dialog.style.minHeight ||= `${dialog.offsetHeight}px`;
            typed = input.value;
            narrow();
        });
        input.addEventListener('keydown', (event) => {
            if (composing(event)) return;
            if (event.key === 'Enter') {
                event.preventDefault();
                const [only, ...others] = found();
                if (only && others.length === 0) placed(only);
            }
            if (event.key !== 'Escape') event.stopPropagation();
        });
        narrow();
        element.append(input, status);
        return element;
    };
    const show = (): void => {
        const symbols = host.symbols();
        const rows = symbols.map(row);
        const many = symbols.length >= SEARCHED_FROM;
        dialog.classList.toggle('is-many', many);
        if (!many) typed = '';
        dialog.replaceChildren(...(many ? [finding(symbols, rows)] : []), ...(symbols.length === 0 ? [el('p', 'canvas-rules-note', tr('No symbol yet: choose shapes, then Register as symbol… in their menu'))] : rows));
    };
    show();
    return dialog;
};
