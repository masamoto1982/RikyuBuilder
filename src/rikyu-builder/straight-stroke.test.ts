// RB-VER-021-C (docs/quality/TRACEABILITY_MATRIX.md)

import { describe, expect, it } from 'vitest';
import type { Point } from './drawing';
import { nearestWay, straightClick, straightStroke, type StraightOptions } from './straight-stroke';
import { strokeFigure } from './stroke';

const options: StraightOptions = { grid: { x: 0, y: 0 }, room: { x: 8, y: 8, width: 800, height: 600 }, scale: 1 };
/** The stroke a hand draws through `corners`, `shake` pixels off the line to either side. */
const drawn = (corners: readonly Point[], shake = 0, with_: StraightOptions = options): Point[] => {
    const stroke = straightStroke(corners[0]!, with_);
    corners.slice(1).forEach((to, i) => {
        const from = corners[i]!;
        const steps = Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / 4);
        for (let k = 1; k <= steps; k += 1) {
            const off = shake * Math.sin(k * 1.9 + i);
            stroke.move([from[0] + ((to[0] - from[0]) * k) / steps + off, from[1] + ((to[1] - from[1]) * k) / steps - off]);
        }
    });
    return stroke.points();
};

describe('a stroke held straight', () => {
    it('is a rectangle on the grid, drawn round by a hand that is not quite level', () => {
        const points = drawn([[43, 38], [243, 44], [238, 141], [37, 137], [41, 44]], 3);
        expect(points).toEqual([[40, 40], [240, 40], [240, 136], [40, 136], [40, 40]]);
        const figure = strokeFigure(points, options)!;
        expect(figure).toMatchObject({ closed: true, x: 40, y: 40, columns: 25, rows: 12 });
        expect(figure.points).toEqual([[0, 0], [1, 0], [1, 1], [0, 1]]);
    });

    it('is a triangle whose slopes are both 45 degrees and meet its start', () => {
        const points = drawn([[40, 200], [241, 203], [143, 96], [47, 197]], 1);
        expect(points).toHaveLength(4);
        expect(points[3]).toEqual(points[0]);
        points.slice(1).forEach(([x, y], i) => {
            const [dx, dy] = [x - points[i]![0], y - points[i]![1]];
            expect(dx === 0 || dy === 0 || Math.abs(dx) === Math.abs(dy)).toBe(true);
        });
    });

    it('goes back along itself as a turn, and ends where it is let go away from its start', () => {
        expect(drawn([[40, 40], [200, 40], [120, 42]])).toEqual([[40, 40], [200, 40], [120, 40]]);
        expect(drawn([[40, 40], [200, 120]])).toHaveLength(2);
        expect(drawn([[40, 40], [42, 41]])).toEqual([[40, 40]]);
    });

    it('stays in the room', () => {
        for (const [x, y] of drawn([[700, 500], [808, 608], [808, 300]])) {
            expect(x).toBeLessThanOrEqual(808);
            expect(y).toBeLessThanOrEqual(608);
        }
    });

    it('turns as the hand on the screen does, however large the page is drawn', () => {
        // At half size a pixel of the screen is two of the page: what is a shake there turns nothing.
        const shaken: readonly Point[] = [[40, 40], [200, 40], [240, 62], [400, 62]];
        expect(drawn(shaken, 0, { ...options, scale: 2 })).toHaveLength(2);
        expect(drawn(shaken).length).toBeGreaterThan(2);
    });
});

describe('a click with Shift held', () => {
    it('lays its point along the nearest of the eight ways', () => {
        expect(nearestWay([0, 0], [50, 8])).toEqual([1, 0]);
        expect(nearestWay([0, 0], [-50, 44])).toEqual([-1, 1]);
        expect(straightClick([[40, 40]], [203, 52], options)).toEqual([200, 40]);
        expect(straightClick([[40, 40]], [103, 92], options)).toEqual([96, 96]);
    });

    it('stops where one more run comes back to the start', () => {
        expect(straightClick([[40, 40], [200, 40], [200, 120]], [49, 123], options)).toEqual([40, 120]);
    });
});
