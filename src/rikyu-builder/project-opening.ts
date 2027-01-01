// Which of the projects kept can be put on the canvas: one that cannot be
// read is left as it is, as a blank workbook shown in its place would be
// saved over it at the next change.

import { workbookProblem, type BookStore, type ProjectSummary } from './book-store';

export const reasonOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/** Project `key`'s workbook; fails, saying why, where it cannot be opened. */
export const readProject = async (store: BookStore, key: string): Promise<unknown> => {
    const book = await store.load(key);
    const problem = book === null ? 'The project is no longer kept.' : workbookProblem(book);
    if (problem !== null) throw new Error(problem);
    return book;
};

/** The project `last` shown, or else the first that can be read; and those tried before it, with why each could not. */
export const firstReadable = async (
    store: BookStore,
    projects: readonly ProjectSummary[],
    last: string | null
): Promise<{ readonly opened: { readonly key: string; readonly book: unknown } | null; readonly unread: readonly string[] }> => {
    const unread: string[] = [];
    for (const { key, name } of [...projects.filter((each) => each.key === last), ...projects.filter((each) => each.key !== last)]) {
        try {
            return { opened: { key, book: await readProject(store, key) }, unread };
        } catch (error) {
            unread.push(`${name} (${reasonOf(error)})`);
        }
    }
    return { opened: null, unread };
};
