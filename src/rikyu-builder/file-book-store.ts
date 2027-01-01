// The desktop app's store (SPECIFICATION.md): every project in one JSON file
// in the app's data folder, and a second copy of it beside it. The app may be
// stopped at any moment, in the middle of writing a file too, so each change
// writes one copy and then the other, and one of them is whole throughout.
// Which copy is read, and which is written first, the Rust core says
// (`rust/src/keeping.rs`, proved with Kani).

import { inOrderMade, LEGACY_KEY, nextRecord, summaryOf, type BookStore, type StoredBook } from './book-store';
import { keepingFound, keepingPlan } from './core';

/** The few calls of the desktop app's file system the store makes (`@tauri-apps/plugin-fs`). */
export interface AppDataFiles {
    readonly exists: (name: string) => Promise<boolean>;
    readonly read: (name: string) => Promise<string>;
    readonly write: (name: string, text: string) => Promise<void>;
}

export const BOOK_FILE = 'rikyu-builder-workbook.json';
export const SPARE_FILE = 'rikyu-builder-workbook-spare.json';
const FILES = [BOOK_FILE, SPARE_FILE] as const;
const FILE_VERSION = 2;

/** What the file holds: every project, and which was shown last. What is not understood in it is carried along as it is. */
interface StoredProjects {
    readonly version: typeof FILE_VERSION;
    readonly shown: string | null;
    readonly books: readonly unknown[];
}

const isObject = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object';
const isStoredBook = (value: unknown): value is StoredBook => isObject(value) && typeof value.key === 'string';

/** The projects a copy's JSON holds, or null when it holds none that can be read. */
const projectsIn = (parsed: unknown): StoredProjects | null => {
    if (!isObject(parsed)) return null;
    if (Array.isArray(parsed.books)) {
        return { ...parsed, version: FILE_VERSION, shown: typeof parsed.shown === 'string' ? parsed.shown : null, books: parsed.books };
    }
    // The file kept before projects: one workbook, `current`.
    if (parsed.book === undefined || parsed.book === null) return null;
    const updatedAt = typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString();
    return { version: FILE_VERSION, shown: null, books: [{ key: LEGACY_KEY, book: parsed.book, updatedAt }] };
};

const parse = (text: string): unknown => {
    try {
        return JSON.parse(text);
    } catch {
        return undefined;
    }
};

/** The projects kept in a JSON file, and its spare copy, in the desktop app's data folder. */
export const createFileBookStore = (files: AppDataFiles): BookStore => {
    const copy = async (name: string): Promise<{ found: number; projects: StoredProjects | null }> => {
        const text = (await files.exists(name)) ? await files.read(name) : '';
        const parsed = parse(text);
        const projects = projectsIn(parsed);
        const version = isObject(parsed) && typeof parsed.version === 'number' ? parsed.version : undefined;
        return { found: keepingFound(text.trim() === '', projects !== null, version), projects };
    };
    /** The projects kept, and the files in the order to write them in; fails where they can neither be read nor written over. */
    const open = async (): Promise<{ kept: StoredProjects; order: readonly string[] }> => {
        const copies = [await copy(BOOK_FILE), await copy(SPARE_FILE)] as const;
        const plan = keepingPlan(copies[0].found, copies[1].found);
        if (plan === null) {
            throw new Error(`${BOOK_FILE}, in the app's data folder, is damaged or was kept by a newer Rikyu Builder; it is left as it is, and nothing is saved over it.`);
        }
        const kept = plan.read === null ? null : copies[plan.read]!.projects;
        return { kept: kept ?? { version: FILE_VERSION, shown: null, books: [] }, order: plan.write.map((at) => FILES[at]!) };
    };
    // One after another, so two changes never write over each other, and nothing is read while a copy is half written.
    let queue: Promise<unknown> = Promise.resolve();
    const inTurn = <T>(task: () => Promise<T>): Promise<T> => {
        const next = queue.then(task);
        queue = next.catch(() => undefined);
        return next;
    };
    const change = (edit: (kept: StoredProjects) => StoredProjects): Promise<void> => inTurn(async () => {
        const { kept, order } = await open();
        const text = JSON.stringify(edit(kept), null, 2);
        for (const name of order) await files.write(name, text);
    });
    const kept = (): Promise<StoredProjects> => inTurn(async () => (await open()).kept);
    const changeBook = (key: string, edit: (book: StoredBook) => StoredBook): ((kept: StoredProjects) => StoredProjects) =>
        (all) => ({ ...all, books: all.books.map((each) => (isStoredBook(each) && each.key === key ? edit(each) : each)) });
    return {
        list: async () => inOrderMade((await kept()).books.filter(isStoredBook).map(summaryOf)),
        load: async (key) => (await kept()).books.filter(isStoredBook).find((each) => each.key === key)?.book ?? null,
        save: (key, book, name) => change((all) => (all.books.some((each) => isStoredBook(each) && each.key === key)
            ? changeBook(key, (before) => nextRecord(before, key, book, name))(all)
            : { ...all, books: [...all.books, nextRecord(undefined, key, book, name)] })),
        rename: (key, name) => change(changeBook(key, (before) => ({ ...before, name }))),
        remove: (key) => change((all) => ({ ...all, books: all.books.filter((each) => !(isStoredBook(each) && each.key === key)) })),
        shown: async () => (await kept()).shown,
        setShown: (key) => change((all) => ({ ...all, shown: key }))
    };
};
