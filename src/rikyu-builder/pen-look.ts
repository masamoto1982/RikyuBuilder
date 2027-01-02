// What the pen draws with (SPECIFICATION.md, Sheet): the line and the fill
// chosen while it is on are what it draws with next, until it is turned off.
// Nothing of it is saved, nor taken back by undo.

import { DEFAULT_STYLE, type CardStyle } from './card-model';

const KEPT = ['fill', 'line', 'lineWidth', 'lineStyle'] as const;
type Kept = Partial<Pick<CardStyle, (typeof KEPT)[number]>>;

export interface PenLook {
    /** Keeps a part of a style chosen while the pen is on; one that is neither of the line nor the fill is left. */
    readonly keep: <K extends keyof CardStyle>(key: K, value: CardStyle[K]) => void;
    readonly forget: () => void;
    /** The style of what is drawn next: a shape, where it is `closed`, or an open line. */
    readonly styleOf: (closed: boolean) => CardStyle;
}

export const penLook = (): PenLook => {
    let kept: Kept = {};
    return {
        keep: (key, value) => {
            if (KEPT.some((each) => each === key)) kept = { ...kept, [key]: value };
        },
        forget: () => { kept = {}; },
        styleOf: (closed) => {
            if (closed) return { ...DEFAULT_STYLE, ...kept };
            // A line has no inside to fill; and one with no line, as a shape may have, would not be seen.
            const { line = 'none', lineWidth = 0, lineStyle = DEFAULT_STYLE.lineStyle } = kept;
            return { ...DEFAULT_STYLE, fill: 'none', line: line === 'none' ? 'black' : line, lineWidth: lineWidth || DEFAULT_STYLE.lineWidth, lineStyle };
        }
    };
};
