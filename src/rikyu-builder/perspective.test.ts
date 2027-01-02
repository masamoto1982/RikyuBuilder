// RB-VER-025-A (docs/quality/TRACEABILITY_MATRIX.md)
//
// Vanishing points and the lines to them: where they lie, off the page too,
// which shape they go with, the horizon shapes share, edge lines halved, and
// a workbook's read back as untrusted.

import { describe, expect, it } from 'vitest';
import { cardRect, duplicateCards, newCard, pageRect, readSavedCards, saveCards, type Card } from './card-model';
import { turnCards, type Point } from './drawing';
import {
    draggedEdge, edgeLines, FARTHEST, fanLines, freshPerspective, hasEdges, horizonOf, lineOver, offHorizon, readPerspective, turnedPerspective, vanishingPoints,
    type Edges, type PointsPerspective, type Segment
} from './perspective';
import { setPerspective } from './perspective-menu';
import { dragEdge, dragPoint, heldPerspectives, perspectiveAt, placedPerspective, placePerspective, takenApart } from './perspective-placing';

const BOX = { x: 100, y: 200, width: 800, height: 400 };
/** How far `point` lies off the line through `segment`. */
const off = ([[x1, y1], [x2, y2]]: Segment, [x, y]: Point): number => Math.abs((x2 - x1) * (y1 - y) - (x1 - x) * (y2 - y1)) / Math.hypot(x2 - x1, y2 - y1);
const near = (points: readonly Point[] | undefined, wanted: readonly Point[]): void => {
    expect(points).toHaveLength(wanted.length);
    points!.forEach(([x, y], at) => {
        expect(x).toBeCloseTo(wanted[at]![0], 3);
        expect(y).toBeCloseTo(wanted[at]![1], 3);
    });
};

let made = 0;
const shape = (name: string, x: number, y: number, columns: number, rows: number, parent?: string): Card => {
    const card = newCard([], name);
    return Object.assign(card, { id: name, name, x, y, columns, rows, ...(parent ? { parent } : {}) });
};
/** A frame with two vanishing points, far off its sides, and a box in it with two of its own. */
const scene = (): { cards: Card[]; koma: Card; hako: Card } => {
    const koma = shape('koma', 80, 80, 100, 60);
    const hako = shape('hako', 400, 400, 20, 10, 'koma');
    const cards = [koma, hako];
    placePerspective(koma, cards, { points: [[-900, 300], [2400, 300]], lines: 12 });
    placePerspective(hako, cards, { points: [[100, 300], [5000, 300]], lines: 6 });
    return { cards, koma, hako };
};
const pointsOf = (card: Card, cards: readonly Card[]): readonly Point[] => (placedPerspective(card, cards) as PointsPerspective).points;

describe('a perspective made in one whose points lie to one side', () => {
    it('is seen as wide as usual', () => {
        const made = (points: readonly Point[]): number => {
            const [left, right] = (freshPerspective(2, BOX, BOX, { points, lines: 12 }) as PointsPerspective).points;
            return Math.sqrt((500 - left![0]) * (right![0] - 500));
        };
        expect(made([[600, 300], [900, 300]])).toBeCloseTo(400 * Math.sqrt(3), 0);
        expect(made([[300, 300], [900, 300]])).toBeCloseTo(Math.sqrt(200 * 400), 0);
    });
});

describe('the lines to a vanishing point', () => {
    it('all run to it, over the whole of the shape, one of them the horizon', () => {
        for (const from of [[-3000, 400], [5000, 400], [500, -4000], [500, 400]] as const) {
            const lines = fanLines(from, BOX, 12);
            expect(lines.length).toBeGreaterThanOrEqual(12);
            expect(lines.every(([start]) => start === from)).toBe(true);
            // Past every corner, so none ends within the shape.
            expect(lines.every((line) => Math.hypot(line[1][0] - from[0], line[1][1] - from[1]) > Math.hypot(900 - from[0], 600 - from[1]) - 1)).toBe(true);
            if (from[1] === 400) expect(lines.some((line) => off(line, [700, 400]) < 1e-6)).toBe(true);
        }
    });

    it('lean with the horizon', () => {
        const lines = fanLines([500, 400], BOX, 12, 7);
        const tilt = (7 * Math.PI) / 180;
        expect(lines.some((line) => off(line, [500 + 100 * Math.cos(tilt), 400 + 100 * Math.sin(tilt)]) < 1e-6)).toBe(true);
    });
});

