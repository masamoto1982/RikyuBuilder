// RB-VER-026-B (docs/quality/TRACEABILITY_MATRIX.md)

import { describe, expect, it } from 'vitest';
import { canSmooth, DEFAULT_ALIGN, DEFAULT_STYLE, FULL_SMOOTHING, readSavedCards, saveCards, type Card } from './card-model';
import type { Point } from './drawing';
import { seenLine, smoothLine, straightRadius } from './smooth-line';

const elbow: Point[] = [[0, 0], [200, 0], [200, 200]];
const offChord = (points: readonly Point[]): number => Math.max(...points.map(([x, y]) => Math.abs(x - y) / Math.SQRT2));
const card = (smooth?: number): Card => ({
    id: 'l', name: '', x: 0, y: 0, rows: 25, columns: 25, corners: 4, align: DEFAULT_ALIGN, style: DEFAULT_STYLE, cell: null,
    line: { points: [[0, 0], [1, 0], [1, 1]], arrows: 'none', free: true }, ...(smooth ? { smooth } : {})
});

describe('smoothing a line', () => {
    it('keeps its ends, rounds a corner by about the radius, and goes nowhere it did not span', () => {
        const smoothed = smoothLine(elbow, 32);
        expect([smoothed[0], smoothed.at(-1)]).toEqual([elbow[0], elbow[2]]);
        // An arc of that radius passes its corner at 0.414 of it.
        const corner = Math.min(...smoothed.map(([x, y]) => Math.hypot(x - 200, y)));
        expect(corner).toBeGreaterThan(0.35 * 32);
        expect(corner).toBeLessThan(0.48 * 32);
        for (const [x, y] of smoothed) expect(x >= -1e-6 && y >= -1e-6 && x <= 200 + 1e-6 && y <= 200 + 1e-6).toBe(true);
    });

    it('is the simpler the further it goes, until it is the straight line between its ends', () => {
        const full = straightRadius(elbow);
        const bulges = [0, 0.1, 0.3, 0.6, 0.9].map((part) => offChord(smoothLine(elbow, part * full)));
        bulges.slice(1).forEach((bulge, i) => expect(bulge).toBeLessThan(bulges[i]!));
        expect(bulges.at(-1)!).toBeLessThan(3);
        expect(smoothLine(elbow, 1.1 * full)).toEqual([elbow[0], elbow[2]]);
    });

    it('leaves a straight one, and one not smoothed, as they are', () => {
        expect(smoothLine(elbow.slice(0, 2), 32)).toEqual(elbow.slice(0, 2));
        expect(smoothLine(elbow, 0)).toBe(elbow);
        // A point given twice, as a hand that stood still gives it, is no corner.
        expect(offChord(smoothLine([[0, 0], [50, 50], [50, 50], [100, 100]], 8))).toBeCloseTo(0, 6);
    });

    it('is seen on the card, kept with it and read back, the line itself staying as it was drawn', () => {
        const smooth = card(4);
        expect(canSmooth(smooth)).toBe(true);
        expect(seenLine(card())).toEqual(elbow);
        expect(seenLine(smooth).length).toBeGreaterThan(3);
        expect(seenLine(smooth)).toBe(seenLine(smooth));
        expect(seenLine(card(FULL_SMOOTHING))).toEqual([elbow[0], elbow[2]]);
        const [read] = readSavedCards(JSON.parse(JSON.stringify(saveCards([smooth]))), () => 'r');
        expect(read).toMatchObject({ smooth: 4, line: smooth.line });
        const between = { ...smooth, line: { points: smooth.line!.points, arrows: 'none' as const, from: 'a', to: 'b' } };
        expect(canSmooth(between)).toBe(false);
    });
});
