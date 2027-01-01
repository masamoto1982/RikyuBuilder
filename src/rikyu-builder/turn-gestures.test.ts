// RB-VER-019-C (docs/quality/TRACEABILITY_MATRIX.md)

import { describe, expect, it } from 'vitest';
import { edgesOf, swiped, WHEEL_REST, wheelTurning, type PageEdges, type WheelTurn } from './turn-gestures';

const whole: PageEdges = { left: true, right: true, top: true, bottom: true };
const inside: PageEdges = { left: false, right: false, top: false, bottom: false };

describe('a swipe', () => {
    it('is read by the way the finger went', () => {
        expect([swiped(0, -120, whole), swiped(0, 120, whole), swiped(120, 10, whole), swiped(-120, 10, whole)]).toEqual(['up', 'down', 'right', 'left']);
    });

    it('is none when short or slanting', () => {
        expect([swiped(0, -79, whole), swiped(79, 0, whole), swiped(100, 90, whole), swiped(-90, 100, whole)]).toEqual([null, null, null, null]);
    });

    it('is none where the page could still move that way as it began', () => {
        expect([swiped(0, -120, inside), swiped(0, 120, inside), swiped(120, 0, inside), swiped(-120, 0, inside)]).toEqual([null, null, null, null]);
        // Going up asks for what is below: only the page's foot matters to it.
        expect(swiped(0, -120, { ...inside, bottom: true })).toBe('up');
        expect(swiped(0, 120, { ...inside, bottom: true })).toBeNull();
    });
});

describe('the edges of a page', () => {
    it('are both met where all of it is in sight, and within a pixel', () => {
        expect(edgesOf(0, 500, 500)).toEqual([true, true]);
        expect(edgesOf(0, 500, 900)).toEqual([true, false]);
        expect(edgesOf(200, 500, 900)).toEqual([false, false]);
        expect(edgesOf(399.4, 500, 900)).toEqual([false, true]);
    });
});

describe('the wheel', () => {
    /** Steps down by `dys`, 16 ms apart, from `at`. */
    const roll = (turn: ReturnType<typeof wheelTurning>, dys: readonly number[], edges: PageEdges = whole, at = 0): WheelTurn[] =>
        dys.map((dy, index) => turn({ dx: 0, dy, at: at + index * 16 }, () => edges));
    const ways = (turns: readonly WheelTurn[]): number[] => turns.map(({ way }) => way);

    it('turns one sheet by one movement, however large and however long it glides', () => {
        const turns = roll(wheelTurning(), [120, 400, 900, 300, 80, 20, 4, 1]);
        expect(ways(turns)).toEqual([1, 0, 0, 0, 0, 0, 0, 0]);
        expect(turns.every(({ taken }) => taken)).toBe(true);
    });

    it('takes the next movement once it has rested, back as well as on', () => {
        const turn = wheelTurning();
        expect(ways(roll(turn, [120]))).toEqual([1]);
        expect(ways(roll(turn, [120], whole, WHEEL_REST))).toEqual([0]);
        expect(ways(roll(turn, [-120], whole, 2 * WHEEL_REST + 1))).toEqual([-1]);
    });

    it('adds up the small steps of a trackpad', () => {
        expect(ways(roll(wheelTurning(), [8, 8, 8, 8, 8]))).toEqual([0, 0, 0, 1, 0]);
    });

    it('scrolls a page that can move, and turns by the movement after it came to the edge', () => {
        const turn = wheelTurning();
        // The page comes to its foot partway: the movement began above it.
        expect(turn({ dx: 0, dy: 120, at: 0 }, () => inside)).toEqual({ way: 0, taken: false });
        expect(turn({ dx: 0, dy: 120, at: 16 }, () => whole)).toEqual({ way: 0, taken: false });
        expect(turn({ dx: 0, dy: 120, at: 500 }, () => ({ ...inside, bottom: true }))).toEqual({ way: 1, taken: true });
    });

    it('leaves a movement across to the page', () => {
        expect(wheelTurning()({ dx: 200, dy: 40, at: 0 }, () => whole)).toEqual({ way: 0, taken: false });
    });
});