describe('a line drawn whole', () => {
    it('runs from the vanishing point through the shape without a break, and ends with it', () => {
        const through = (from: Point, to: Point): void => near(lineOver([from, [from[0] + 9000, from[1]]], BOX, [from]) ?? [], [from, to]);
        through([-3000, 400], [900, 400]);
        // From a point in the shape, each line goes its own way alone.
        through([500, 400], [900, 400]);
        near(lineOver([[500, -400], [500, 9000]], BOX, [[500, -400]])!, [[500, -400], [500, 600]]);
    });

    it('takes in every end it is to reach, and is none with nothing to run over', () => {
        near(lineOver([[-5000, 300], [5000, 300]], BOX, [[40, 300], [1200, 300]])!, [[40, 300], [1200, 300]]);
        // Beside the shape, only the ends are left; with none, no line.
        near(lineOver([[-5000, 700], [5000, 700]], BOX, [[40, 700], [90, 700]])!, [[40, 700], [90, 700]]);
        expect(lineOver([[-5000, 700], [5000, 700]], BOX, [])).toBeNull();
        expect(lineOver([[0, 700], [1000, 1700]], BOX, [[0, 700]])).toBeNull();
        // A line with no length is never a point nowhere.
        near(lineOver([[500, 400], [500, 400]], BOX, [[500, 400]])!, [[500, 400], [500, 400]]);
    });
});

describe('edge lines', () => {
    const edges: Edges = [[300, 250], [700, 210], [300, 450], [700, 590]];

    it('meet in the vanishing point every line between them runs to', () => {
        const [point] = vanishingPoints({ edges, lines: 8 });
        const lines = edgeLines({ edges, lines: 8 }, BOX);
        expect(lines).toHaveLength(9);
        for (const line of lines) expect(off(line, point!)).toBeLessThan(1e-6);
        // The middle one goes through the middle of both uprights.
        expect(off(lines[4]!, [300, 350])).toBeLessThan(1e-9);
        expect(off(lines[4]!, [700, 400])).toBeLessThan(1e-9);
    });

    it('that are parallel have none, and their lines are parallel', () => {
        const level: Edges = [[300, 250], [700, 250], [300, 450], [700, 450]];
        expect(vanishingPoints({ edges: level, lines: 4 })).toEqual([]);
        for (const [from, to] of edgeLines({ edges: level, lines: 4 }, BOX)) expect(from[1]).toBeCloseTo(to[1], 9);
    });

    it('dragged by one end, leave the other line where it lies and the uprights parallel', () => {
        const next = draggedEdge(edges, 0, [350, 300])!;
        expect(next[0]).toEqual([350, 300]);
        expect(next[2]![0]).toBeCloseTo(350, 9);
        expect(off([edges[2], edges[3]], next[2])).toBeLessThan(1e-9);
        expect([next[1], next[3]]).toEqual([edges[1], edges[3]]);
    });

    it('are not dragged into a point, nor an upright into one', () => {
        expect(draggedEdge(edges, 0, [700, 210])).toBeNull();
        expect(draggedEdge(edges, 0, [300, 450])).toBeNull();
    });
});

describe('a new perspective', () => {
    it('of two points has them on one level, either side of the shape, in a picture 60 degrees wide', () => {
        const { points } = freshPerspective(2, BOX) as PointsPerspective;
        expect(points[0]![1]).toBe(points[1]![1]);
        expect(points[0]![0]).toBeLessThan(BOX.x);
        expect(points[1]![0]).toBeGreaterThan(BOX.x + BOX.width);
        const eye = Math.sqrt((500 - points[0]![0]) * (points[1]![0] - 500));
        expect((2 * Math.atan(400 / eye) * 180) / Math.PI).toBeCloseTo(60, 0);
    });

    it('inside a shape that has one stands on its horizon, turned otherwise, seen by the same eye', () => {
        const { cards, koma, hako } = scene();
        setPerspective(hako, cards, null);
        setPerspective(hako, cards, 2);
        const [[left, level], [right, other]] = pointsOf(hako, cards) as [Point, Point];
        expect([level, other]).toEqual([300, 300]);
        const middle = 80 + 400;
        const [a, b] = pointsOf(koma, cards) as [Point, Point];
        expect((middle - left) * (right - middle) / ((middle - a[0]) * (b[0] - middle))).toBeCloseTo(1, 2);
        expect(left).not.toBeCloseTo(a[0], 0);
    });

    it('keeps the points it had as a third is added and taken away', () => {
        const { cards, koma } = scene();
        setPerspective(koma, cards, 3);
        expect(pointsOf(koma, cards).slice(0, 2)).toEqual([[-900, 300], [2400, 300]]);
        expect(pointsOf(koma, cards)).toHaveLength(3);
        setPerspective(koma, cards, 2);
        expect(pointsOf(koma, cards)).toEqual([[-900, 300], [2400, 300]]);
        // One point, on the same horizon.
        setPerspective(koma, cards, 1);
        expect(pointsOf(koma, cards)).toEqual([[480, 300]]);
        setPerspective(koma, cards, 'edges');
        expect(hasEdges(koma.perspective!)).toBe(true);
    });
});

