// RB-VER-027-A (docs/quality/TRACEABILITY_MATRIX.md)
//
// The sums of seeing, by their figures: where and how large an eye sees a
// place, the eye a picture's vanishing points give, and the size of a thing
// by how far its foot lies off the horizon, which is the same size.

import { describe, expect, it } from 'vitest';
import { focalBetween, focalOf, LEAST_OFF, lookingOf, seenFrom, sizeAt, staysOff, USUAL_WIDE, type Eye, type Place } from './eye';

/** The eye of the specification's own example: a picture 480 by 270, seen 60 degrees wide from 150 up. */
const EYE: Eye = { at: [0, -400, 150], turn: 0, focal: focalOf(480, 60), middle: [240, 135], lean: 0 };
const near = (got: readonly number[], wanted: readonly number[]): void => {
    expect(got).toHaveLength(wanted.length);
    got.forEach((each, at) => expect(each).toBeCloseTo(wanted[at]!, 6));
};

describe('what an eye sees', () => {
    it('is nearer the horizon and smaller the further off, by the one sum', () => {
        const focal = 240 * Math.sqrt(3);
        expect(EYE.focal).toBeCloseTo(focal, 9);
        for (const y of [0, 200, 1000]) {
            const seen = seenFrom(EYE, [50, y, 0])!;
            near(seen.spot, [240 + (focal * 50) / (y + 400), 135 + (focal * 150) / (y + 400)]);
            expect(seen.scale).toBeCloseTo(focal / (y + 400), 9);
            expect(seen.deep).toBe(y + 400);
        }
    });
    it('has the horizon across every thing at the height of the eye', () => {
        for (const place of [[50, 200, 150], [-300, 900, 150], [0, -399, 150]] as const) expect(seenFrom(EYE, place)!.spot[1]).toBeCloseTo(135, 6);
        // So things as tall, near and far, are all crossed at one part of their height.
        for (const y of [0, 300, 2000]) {
            const { spot, scale } = seenFrom(EYE, [0, y, 0])!;
            expect((spot[1] - 135) / (160 * scale)).toBeCloseTo(150 / 160, 9);
        }
    });
    it('turns to the right, and sees nothing behind it', () => {
        const turned = { ...EYE, turn: 30 };
        const ahead: Place = [400 * Math.tan(Math.PI / 6), 0, 150];
        near(seenFrom(turned, ahead)!.spot, [240, 135]);
        expect(seenFrom(turned, [0, 0, 0])!.spot[0]).toBeLessThan(240);
        expect(seenFrom({ ...EYE, turn: 90 }, [100, -400, 150])!.deep).toBeCloseTo(100, 9);
        expect(seenFrom(EYE, [0, -400, 0])).toBeNull();
        expect(seenFrom(EYE, [0, -500, 0])).toBeNull();
    });
    it('leans with the horizon, as large', () => {
        const level = seenFrom(EYE, [50, 200, 0])!;
        const lean = seenFrom({ ...EYE, lean: 90 }, [50, 200, 0])!;
        expect(lean.scale).toBe(level.scale);
        near(lean.spot, [240 - (level.spot[1] - 135), 135 + (level.spot[0] - 240)]);
    });
});

describe('the eye of a picture with vanishing points', () => {
    /** Where lines running `way` on the ground run to, as the eye sees them. */
    const runsTo = (eye: Omit<Eye, 'at'>, [x, y]: readonly [number, number]): readonly [number, number] => seenFrom({ ...eye, at: [0, 0, 0] }, [x * 1e9, y * 1e9, 0])!.spot;
    it('sees lines into the distance run to the left one and those across to the right', () => {
        for (const points of [[[-300, 200], [900, 200]], [[900, 200], [-300, 200]], [[190, 200], [5000, 200]]] as const) {
            const eye = lookingOf(points, 0, [240, 90], 480)!;
            const [left, right] = [Math.min(points[0][0], points[1][0]), Math.max(points[0][0], points[1][0])];
            expect(eye.focal).toBeCloseTo(Math.sqrt((240 - left) * (right - 240)), 9);
            expect(eye.middle).toEqual([240, 200]);
            near(runsTo(eye, [0, 1]), [left, 200]);
            near(runsTo(eye, [1, 0]), [right, 200]);
        }
    });
    it('sees them so on a horizon that leans', () => {
        const along = (by: number): [number, number] => [240 + by * Math.cos(Math.PI / 9), 135 + by * Math.sin(Math.PI / 9)];
        const eye = lookingOf([along(-500), along(700)], 20, [240, 135], 480)!;
        expect(eye.focal).toBeCloseTo(Math.sqrt(500 * 700), 6);
        near(runsTo(eye, [0, 1]), along(-500));
        near(runsTo(eye, [1, 0]), along(700));
    });
    it('is as wide as usual for one alone, turned to have it where it is', () => {
        const eye = lookingOf([[240, 100]], 0, [240, 135], 480)!;
        expect(eye.turn).toBe(0);
        expect(eye.focal).toBeCloseTo((480 * Math.sqrt(3)) / 2, 9);
        near(runsTo(lookingOf([[300, 100]], 0, [240, 135], 480)!, [0, 1]), [300, 100]);
    });
    it('is none where both lie to one side, or there is no point', () => {
        expect(lookingOf([[300, 100], [900, 100]], 0, [240, 135], 480)).toBeNull();
        expect(lookingOf([[240, 100], [900, 100]], 0, [240, 135], 480)).toBeNull();
        expect(lookingOf([], 0, [240, 135], 480)).toBeNull();
        expect(focalBetween(-3, 4)).toBeNull();
        expect(focalBetween(9, 4)).toBe(6);
        expect(focalOf(100, 90)).toBeCloseTo(50, 9);
        expect(USUAL_WIDE).toBe(60);
    });
});

describe('the size of a thing by its foot', () => {
    it('is as its foot is far from the horizon, and back as it was', () => {
        expect(sizeAt(3, 120, 60)).toBe(1.5);
        expect(sizeAt(3, 120, 240)).toBe(6);
        // Hung from above, as it would stand.
        expect(sizeAt(3, -120, -60)).toBe(1.5);
        for (const was of [0.1, 7.3, 1 / 3]) expect(sizeAt(was, 77.7, 77.7)).toBe(was);
    });
    it('never comes to the horizon, nor over it', () => {
        expect(sizeAt(3, 120, 8)).toBeCloseTo(0.2, 12);
        for (const off of [7.9, 0, -300]) expect(sizeAt(3, 120, off)).toBe(sizeAt(3, 120, LEAST_OFF));
        expect(sizeAt(3, -120, 300)).toBe(sizeAt(3, -120, -LEAST_OFF));
        expect([staysOff(8, 1), staysOff(7.9, 1), staysOff(-8, -1), staysOff(8, -1)]).toEqual([true, false, true, false]);
    });
    it('is the size an eye sees it, wherever it stands', () => {
        const eye: Eye = { ...EYE, turn: 25, lean: 12 };
        const off = ([x, y]: readonly [number, number]): number => (y - 135) * Math.cos(Math.PI / 15) - (x - 240) * Math.sin(Math.PI / 15);
        const first = seenFrom(eye, [50, 200, 0])!;
        for (const place of [[-80, 700, 0], [300, 90, 0], [0, 5000, 0]] as const) {
            const seen = seenFrom(eye, place)!;
            expect(sizeAt(first.scale, off(first.spot), off(seen.spot))).toBeCloseTo(seen.scale, 9);
        }
    });
});
