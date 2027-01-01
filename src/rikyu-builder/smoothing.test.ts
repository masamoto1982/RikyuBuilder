// RB-VER-024-A (docs/quality/TRACEABILITY_MATRIX.md)

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { fullRadius, smoothedOutline, smoothRing, smoothRings } from './smoothing';

type Point = readonly [number, number];
const rectangle = (width: number, height: number, x = 0, y = 0): Point[] => [[x, y], [x + width, y], [x + width, y + height], [x, y + height]];
const area = (ring: readonly Point[]): number => Math.abs(ring.reduce((sum, [x, y], i) => sum + (x * ring[(i + 1) % ring.length]![1] - ring[(i + 1) % ring.length]![0] * y) / 2, 0));
const box = (ring: readonly Point[]): number[] => [Math.min(...ring.map(([x]) => x)), Math.min(...ring.map(([, y]) => y)), Math.max(...ring.map(([x]) => x)), Math.max(...ring.map(([, y]) => y))];
/** How far `p` lies from the outline `ring`. */
const off = (p: Point, ring: readonly Point[]): number => Math.min(...ring.map((a, i) => {
    const b = ring[(i + 1) % ring.length]!;
    const run = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2;
    const t = run === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / run));
    return Math.hypot(p[0] - a[0] - t * (b[0] - a[0]), p[1] - a[1] - t * (b[1] - a[1]));
}));
const turnOf = (a: Point, b: Point, c: Point): number => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const crossings = (ring: readonly Point[]): number => {
    let count = 0;
    const at = (i: number): Point => ring[i % ring.length]!;
    for (let i = 0; i < ring.length; i += 1) for (let j = i + 2; j < ring.length - (i === 0 ? 1 : 0); j += 1) {
        const [a, b, c, d] = [at(i), at(i + 1), at(j), at(j + 1)];
        if (turnOf(a, b, c) * turnOf(a, b, d) < 0 && turnOf(c, d, a) * turnOf(c, d, b) < 0) count += 1;
    }
    return count;
};
/** How many times `ring` goes from bending one way to bending the other. */
const waves = (ring: readonly Point[]): number => {
    const ways = ring.map((p, i) => turnOf(ring[(i + ring.length - 1) % ring.length]!, p, ring[(i + 1) % ring.length]!)).filter((turn) => Math.abs(turn) > 1e-3).map(Math.sign);
    return ways.filter((way, i) => way !== ways[(i + 1) % ways.length]).length;
};
/** An outline round (100, 100), its points as far out as `reaches` says. */
const starry = (reaches: readonly number[]): Point[] => reaches.map((reach, i) => {
    const angle = (i * 2 * Math.PI) / reaches.length;
    return [100 + reach * Math.cos(angle), 100 + reach * Math.sin(angle)];
});

describe('smoothing an outline', () => {
    it('rounds a rectangle\'s corners as an arc of the radius does, its sides staying where they are', () => {
        for (const [width, height] of [[192, 96], [96, 96], [640, 64], [384, 384]] as const) for (const radius of [8, 16, 24]) {
            const smoothed = smoothRing(rectangle(width, height), radius);
            expect(off([0, 0], smoothed)).toBeCloseTo(radius * (Math.SQRT2 - 1), 0);
            // Nowhere more than a pixel and a half from the arc itself.
            for (let i = 0; i <= 12; i += 1) {
                const angle = Math.PI + (i * Math.PI) / 24;
                expect(off([radius + radius * Math.cos(angle), radius + radius * Math.sin(angle)], smoothed)).toBeLessThan(1.5);
            }
            expect(off([width / 2, 0], smoothed)).toBeLessThan(0.1);
            box(smoothed).forEach((edge, i) => expect(edge).toBeCloseTo([0, 0, width, height][i]!, 0));
        }
    });

    it('wears a hand\'s tremor away, and comes to the ellipse its box holds without a jump', () => {
        const shaky = starry(Array.from({ length: 64 }, (_, i) => 80 + (i % 2 === 0 ? 5 : -5)));
        expect(waves(shaky)).toBeGreaterThan(60);
        expect(waves(smoothRing(shaky, 32))).toBe(0);
        for (const ring of [shaky, rectangle(640, 40), rectangle(200, 120), starry([90, 30, 90, 30, 90, 30, 90, 30, 90, 30])]) {
            const full = fullRadius(ring);
            const [left, top, right, bottom] = box(ring) as [number, number, number, number];
            const astray = (radius: number): number => Math.max(...smoothRing(ring, radius).map(([x, y]) =>
                Math.abs(Math.hypot((2 * (x - left)) / (right - left) - 1, (2 * (y - top)) / (bottom - top) - 1) - 1)));
            expect(astray(full)).toBeLessThan(1e-9);
            expect(astray(full * 0.995)).toBeLessThan(0.02);
        }
    });

    it('leaves as it is what is not smoothed, and what has no area', () => {
        const ring = rectangle(96, 64);
        expect(smoothRing(ring, 0)).toBe(ring);
        const flat: Point[] = [[0, 0], [50, 0], [100, 0]];
        expect(smoothRing(flat, 16)).toBe(flat);
    });

    it('never crosses itself, leaves its box, or gains a wave, whatever the outline and the radius', () => {
        fc.assert(fc.property(fc.array(fc.double({ min: 30, max: 100, noNaN: true }), { minLength: 3, maxLength: 24 }), fc.double({ min: 0.02, max: 1.1, noNaN: true }), (reaches, part) => {
            const ring = starry(reaches);
            fc.pre(area(ring) > 200);
            const smoothed = smoothRing(ring, fullRadius(ring) * part);
            expect(smoothed.flat().every(Number.isFinite)).toBe(true);
            expect(crossings(smoothed)).toBe(0);
            box(smoothed).forEach((edge, i) => expect(Math.abs(edge - box(ring)[i]!)).toBeLessThan(0.1));
            expect(waves(smoothed)).toBeLessThanOrEqual(Math.max(waves(ring), 0));
        }), { numRuns: 60, seed: 24 });
    });

    it('keeps a hole in its outline, smoothing it less where it must', () => {
        const middle = [rectangle(160, 160), rectangle(80, 80, 40, 40)];
        expect(smoothRings(middle, 1000).map(area).every((each, i) => Math.abs(each - Math.PI * [6400, 1600][i]!) < 20)).toBe(true);
        // One in a corner would be left outside the circle.
        const [outer, hole] = smoothRings([rectangle(160, 160), rectangle(24, 24, 6, 6)], 1000);
        expect(hole!.every(([x, y]) => off([x, y], outer!) > 0 && x > 0 && y > 0)).toBe(true);
        expect(off([0, 0], outer!)).toBeLessThan(13);
    });

    it('works out an outline once for a size and a radius', () => {
        const rings = [[[0, 0], [1, 0], [1, 1], [0, 1]]] as const;
        const made = smoothedOutline(rings, 96, 64, 8);
        expect(smoothedOutline(rings, 96, 64, 8)).toBe(made);
        expect(smoothedOutline(rings, 96, 64, 16)).not.toEqual(made);
    });
});