describe('where a perspective lies', () => {
    it('moves with its own shape, and with the frame round it, but not within the frame', () => {
        const { cards, koma, hako } = scene();
        hako.x += 80;
        hako.y -= 40;
        expect(pointsOf(hako, cards)).toEqual([[100, 300], [5000, 300]]);
        for (const card of cards) card.x += 16;
        expect(pointsOf(koma, cards)).toEqual([[-884, 300], [2416, 300]]);
        expect(pointsOf(hako, cards)).toEqual([[116, 300], [5016, 300]]);
    });

    it('stays where it is as its shape is stretched from its top-left', () => {
        const { cards, koma, hako } = scene();
        const settle = heldPerspectives(cards);
        Object.assign(koma, { x: 40, y: 48, columns: 105, rows: 64 });
        settle(cards);
        expect(pointsOf(koma, cards)).toEqual([[-900, 300], [2400, 300]]);
        expect(pointsOf(hako, cards)).toEqual([[100, 300], [5000, 300]]);
    });

    it('stays where it is as the frame loses its own, and as the shape is taken out', () => {
        const { cards, koma, hako } = scene();
        setPerspective(koma, cards, null);
        expect(perspectiveAt(koma, cards)).toBeUndefined();
        expect(pointsOf(hako, cards)).toEqual([[100, 300], [5000, 300]]);
        setPerspective(koma, cards, 1);
        const settle = heldPerspectives(cards);
        delete hako.parent;
        settle(cards);
        const level = pointsOf(koma, cards)[0]![1];
        expect(pointsOf(hako, cards)).toEqual([[100, level], [5000, level]]);
    });

    it('takes the frame\'s horizon, which any of the shapes that share it moves', () => {
        const { cards, koma, hako } = scene();
        dragPoint(hako, cards, 0, [150, 260], false);
        expect(pointsOf(hako, cards)).toEqual([[150, 260], [5000, 260]]);
        expect(pointsOf(koma, cards)).toEqual([[-900, 260], [2400, 260]]);
        // Held on the horizon, it goes along it alone.
        dragPoint(koma, cards, 1, [9000, 700], true);
        expect(pointsOf(koma, cards)).toEqual([[-900, 260], [9000, 260]]);
        expect(pointsOf(hako, cards)).toEqual([[150, 260], [5000, 260]]);
    });

    it('lets the third point go anywhere, the horizon staying', () => {
        const { cards, koma } = scene();
        setPerspective(koma, cards, 3);
        dragPoint(koma, cards, 2, [321, -7000], false);
        expect(pointsOf(koma, cards)).toEqual([[-900, 300], [2400, 300], [321, -7000]]);
        dragPoint(koma, cards, 3, [0, 0], false);
        expect(pointsOf(koma, cards)).toHaveLength(3);
    });

    it('is that of the frame for a shape in it with none, and has edge lines dragged on the page', () => {
        const { cards, koma, hako } = scene();
        setPerspective(hako, cards, null);
        expect(perspectiveAt(hako, cards)).toBe(koma);
        expect(placedPerspective(hako, cards)).toBeUndefined();
        setPerspective(koma, cards, 'edges');
        const before = placedPerspective(koma, cards) as { edges: Edges };
        dragEdge(koma, cards, 1, [before.edges[1][0], before.edges[1][1] - 20]);
        expect((placedPerspective(koma, cards) as { edges: Edges }).edges[1]).toEqual([before.edges[1][0], before.edges[1][1] - 20]);
        // A box in it stands on no horizon of its, and a point is not an end to drag.
        setPerspective(hako, cards, 1);
        dragEdge(hako, cards, 0, [0, 0]);
        dragPoint(hako, cards, 0, [500, 100], false);
        expect(pointsOf(hako, cards)).toEqual([[500, 100]]);
        dragPoint(koma, cards, 0, [0, 0], false);
        expect(hasEdges(koma.perspective!)).toBe(true);
    });
});

