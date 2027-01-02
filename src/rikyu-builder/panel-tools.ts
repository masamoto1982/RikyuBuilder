// The panel's two faces (SPECIFICATION.md): the brush, what acts on a shape or
// a line, and the paper, the sheets themselves and what helps the hand. Each lays
// out what the right-click menus on the Sheet offer as buttons in sections,
// as a drawing program's tool bars lay out its commands. The items are the
// menus' own (workspace.ts gives them), so the panel never offers what a
// right-click would not, nor misses what it would. An item with a side menu
// or a dialog opens it beside its button, as the menu does.

import type { CanvasTools } from './workspace';
import { ICONS, strokeIcon } from './icons';
import { showPopupMenu, type MenuEntry, type SideMenu } from './popup-menu';
import { englishOf, tr } from './menu-text';

type Item = Exclude<MenuEntry, 'separator'>;

/** A button a section always shows in the dev mode, greyed while nothing chosen offers it, so the buttons keep their places. */
interface Slot {
    readonly match: RegExp;
    readonly label: string;
    readonly icon?: string;
    /** Left out, not greyed, where nothing offers it: it is for workbooks of one sort only. */
    readonly onlyOffered?: boolean;
    /** Opens every item it matches as one side menu: they are parts of one thing. Those named here are always in it, greyed with the reason given. */
    readonly holds?: Readonly<Record<string, string>>;
}

/** The brush acts on shapes; the paper is the sheets, and what lies under the hand to help it. */
export type Face = 'brush' | 'paper';

interface Section {
    readonly face: Face;
    readonly name: string;
    readonly slots: readonly Slot[];
    /** Further items that belong here, after the slots. */
    readonly also?: RegExp;
}

