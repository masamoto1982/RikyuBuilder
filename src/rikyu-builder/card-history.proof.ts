// RB-VER-006-P — undo and redo, model-checked.
//
// A history that keeps a bounded number of states over a finite alphabet has
// finitely many states of its own. This walks all of them, from the empty
// one by every operation until no new one is found, so the laws hold after
// any sequence of operations, however long, for these limits and letters.
//
// The model is a zipper: what can be undone, where the workbook stands, and
// what can be redone, with no index to get wrong.

import { describe, it } from 'vitest';
import { prover } from '../proof-support';
import { createHistory, type History } from './card-history';

interface Model {
    readonly past: readonly string[];
    readonly now: string | null;
    readonly ahead: readonly string[];
}

const LETTERS = ['a', 'b', 'c'];

/** Each operation on the history and what the model says it does and answers. */
const operations = (limit: number): readonly { name: string; run: (history: History) => unknown; means: (model: Model) => { next: Model; answer: unknown } }[] => [
    ...LETTERS.flatMap((letter) => [
        {
            name: `reset ${letter}`,
            run: (history: History) => history.reset(letter),
            means: () => ({ next: { past: [], now: letter, ahead: [] }, answer: undefined })
        },
        {
            name: `record ${letter}`,
            run: (history: History) => history.record(letter),
            means: (model: Model) => model.now === letter
                ? { next: model, answer: false }
                : { next: { past: (model.now === null ? [] : [...model.past, model.now]).slice(-(limit - 1)), now: letter, ahead: [] }, answer: true }
        },
        {
            name: `amend ${letter}`,
            run: (history: History) => history.amend(letter),
            means: (model: Model) => ({ next: model.now === null ? model : { ...model, now: letter }, answer: undefined })
        }
    ]),
    {
        name: 'undo',
        run: (history) => history.undo(),
        means: (model) => model.past.length === 0 || model.now === null
            ? { next: model, answer: null }
            : { next: { past: model.past.slice(0, -1), now: model.past.at(-1)!, ahead: [model.now, ...model.ahead] }, answer: model.past.at(-1) }
    },
    {
        name: 'redo',
        run: (history) => history.redo(),
        means: (model) => model.ahead.length === 0 || model.now === null
            ? { next: model, answer: null }
            : { next: { past: [...model.past, model.now], now: model.ahead[0]!, ahead: model.ahead.slice(1) }, answer: model.ahead[0] }
    }
];

/** Every model there is: `k` states kept (1 to `limit`), each a letter, the workbook at any of them; and the empty one. */
const modelCount = (limit: number): number => Array.from({ length: limit }, (_, at) => (at + 1) * LETTERS.length ** (at + 1)).reduce((sum, each) => sum + each, 1);

describe('RB-VER-006-P: undo and redo in every state they can reach', () => {
    it.each([2, 3, 4])('does what the zipper does, however many operations, keeping %i states', (limit) => {
        const proof = prover();
        const seen = new Set<string>();
        const waiting: Model[] = [{ past: [], now: null, ahead: [] }];
        const at = (model: Model): History => {
            const history = createHistory(limit);
            if (model.now !== null) history.take({ states: [...model.past, model.now, ...model.ahead], at: model.past.length });
            return history;
        };
        for (let model = waiting.pop(); model; model = waiting.pop()) {
            const key = JSON.stringify(model);
            if (seen.has(key)) continue;
            seen.add(key);
            proof.next();
            for (const operation of operations(limit)) {
                const history = at(model);
                const answer = operation.run(history);
                const { next, answer: meant } = operation.means(model);
                const kept = history.keep();
                const states = next.now === null ? [] : [...next.past, next.now, ...next.ahead];
                proof.holds(answer === meant, () => ({ model, operation: operation.name, answer, meant }));
                proof.holds(JSON.stringify(kept.states) === JSON.stringify(states) && kept.at === (next.now === null ? -1 : next.past.length),
                    () => ({ model, operation: operation.name, kept, next }));
                proof.holds(history.canUndo() === next.past.length > 0 && history.canRedo() === next.ahead.length > 0,
                    () => ({ model, operation: operation.name, next }));
                waiting.push(next);
            }
        }
        proof.covered(modelCount(limit));
    });
});
