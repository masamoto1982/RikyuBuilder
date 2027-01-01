// RB-VER-019-A (docs/quality/TRACEABILITY_MATRIX.md)

import { describe, expect, it } from 'vitest';
import type { Orientation } from './card-model';
import { anyJoined, facesNext, heldView, layOut, SHEET_GAP, turnView, viewOn, type SheetView } from './page-turning';

const alone = (active: number): SheetView => ({ active, beside: 0 });
const portraits = (count: number): Orientation[] => Array.from({ length: count }, () => 'portrait');

describe('turning the sheets', () => {
    it('goes half a sheet at a time, from a sheet alone to the joint of two', () => {
        const places: SheetView[] = [alone(0)];
        for (;;) {
            const next = turnView(places.at(-1)!, 1, portraits(3));
            if (next === null || next === 'add') {
                expect(next).toBe('add');
                break;
            }
            places.push(next);
        }
        expect(places).toEqual([alone(0), { active: 0, beside: 1 }, alone(1), { active: 1, beside: 1 }, alone(2)]);
    });

    it('goes back the same way, and nowhere before the first', () => {
        expect(turnView(alone(1), -1, portraits(3))).toEqual({ active: 1, beside: -1 });
        expect(turnView({ active: 1, beside: -1 }, -1, portraits(3))).toEqual(alone(0));
        expect(turnView(alone(0), -1, portraits(3))).toBeNull();
    });

    it('leaves the joint for the sheet on the side it turns to, whichever is worked on', () => {
        expect(turnView({ active: 1, beside: -1 }, 1, portraits(3))).toEqual(alone(1));
        expect(turnView({ active: 0, beside: 1 }, 1, portraits(3))).toEqual(alone(1));
        expect(turnView({ active: 0, beside: 1 }, -1, portraits(3))).toEqual(alone(0));
    });

    it('goes a whole sheet at a time where two do not fit', () => {
        expect(turnView(alone(0), 1, portraits(3), true)).toEqual(alone(1));
        expect(turnView(alone(2), -1, portraits(3), true)).toEqual(alone(1));
        expect(turnView({ active: 0, beside: 1 }, 1, portraits(3), true)).toEqual(alone(1));
        expect(turnView(alone(2), 1, portraits(3), true)).toBe('add');
        expect(turnView(alone(0), -1, portraits(3), true)).toBeNull();
    });

    it('adds after the only sheet', () => {
        expect(turnView(alone(0), 1, portraits(1))).toBe('add');
    });

    it('turns whole to and from a sheet lying wide, as if there were no pages', () => {
        const wide: Orientation[] = ['landscape', 'landscape', 'portrait'];
        expect(turnView(alone(0), 1, wide)).toEqual(alone(1));
        expect(turnView(alone(1), 1, wide)).toEqual(alone(2));
        expect(turnView(alone(2), -1, wide)).toEqual(alone(1));
        expect(turnView(alone(2), 1, wide)).toBe('add');
    });

    it('shows a sheet alone once it, or the one beside it, is laid wide', () => {
        expect(heldView({ active: 0, beside: 1 }, ['portrait', 'landscape'])).toEqual(alone(0));
        expect(heldView({ active: 1, beside: -1 }, ['portrait', 'landscape'])).toEqual(alone(1));
    });

    it('asks which way the sheets run only where two lie side by side', () => {
        expect(anyJoined(['landscape', 'portrait', 'landscape', 'portrait'])).toBe(false);
        expect(anyJoined(['landscape', 'portrait', 'portrait'])).toBe(true);
        expect(anyJoined(['portrait'])).toBe(false);
    });

    it('works on the other sheet in sight without moving either', () => {
        expect(viewOn({ active: 1, beside: 1 }, 2)).toEqual({ active: 2, beside: -1 });
        expect(viewOn({ active: 2, beside: -1 }, 1)).toEqual({ active: 1, beside: 1 });
        expect(viewOn({ active: 1, beside: 1 }, 0)).toEqual(alone(0));
        expect(viewOn(alone(1), 1)).toEqual(alone(1));
    });

    it('shows a sheet alone once the one beside it is gone', () => {
        expect(heldView({ active: 1, beside: 1 }, portraits(2))).toEqual(alone(1));
        expect(heldView({ active: 0, beside: -1 }, portraits(2))).toEqual(alone(0));
        expect(heldView({ active: 0, beside: 1 }, portraits(2))).toEqual({ active: 0, beside: 1 });
    });
});

describe('the sheets that face each other', () => {
    it('leaves the first alone, then pairs them', () => {
        expect([0, 1, 2, 3, 4].map((index) => facesNext(portraits(5), index))).toEqual([false, true, false, true, false]);
    });

    it('counts no sheet lying wide, which faces none', () => {
        const standing: Orientation[] = ['landscape', 'portrait', 'portrait', 'portrait', 'landscape', 'portrait'];
        expect(standing.map((_, index) => facesNext(standing, index))).toEqual([false, false, true, false, false, false]);
    });
});

describe('laying the sheets out', () => {
    it('lays the one after to the right, and to the left when bound on the right', () => {
        const at = (rightBound: boolean): (readonly [number, number])[] =>
            layOut(alone(1), portraits(3), 100, rightBound).others.map(({ index, x }) => [index, x] as const);
        // The second and the third face each other, so they touch; the first stands apart.
        expect(at(false)).toEqual([[0, -SHEET_GAP - 100], [2, 100]]);
        expect(at(true)).toEqual([[0, 100 + SHEET_GAP], [2, -100]]);
    });

    it('holds both sheets of a joint in sight, and one past each', () => {
        const laid = layOut({ active: 1, beside: 1 }, portraits(4), 100, true);
        expect(laid.sight).toEqual({ x: -100, width: 200 });
        expect(laid.others.map(({ index, whole }) => [index, whole])).toEqual([[0, false], [2, true], [3, false]]);
        expect(laid.others.find(({ index }) => index === 3)!.x).toBe(-200 - SHEET_GAP);
    });

    it('keeps the joint as wide whichever of its sheets is worked on', () => {
        expect(layOut({ active: 0, beside: 1 }, portraits(2), 100, false).sight).toEqual({ x: 0, width: 200 + SHEET_GAP });
        expect(layOut({ active: 1, beside: -1 }, portraits(2), 100, false).sight).toEqual({ x: -100 - SHEET_GAP, width: 200 + SHEET_GAP });
    });

    it('lays nothing beside a sheet lying wide, nor past one', () => {
        const alike = { sight: { x: 0, width: 140 }, others: [] };
        expect(layOut(alone(1), ['landscape', 'landscape', 'landscape'], 140, false)).toEqual(alike);
        expect(layOut(alone(1), ['portrait', 'landscape', 'portrait'], 140, false)).toEqual(alike);
        expect(layOut({ active: 0, beside: 1 }, ['portrait', 'portrait', 'landscape'], 100, false).others.map(({ index }) => index)).toEqual([1]);
    });
});