const SECTIONS: readonly Section[] = [
    // The brush: what is done with a shape or a line in hand.
    {
        face: 'brush',
        name: 'By hand',
        slots: [
            { match: /^Select$/u, label: 'Select', icon: ICONS.select },
            { match: /^Draw$/u, label: 'Draw', icon: ICONS.stroke },
            // A symbol is made and then placed, as a stamp is: two halves of one tool.
            {
                match: /^(Place a symbol|Register as symbol…)$/u, label: 'Symbol', icon: ICONS.symbol,
                holds: { 'Register as symbol…': 'Choose the shapes or lines to register first' }
            }
        ]
    },
    {
        face: 'brush',
        name: 'Form',
        slots: [
            { match: /^Smoothing$/u, label: 'Smoothing', icon: ICONS.corners },
            { match: /^Outline$/u, label: 'Outline', icon: ICONS.outline }
        ]
    },
    {
        face: 'brush',
        name: 'Lines',
        slots: [
            { match: /^Line colour$/u, label: 'Line colour', icon: ICONS.line },
            { match: /^Line width$/u, label: 'Line width', icon: ICONS.lineWidth },
            { match: /^Line style$/u, label: 'Line style', icon: ICONS.lineStyle },
            { match: /^Arrowheads$/u, label: 'Arrowheads', icon: ICONS.arrows }
        ]
    },
    {
        face: 'brush',
        name: 'Paint',
        slots: [
            { match: /^Fill$/u, label: 'Fill', icon: ICONS.fill },
            { match: /^Background image$/u, label: 'Background image', icon: ICONS.image }
        ]
    },
    {
        face: 'brush',
        name: 'Letters',
        slots: [
            { match: /^Text colour$/u, label: 'Text colour', icon: ICONS.textColor },
            { match: /^Text size$/u, label: 'Text size', icon: ICONS.textSize },
            { match: /^Font$/u, label: 'Font', icon: ICONS.font },
            { match: /^Text position$/u, label: 'Text position', icon: ICONS.textPosition }
        ],
        also: /^(Decimal places|Digit grouping)$/u
    },
    {
        face: 'brush',
        name: 'Arrange',
        slots: [
            { match: /^Align shapes$/u, label: 'Align shapes', icon: ICONS.alignLeft },
            { match: /^Space evenly$/u, label: 'Space evenly', icon: ICONS.across },
            { match: /^Turn$/u, label: 'Turn', icon: ICONS.turn },
            { match: /^Order$/u, label: 'Order', icon: ICONS.front }
        ],
        also: /^(Stands on the ground|Turn over)$/u
    },
    {
        face: 'brush',
        name: 'Gather',
        slots: [
            { match: /^Group$/u, label: 'Group', icon: ICONS.group },
            { match: /^Put into .+$/u, label: 'Put into', icon: ICONS.putInto },
            { match: /^Cut from the back one$/u, label: 'Cut out', icon: ICONS.cutOut },
            { match: /^Ungroup$/u, label: 'Ungroup', icon: ICONS.ungroup, onlyOffered: true },
            { match: /^Take out.*$/u, label: 'Take out', icon: ICONS.takeOut, onlyOffered: true },
            { match: /^Open$/u, label: 'Open', icon: ICONS.expand, onlyOffered: true }
        ],
        also: /^(Edit the symbol|Break link)$/u
    },
    {
        face: 'brush',
        name: 'Copy and delete',
        slots: [
            { match: /^Cut$/u, label: 'Cut', icon: ICONS.cut },
            { match: /^Copy$/u, label: 'Copy', icon: ICONS.copy },
            { match: /^Paste$/u, label: 'Paste', icon: ICONS.paste },
            { match: /^Delete/u, label: 'Delete', icon: ICONS.trash }
        ],
        also: /^(Clear contents|Copy exact value)$/u
    },
    // Whatever else the shape menu offers (a state's next value, a clock's start) falls here.
    {
        face: 'brush',
        name: 'Bring to life',
        slots: [
            { match: /^Kind$/u, label: 'Kind', icon: ICONS.kind },
            { match: /^Effects$/u, label: 'Effects', icon: ICONS.effects },
            { match: /^Conditional style$/u, label: 'Conditional style', icon: ICONS.conditional },
            { match: /^Show when$/u, label: 'Show when', icon: ICONS.showWhen },
            { match: /^Validation$/u, label: 'Validation', icon: ICONS.validation }
        ]
    },
    // The paper: the sheets themselves, and what only helps the hand (a grid, lines to draw by).
    {
        face: 'paper',
        name: 'Underlay',
        slots: [
            { match: /^Show grid$/u, label: 'Show grid', icon: ICONS.grid },
            { match: /^Show names$/u, label: 'Show names', icon: ICONS.names },
            { match: /^Perspective$/u, label: 'Perspective', icon: ICONS.perspective },
            { match: /^Show perspective$/u, label: 'Show perspective', icon: ICONS.perspective, onlyOffered: true },
            { match: /^Show shapes$/u, label: 'Show shapes', icon: ICONS.kind, onlyOffered: true }
        ]
    },
    {
        face: 'paper',
        name: 'Pages',
        slots: [
            { match: /^Turn .+ over$/u, label: 'Turn sheet over', icon: ICONS.flip },
            { match: /^Go to sheet$/u, label: 'Go to sheet', icon: ICONS.list, onlyOffered: true },
            { match: /^Bind on the right$/u, label: 'Bind on the right', icon: ICONS.rightBound, onlyOffered: true }
        ],
        also: /^Back to the sheet$/u
    },
    { face: 'paper', name: 'Use', slots: [{ match: /^Ops mode$/u, label: 'Ops mode', icon: ICONS.ops }] },
    {
        face: 'paper',
        name: 'History',
        slots: [
            { match: /^Undo$/u, label: 'Undo', icon: ICONS.undo },
            { match: /^Redo$/u, label: 'Redo', icon: ICONS.redo }
        ]
    }
];
const OTHERS = 'Bring to life';
/** The app's own setting, of neither the brush nor the paper: it has a button in the panel's heading. */
const OF_THE_APP = /^Menu language$/u;

/** An item's label without the tick that marks it on. */
const bare = (label: string): string => label.replace(/ ✓$/u, '');
/** An item's label as the slots match it: bare, in English whatever the menus' language. */
const matched = (label: string): string => englishOf(bare(label));

/** One button's item for all that `slot` holds of `items`, or nothing where none is offered. */
const gathered = (slot: Slot, items: readonly Item[]): Item | undefined => {
    if (items.length === 0) return undefined;
    const missing = Object.entries(slot.holds ?? {}).filter(([label]) => !items.some((item) => matched(item.label) === label));
    return { label: tr(slot.label), side: [...items, ...missing.map(([label, why]) => ({ label: tr(label), disabled: true, title: tr(why) }))] };
};

export interface LaidSection {
    readonly name: string;
    /** Each button's item; null for a slot nothing offers now, shown greyed. */
    readonly items: readonly { readonly label: string; readonly item: Item | null; readonly icon?: string }[];
}

