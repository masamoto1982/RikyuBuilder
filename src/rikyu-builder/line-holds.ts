// What holds the ends of a line drawn by hand (SPECIFICATION.md, Sheet), as
// it is kept: read back from a workbook, and carried to copies. Where the
// ends then lie is line-ends.ts's. Nothing is imported but types, as the
// reading of workbooks (card-model.ts) rests on it.

import type { CardLine, LineHold, LineHolds } from './drawing';

/** `line` with the shapes that hold it those `idOf` gives for them; an end `idOf` gives none for is free. */
export const heldAnew = (line: CardLine, idOf: (shape: string) => string | undefined): CardLine => {
    const { on, ...rest } = line;
    if (!on) return line;
    const anew = (hold: LineHold | undefined): LineHold | undefined => {
        const shape = hold && idOf(hold.shape);
        return shape === undefined ? undefined : { shape, at: hold!.at };
    };
    const [start, end] = [anew(on.start), anew(on.end)];
    return { ...rest, ...(start || end ? { on: { ...(start ? { start } : {}), ...(end ? { end } : {}) } } : {}) };
};

/** A saved line's holds read back as untrusted, the shapes by their names still. */
export const readHolds = (value: unknown): LineHolds | undefined => {
    if (value === null || typeof value !== 'object') return undefined;
    const hold = (each: unknown): LineHold | undefined => {
        if (each === null || typeof each !== 'object') return undefined;
        const { shape, at } = each as { shape?: unknown; at?: unknown };
        if (typeof shape !== 'string' || !Array.isArray(at) || at.length !== 2 || !at.every((part) => typeof part === 'number' && Number.isFinite(part))) return undefined;
        const [x, y] = at.map((part: number) => Math.min(1, Math.max(0, part))) as [number, number];
        return { shape, at: [x, y] };
    };
    const { start, end } = value as { start?: unknown; end?: unknown };
    const [first, last] = [hold(start), hold(end)];
    return first || last ? { ...(first ? { start: first } : {}), ...(last ? { end: last } : {}) } : undefined;
};
