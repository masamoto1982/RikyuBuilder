// Smoothing, in the shape menu: a slider from the outline as it was drawn to
// a circle, and of a line drawn by hand to a straight one, and steps the same
// for every shape, so that shapes side by side can be rounded alike.

import { cardRect, FULL_SMOOTHING, SMOOTHINGS, SQUARE, stockRings, type Card } from './card-model';
import { el } from './dom';
import { tr } from './menu-text';
import type { MenuEntry } from './popup-menu';
import { toPixels } from './drawing';
import { fullRadius } from './smoothing';
import { straightRadius } from './smooth-line';

const SCALE = 1000;

/** The radius, in squares, that makes `card` a circle, or a line a straight one. */
const roundAt = (card: Card): number => {
    if (card.line) return Math.max(straightRadius(toPixels([card.line.points], cardRect(card))[0]!), 1) / SQUARE;
    const rings = card.path ?? stockRings(card.corners);
    return Math.max(...rings.map((ring) => fullRadius(ring.map(([x, y]) => [x * card.columns, y * card.rows] as const))), 1 / SQUARE);
};
/** A radius's name, in pixels; the greatest's by what it makes of `of`, lines alone or shapes. */
export const smoothingName = (squares: number, of: readonly Card[] = []): string =>
    (squares === 0 ? tr('None') : squares >= FULL_SMOOTHING ? tr(of.length > 0 && of.every((card) => card.line) ? 'Straight' : 'Circle') : String(Math.round(squares * SQUARE)));

export interface SmoothingChoice {
    /** The chosen shapes and lines that can be smoothed. */
    readonly shapes: () => readonly Card[];
    /** Smooths them by `squares`; `settled` once it is a change to keep, not a slider on its way. */
    readonly smooth: (squares: number, settled: boolean) => void;
}

export const smoothingEntry = ({ shapes, smooth }: SmoothingChoice): MenuEntry => {
    const given = shapes();
    if (given.length === 0) return { label: tr('Smoothing'), disabled: true, title: tr('An ellipse is as smooth as a shape can be') };
    const now = (): number | null => {
        const radii = new Set(shapes().map((card) => card.smooth ?? 0));
        return radii.size === 1 ? [...radii][0]! : null;
    };
    const one = now();
    return {
        label: tr('Smoothing'),
        detail: el('span', undefined, one === null ? '' : smoothingName(one, given)),
        side: () => {
            const box = el('div', 'canvas-choices is-smoothing');
            box.setAttribute('role', 'dialog');
            box.setAttribute('aria-label', tr('Smoothing'));
            const slider = el('input');
            const round = Math.max(...given.map(roundAt));
            Object.assign(slider, { type: 'range', min: '0', max: String(SCALE), step: '1' });
            slider.setAttribute('aria-label', tr('Smoothing'));
            slider.title = given.every((card) => card.line)
                ? tr('From the line as it was drawn to a straight one; the line is kept, so it can always be taken back')
                : tr('From the outline as it was drawn to a circle; the outline is kept, so it can always be taken back');
            const buttons = SMOOTHINGS.map((squares) => {
                const button = el('button', 'canvas-choice', smoothingName(squares, given));
                button.type = 'button';
                button.addEventListener('click', () => {
                    smooth(squares, true);
                    show();
                });
                return button;
            });
            const show = (): void => {
                const at = now();
                slider.value = String(Math.round(SCALE * Math.sqrt(Math.min(1, (at ?? 0) / round))));
                slider.setAttribute('aria-valuetext', at === null ? '' : smoothingName(at, given));
                buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(SMOOTHINGS[i] === at)));
            };
            const slid = (settled: boolean): void => {
                const part = Number(slider.value) / SCALE;
                // Whole pixels; the slider's end is a circle, or straight, however it is stretched later.
                smooth(part === 1 ? FULL_SMOOTHING : Math.round(part * part * round * SQUARE) / SQUARE, settled);
                const at = now();
                slider.setAttribute('aria-valuetext', at === null ? '' : smoothingName(at, given));
                buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(SMOOTHINGS[i] === at)));
            };
            slider.addEventListener('input', () => slid(false));
            slider.addEventListener('change', () => slid(true));
            // The arrow keys are the slider's while it has them, not the menu's.
            slider.addEventListener('keydown', (event) => {
                if (event.key !== 'Escape' && event.key !== 'Tab') event.stopPropagation();
            });
            const steps = el('div', 'canvas-smoothing-steps');
            steps.append(...buttons);
            box.append(slider, steps);
            show();
            return box;
        }
    };
};