/**
 * The sections of `face` and their buttons for what the menus offer: in the dev mode
 * every slot keeps its place, greyed when nothing offers it (but one for
 * workbooks of one sort only); on a sheet's back, only what is offered.
 */
export const laySections = (tools: CanvasTools, face: Face): LaidSection[] => {
    const items = [...tools.canvas, ...(tools.chosen ?? [])].filter((entry): entry is Item => entry !== 'separator' && !OF_THE_APP.test(matched(entry.label)));
    const used = new Set<Item>();
    const keepSlots = tools.state === 'dev';
    const homeOf = (item: Item): string => {
        const label = matched(item.label);
        return SECTIONS.find((section) => section.slots.some((slot) => slot.match.test(label)) || section.also?.test(label))?.name ?? OTHERS;
    };
    const laid = SECTIONS.filter((section) => section.face === face).map((section): LaidSection => {
        const buttons: { label: string; item: Item | null; icon?: string }[] = [];
        for (const slot of section.slots) {
            const offered = items.filter((each) => !used.has(each) && slot.match.test(matched(each.label))).slice(0, slot.holds ? undefined : 1);
            for (const each of offered) used.add(each);
            const item = slot.holds ? gathered(slot, offered) : offered[0];
            if (item || (keepSlots && !slot.onlyOffered)) buttons.push({ label: tr(slot.label), item: item ?? null, ...(slot.icon ? { icon: slot.icon } : {}) });
        }
        for (const item of items) {
            if (used.has(item) || homeOf(item) !== section.name) continue;
            used.add(item);
            buttons.push({ label: bare(item.label), item });
        }
        return { name: section.name, items: buttons };
    });
    return laid.filter((section) => section.items.length > 0);
};

/** The choices of the menus' language, as the menus offer them now. */
export const languageChoices = (tools: CanvasTools): SideMenu | undefined =>
    tools.canvas.find((entry): entry is Item => entry !== 'separator' && OF_THE_APP.test(matched(entry.label)))?.side;

/** Lays out `face` of `tools` in `board`, a button for each item; keeps the keyboard on the button it was on. */
export const paintTools = (board: HTMLElement, tools: CanvasTools, face: Face): void => {
    const focused = document.activeElement instanceof HTMLElement && board.contains(document.activeElement) ? document.activeElement.dataset.label : undefined;
    const sections = laySections(tools, face).map((section) => {
        const part = document.createElement('section');
        part.className = 'tool-section';
        part.setAttribute('aria-label', tr(section.name));
        const heading = document.createElement('h3');
        heading.className = 'tool-heading';
        heading.textContent = tr(section.name);
        const grid = document.createElement('div');
        grid.className = 'tool-grid';
        for (const { label, item, icon } of section.items) {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'tool-tile';
            button.dataset.label = label;
            // The menu's own words in the tip: the full label (Delete 2 shapes), what it does, its keys.
            const full = item ? bare(item.label) : label;
            button.title = item?.title ? `${full}: ${item.title}` : full + (item?.shortcut ? ` (${item.shortcut})` : '');
            button.disabled = item === null || item.disabled === true;
            if (item && / ✓$/u.test(item.label)) button.setAttribute('aria-pressed', 'true');
            const mark = document.createElement('span');
            mark.className = 'tool-icon';
            mark.setAttribute('aria-hidden', 'true');
            if (item?.icon) mark.append(item.icon.cloneNode(true));
            else if (icon) mark.append(strokeIcon(icon, 20, 1.5));
            const text = document.createElement('span');
            text.className = 'tool-label';
            text.textContent = label;
            button.append(mark, text);
            if (item?.side) {
                button.setAttribute('aria-haspopup', 'true');
                const { side } = item;
                button.addEventListener('click', () => {
                    if (typeof side === 'function') showPopupMenu(button, label, [item], undefined, true);
                    else showPopupMenu(button, label, side);
                });
            } else if (item?.run) {
                const { run } = item;
                button.addEventListener('click', () => run());
            }
            grid.append(button);
        }
        part.append(heading, grid);
        return part;
    });
    if (face === 'brush' && tools.state === 'dev' && tools.chosen === null) {
        const hint = document.createElement('p');
        hint.className = 'tool-hint';
        hint.textContent = tr('Choose a shape on the Sheet to work on it here.');
        sections.splice(1, 0, hint);
    }
    board.replaceChildren(...sections);
    if (focused !== undefined) board.querySelector<HTMLElement>(`[data-label="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true });
};
