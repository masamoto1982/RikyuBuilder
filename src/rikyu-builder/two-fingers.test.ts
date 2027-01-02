// RB-VER-028-A (docs/quality/TRACEABILITY_MATRIX.md)

import { describe, expect, it } from 'vitest';
import { DRAWN_ON, pinchedBoxes, takesPaper, TAP_MOST, tapOf, TOLD_AFTER, twoFingerWork } from './two-fingers';

const page = { x: 8, y: 8, width: 800, height: 600 };
const box = (x: number, y: number, width: number, height: number) => ({ x, y, width, height });

describe('two fingers', () => {
    it('take the paper from a line only just begun, not from one well under way', () => {
        expect(takesPaper(false, 500)).toBe(true);
        expect(takesPaper(true, DRAWN_ON - 1)).toBe(true);
        expect(takesPaper(true, DRAWN_ON)).toBe(false);
    });

    it('drag or pinch, by what they do first', () => {
        expect(twoFingerWork(TOLD_AFTER - 1, TOLD_AFTER - 1)).toBeNull();
        expect(twoFingerWork(TOLD_AFTER, 2)).toBe('pinch');
        expect(twoFingerWork(-TOLD_AFTER, 2)).toBe('pinch');
        expect(twoFingerWork(3, TOLD_AFTER)).toBe('drag');
    });

    it('tapped, undo, and three redo; held or moved, nothing', () => {
        expect(tapOf(2, 100, 0)).toBe('undo');
        expect(tapOf(3, 100, 0)).toBe('redo');
        expect(tapOf(1, 100, 0)).toBeNull();
        expect(tapOf(4, 100, 0)).toBeNull();
        expect(tapOf(2, TAP_MOST + 1, 0)).toBeNull();
        expect(tapOf(2, 100, TOLD_AFTER)).toBeNull();
    });
});

describe('shapes pinched', () => {
    it('grow and shrink in proportion, on the grid, about their middle', () => {
        expect(pinchedBoxes([box(200, 200, 80, 40)], 2, [page])).toEqual([box(160, 184, 160, 80)]);
        expect(pinchedBoxes([box(200, 200, 160, 80)], 0.5, [page])).toEqual([box(240, 224, 80, 40)]);
        expect(pinchedBoxes([box(200, 200, 80, 40)], 1, [page])).toEqual([box(200, 200, 80, 40)]);
        // Never smaller than a square.
        expect(pinchedBoxes([box(200, 200, 80, 40)], 0.01, [page])[0]).toMatchObject({ width: 8, height: 8 });
    });

    it('several keep how they lie to one another', () => {
        expect(pinchedBoxes([box(200, 200, 80, 80), box(360, 200, 80, 80)], 2, [page, page])).toEqual([box(80, 160, 160, 160), box(400, 160, 160, 160)]);
    });

    it('stay within their bounds, one alone moving in to grow on', () => {
        const [grown] = pinchedBoxes([box(8, 8, 80, 40)], 3, [page]);
        expect(grown).toEqual(box(8, 8, 240, 120));
        const [most] = pinchedBoxes([box(8, 8, 80, 40)], 50, [page]);
        expect(most!.width).toBeLessThanOrEqual(800);
        expect(most!.width).toBeGreaterThan(740);
        expect(most!.width / most!.height).toBeCloseTo(2, 1);
        // One lying out of its bound already stays as it is.
        expect(pinchedBoxes([box(0, 8, 80, 40), box(200, 8, 80, 40)], 2, [page, page])).toEqual([box(0, 8, 80, 40), box(200, 8, 80, 40)]);
    });
});
