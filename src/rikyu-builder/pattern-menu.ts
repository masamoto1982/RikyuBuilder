// The part of the Fill menu under its colours: the tones and the lines a
// shape can be filled with instead, each shown as it looks, and, while one
// is the fill, a field for each of its parts. Choosing a pattern leaves the
// menu open, so its parts are changed at once after it.

import { DENSITIES, HUES } from './card-model';
import { el } from './dom';
import { patternSample } from './fill-layer';
import { tr } from './menu-text';
import { isPattern, LIMITS, patternKind, PATTERNS, savedFill, type CardFill, type NumberPart, type Pattern, type PatternKind } from './tones';

export const PATTERN_KIND_NAMES: Readonly<Record<PatternKind, string>> = {
    dots: 'Dots', lines: 'Parallel lines', gradient: 'Dots, pale to dark', focus: 'Focus lines', speed: 'Speed lines'
};
/** One field: the part it sets, which of two where the part is a pair, and its name. */
interface Field {
    readonly part: NumberPart;
    readonly place?: 0 | 1;
    readonly name: string;
}
const PITCH: Field = { part: 'pitch', name: 'Pitch (px)' };
const ANGLE: Field = { part: 'angle', name: 'Angle (°)' };
const DRAWN: readonly Field[] = [{ part: 'count', name: 'Count' }, { part: 'vary', name: 'Unevenness (%)' }, { part: 'seed', name: 'Seed' }];
export const PATTERN_FIELDS: Readonly<Record<PatternKind, readonly Field[]>> = {
    dots: [{ part: 'density', name: 'Density (%)' }, PITCH, ANGLE],
    lines: [{ part: 'density', name: 'Density (%)' }, PITCH, ANGLE],
    gradient: [{ part: 'density', place: 0, name: 'Density from (%)' }, { part: 'density', place: 1, name: 'Density to (%)' }, { part: 'toward', name: 'Toward (°)' }, PITCH, ANGLE],
    focus: [{ part: 'at', place: 0, name: 'Centre across (%)' }, { part: 'at', place: 1, name: 'Centre down (%)' }, { part: 'inner', name: 'Clear middle (%)' }, ...DRAWN],
    speed: [ANGLE, ...DRAWN]
};

const numberIn = (pattern: Pattern, { part, place }: Field): number => {
    const value = (pattern as unknown as Record<string, number | readonly number[]>)[part]!;
    return typeof value === 'number' ? value : value[place ?? 0]!;
};

/** `pattern` with the part `field` sets at `value`; null where the part cannot be that. */
export const withNumber = (pattern: Pattern, field: Field, value: number): Pattern | null => {
    const [least, greatest, whole] = LIMITS[field.part];
    if (!Number.isFinite(value) || value < least || value > greatest || (whole && !Number.isInteger(value))) return null;
    const before = (pattern as unknown as Record<string, unknown>)[field.part];
    const now = Array.isArray(before) ? before.map((each: unknown, index) => (index === field.place ? value : each)) : value;
    return savedFill({ ...pattern, [field.part]: now }) as Pattern;
};

/** `kind` as first chosen, in the colours of the pattern it takes the place of. */
export const patternChosen = (kind: PatternKind, before: CardFill | undefined): Pattern =>
    isPattern(before) ? { ...PATTERNS[kind], color: before.color, ground: before.ground } : PATTERNS[kind];

/** What the menu works on: the chosen shapes' fill, and how it is changed. */
export interface FillChoice {
    readonly current: () => CardFill | undefined;
    readonly fill: (fill: CardFill) => void;
    /** A colour's name in the menu's language. */
    readonly named: (color: string) => string;
}

export const patternChoices = ({ current, fill, named }: FillChoice): HTMLElement => {
    const box = el('div', 'canvas-patterns');
    const numberField = (pattern: Pattern, field: Field): HTMLElement => {
        const label = el('label', 'canvas-pattern-field');
        const input = el('input');
        const [least, greatest, whole] = LIMITS[field.part];
        Object.assign(input, { type: 'number', min: String(least), max: String(greatest), step: whole ? '1' : 'any', value: String(numberIn(pattern, field)) });
        input.addEventListener('change', () => {
            const now = current();
            const changed = isPattern(now) && input.value.trim() !== '' ? withNumber(now, field, Number(input.value)) : null;
            if (changed) fill(changed);
            // One it cannot be is put back to what it is.
            else if (isPattern(now)) input.value = String(numberIn(now, field));
        });
        label.append(el('span', undefined, tr(field.name)), input);
        return label;
    };
    const colorField = (pattern: Pattern, part: 'color' | 'ground', name: string): HTMLElement => {
        const label = el('label', 'canvas-pattern-field');
        const select = el('select');
        const colors = ['none', 'white', 'black', ...HUES.flatMap((hue) => DENSITIES.map((density) => `${hue}-${density}`))];
        if (!colors.includes(pattern[part])) colors.push(pattern[part]);
        for (const color of colors) {
            const option = el('option', undefined, color.startsWith('#') ? color : named(color));
            option.value = color;
            option.selected = color === pattern[part];
            select.append(option);
        }
        select.addEventListener('change', () => {
            const now = current();
            if (isPattern(now)) fill({ ...now, [part]: select.value });
        });
        label.append(el('span', undefined, name), select);
        return label;
    };
    const show = (): void => {
        const now = current();
        const chosen = isPattern(now) ? patternKind(now) : null;
        const row = (name: string, kinds: readonly PatternKind[]): HTMLElement => {
            const group = el('div', 'canvas-pattern-row');
            group.setAttribute('role', 'group');
            group.setAttribute('aria-label', name);
            group.append(el('span', 'canvas-pattern-name', name));
            for (const kind of kinds) {
                const button = el('button', 'canvas-choice');
                button.type = 'button';
                button.title = tr(PATTERN_KIND_NAMES[kind]);
                button.setAttribute('aria-label', button.title);
                button.setAttribute('aria-pressed', String(kind === chosen));
                button.append(patternSample(PATTERNS[kind], 32));
                button.addEventListener('click', () => {
                    if (kind === chosen) return;
                    fill(patternChosen(kind, current()));
                    // No colour over these is the fill any more.
                    box.parentElement?.querySelectorAll(':scope > [aria-pressed="true"]').forEach((each) => each.setAttribute('aria-pressed', 'false'));
                    show();
                    box.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus();
                });
                group.append(button);
            }
            return group;
        };
        box.replaceChildren(row(tr('Tone'), ['dots', 'lines', 'gradient']), row(tr('Lines'), ['focus', 'speed']));
        if (!isPattern(now) || !chosen) return;
        box.append(...PATTERN_FIELDS[chosen].map((field) => numberField(now, field)),
            colorField(now, 'color', tr('Ink')), colorField(now, 'ground', tr('Ground')));
    };
    show();
    return box;
};
