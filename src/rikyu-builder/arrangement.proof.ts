// RB-VER-008-P and RB-VER-010-P — shapes inside shapes, their order, and
// turning them, on every small arrangement.

import { describe, it } from 'vitest';
import { prover, sequences, span } from '../proof-support';
import { ancestorsOf, newCard, restackCards, SQUARE, treeOrder, type Card } from './card-model';
import { turnCards } from './drawing';

const card = (id: string, x: number, y: number, columns: number, rows: number): Card =>
    ({ ...newCard([], id), name: id, x, y, columns, rows });

describe('RB-VER-008-P: shapes inside shapes', () => {
    const IDS = ['a', 'b', 'c', 'd'];

    it('come out as a tree in drawing order, whatever 4 shapes are said to be inside', () => {
        const proof = prover();
        // Each is said to be inside nothing, any of the four (itself too), or a shape that is not there.
        for (const parents of sequences([undefined, ...IDS, 'gone'], 4)) {
            proof.next();
            const cards = parents.map((parent, at) => ({ id: IDS[at]!, ...(parent === undefined ? {} : { parent }) }) as Card);
            const ordered = treeOrder([...cards]);
            const place = (id: string): number => ordered.findIndex((each) => each.id === id);
            proof.holds(ordered.length === 4 && IDS.every((id) => place(id) >= 0), () => ({ parents, ordered }));
            for (const each of ordered) {
                proof.holds(each.parent === undefined || place(each.parent) < place(each.id), () => ({ parents, ordered, each }));
                proof.holds(!ancestorsOf(each, ordered).includes(each), () => ({ parents, ordered, each }));
                // A shape's insides follow it with nothing else between, so they move with it in the stack.
                const inside = ordered.filter((other) => ancestorsOf(other, ordered).includes(each)).map((other) => place(other.id));
                proof.holds(inside.every((at, index) => at === place(each.id) + 1 + index), () => ({ parents, ordered, each }));
            }
            // What was sound already keeps its parents.
            const sound = parents.every((_, at) => {
                const seen = new Set<string>();
                let id: string | undefined = IDS[at];
                while (id !== undefined) {
                    if (seen.has(id) || !IDS.includes(id)) return false;
                    seen.add(id);
                    id = parents[IDS.indexOf(id)];
                }
                return true;
            });
            proof.holds(!sound || cards.every((each, at) => each.parent === parents[at]), () => ({ parents, ordered }));
        }
        proof.covered(6 ** 4);
    });

    it('lose none and gain none when any of them are brought forward or sent back, the others keeping their order', () => {
        const proof = prover();
        const spots = [0, 1, 4];
        for (const at of sequences(spots, 4)) for (const chosen of span(1, 15)) for (const how of ['front', 'forward', 'backward', 'back'] as const) {
            proof.next();
            const cards = at.map((x, index) => card(IDS[index]!, x * SQUARE, 0, 2, 2));
            const picked = cards.filter((_, index) => (chosen >> index) & 1);
            const before = cards.map((each) => each.id);
            const changed = restackCards(cards, picked, how);
            const after = cards.map((each) => each.id);
            const only = (ids: string[], wanted: boolean): string => ids.filter((id) => picked.some((each) => each.id === id) === wanted).join('');
            proof.holds([...after].sort().join('') === 'abcd' && changed === (after.join('') !== before.join('')), () => ({ at, chosen, how, after, changed }));
            proof.holds(only(after, true) === only(before, true) && only(after, false) === only(before, false), () => ({ at, chosen, how, after }));
        }
        proof.covered(3 ** 4 * 15 * 4);
    });
});

describe('RB-VER-010-P: turning shapes', () => {
    const boxOf = (cards: readonly Card[]): string => JSON.stringify(cards.map(({ x, y, rows, columns, path }) => ({ x, y, rows, columns, path })));

    it('gives back two shapes flipped twice, whatever their places and sizes', () => {
        const proof = prover();
        for (const [x, y, columns, rows] of sequences(span(1, 5), 4)) for (const corners of [1, 3, 4]) for (const flip of ['horizontal', 'vertical'] as const) {
            proof.next();
            const cards = [card('a', 0, 0, 3, 2), card('b', x! * SQUARE, y! * SQUARE, columns!, rows!)];
            for (const each of cards) each.corners = corners;
            const before = boxOf(cards);
            turnCards(cards, { flip });
            turnCards(cards, { flip });
            proof.holds(boxOf(cards) === before, () => ({ x, y, columns, rows, corners, flip, before, after: boxOf(cards) }));
        }
        proof.covered(5 ** 4 * 3 * 2);
    });

    it('swaps a rectangle\'s and an ellipse\'s width and height at a quarter turn, keeping its form', () => {
        const proof = prover();
        for (const columns of span(1, 24)) for (const rows of span(1, 24)) for (const corners of [1, 4]) for (const degrees of [90, 270, -90]) {
            proof.next();
            const one = card('a', 40 * SQUARE, 40 * SQUARE, columns, rows);
            one.corners = corners;
            turnCards([one], { degrees });
            // An odd difference of sides puts the turned box half a square off the grid, so it takes in one square more.
            const spare = (columns + rows) % 2;
            proof.holds(one.path === undefined && one.columns === rows + spare && one.rows === columns + spare, () => ({ columns, rows, corners, degrees, got: [one.columns, one.rows, one.path] }));
        }
        proof.covered(24 * 24 * 2 * 3);
    });
});