describe('copying, turning and keeping', () => {
    it('copies a frame with all in it, and a thing alone with its points beside it', () => {
        const { cards, koma, hako } = scene();
        const both = duplicateCards(cards, takenApart(cards, cards), () => `copy-${(made += 1)}`, pageRect('landscape'))!;
        const dx = both[0]!.x - koma.x;
        const dy = both[0]!.y - koma.y;
        near(pointsOf(both[1]!, both), [[100 + dx, 300 + dy], [5000 + dx, 300 + dy]]);
        const [alone] = duplicateCards(cards, takenApart([hako], cards), () => `copy-${(made += 1)}`, pageRect('landscape'))!;
        expect(alone!.parent).toBeUndefined();
        expect(pointsOf(alone!, [alone!])).toEqual([[100 + alone!.x - 400, 300 + alone!.y - 400], [5000 + alone!.x - 400, 300 + alone!.y - 400]]);
        // The original is as it was.
        expect(hako.parent).toBe('koma');
        expect(pointsOf(hako, cards)).toEqual([[100, 300], [5000, 300]]);
    });

    it('turns with its shape, the horizon leaning as it does, and comes back by flips and quarter turns', () => {
        const { cards, koma, hako } = scene();
        const was = structuredClone(cards);
        const turn = (how: Parameters<typeof turnCards>[1]): void => {
            const settle = heldPerspectives(cards, { cards: [koma], how });
            turnCards([koma], how);
            settle(cards);
        };
        turn({ degrees: 30 });
        const leaning = placedPerspective(koma, cards) as PointsPerspective;
        expect(leaning.tilt).toBe(30);
        // Every point stands on the leaning horizon, the box's in it too.
        for (const point of [...leaning.points, ...pointsOf(hako, cards)]) expect(Math.hypot(...offHorizon(horizonOf(leaning), point))).toBeLessThan(1e-6);
        cards.splice(0, 2, ...structuredClone(was));
        const [frame] = cards as [Card, Card];
        for (const how of [{ flip: 'horizontal' }, { flip: 'horizontal' }, { degrees: 90 }, { degrees: 90 }, { degrees: 90 }, { degrees: 90 }] as const) {
            const settle = heldPerspectives(cards, { cards: [frame], how });
            turnCards([frame], how);
            settle(cards);
        }
        expect(cardRect(frame)).toEqual(cardRect(was[0]!));
        near(pointsOf(frame, cards), [[-900, 300], [2400, 300]]);
        expect(frame.perspective).not.toHaveProperty('tilt');
        const edges = turnedPerspective(freshPerspective('edges', BOX), ([x, y]) => [-x, y], { flip: 'horizontal' });
        expect(hasEdges(edges) && edges.edges[0][0]).toBe(-260);
    });

    it('a thing turned within the frame leaves its points, which are the frame\'s to turn', () => {
        const { cards, hako } = scene();
        const settle = heldPerspectives(cards, { cards: [hako], how: { degrees: 90 } });
        turnCards([hako], { degrees: 90 });
        settle(cards);
        expect(pointsOf(hako, cards)).toEqual([[100, 300], [5000, 300]]);
    });

    it('is kept with the workbook, far off the page, and read back the same', () => {
        const { cards } = scene();
        setPerspective(cards[1]!, cards, 'edges');
        const read = readSavedCards(JSON.parse(JSON.stringify(saveCards(cards))), () => `read-${(made += 1)}`);
        expect(read.map((card) => card.perspective)).toEqual(cards.map((card) => card.perspective));
        expect(pointsOf(read[0]!, read)).toEqual([[-900, 300], [2400, 300]]);
    });

    it('reads what is not one as none, and mends what it can', () => {
        const ends = [[0, 0], [100, 0], [0, 50], [100, 90]];
        for (const value of [null, 3, {}, { points: [] }, { points: [[1, 2], [3, 4], [5, 6], [7, 8]] }, { points: [[1, 'x']] }, { points: [[1, Number.NaN]] },
            { edges: ends.slice(1) }, { edges: [...ends.slice(1), null] }, { edges: [[0, 0], [1, 0], [0, 50], [100, 90]] }, { edges: [[0, 0], [100, 0], [0, 1], [100, 90]] }]) {
            expect(readPerspective(value)).toBeUndefined();
        }
        expect(readPerspective({ points: [[1, 2], [30, 44]], lines: 7, tilt: 'x' })).toEqual({ points: [[1, 2], [30, 2]], lines: 12 });
        expect(readPerspective({ points: [[1e99, 2]], lines: 24, tilt: 400 })).toEqual({ points: [[FARTHEST, 2]], lines: 24 });
        expect(readPerspective({ points: [[0, 0]], lines: 6, tilt: 45 })).toEqual({ points: [[0, 0]], lines: 6, tilt: 45 });
        expect(readPerspective({ edges: ends, lines: 16 })).toEqual({ edges: ends, lines: 16 });
        expect(readPerspective({ edges: ends, lines: 3 })).toEqual({ edges: ends, lines: 8 });
    });
});
