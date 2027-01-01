// Where Rikyu Builder keeps its projects between visits (SPECIFICATION.md):
// a store of its own, apart from any language's session, so the
// workbooks are saved alone and Rikyu Builder can stand apart from Ajisai.
//
// A project is one workbook with a name. The store keeps every project and
// which of them was shown last, so the app opens on it again.
//
// On the web it is the IndexedDB database `RikyuBuilderDB`, named apart from
// every other app's: an app served from another path of the same site shares
// the site's databases, and two apps writing one record would write over
// each other. In the desktop app it is a JSON file in the app's data folder
// (`file-book-store.ts`). `book-saver.ts` says when a workbook is saved. A store kept before projects held one workbook under the key
// `current`; it is read as a project of that key with no name yet.

import { savedSheetCount } from './card-model';
import { workbookVerdict } from './core';

/** A project as the project list shows it, without its workbook. */
export interface ProjectSummary {
    readonly key: string;
    /** Its name, or '' for the workbook kept before projects had names. */
    readonly name: string;
    readonly createdAt: string;
    readonly updatedAt: string;
}

/** What Rikyu Builder asks of the place its projects are kept. */
export interface BookStore {
    /** Every project kept, in the order they were made. */
    readonly list: () => Promise<ProjectSummary[]>;
    /** A project's workbook, as saved (read back as untrusted), or null when none is kept under `key`. */
    readonly load: (key: string) => Promise<unknown>;
    /** Saves a project's workbook, making the project, named `name`, when none is kept under `key`. */
    readonly save: (key: string, book: unknown, name?: string) => Promise<void>;
    /**
     * Saves a project's workbook as the page is left, when nothing of the page
     * runs again: asked for whole at once, with no answer. Where there is
     * none, or the project was not read before, the saves under way must do.
     */
    readonly saveLeaving?: (key: string, book: unknown) => void;
    readonly rename: (key: string, name: string) => Promise<void>;
    readonly remove: (key: string) => Promise<void>;
    /** The project shown last, or null when none was. */
    readonly shown: () => Promise<string | null>;
    readonly setShown: (key: string) => Promise<void>;
}

export const BOOK_DATABASE = 'RikyuBuilderDB';
const BOOK_DATABASE_VERSION = 2;
const BOOKS = 'books';
/** Which project was shown last, kept apart from the workbooks. */
const META = 'meta';
const SHOWN = 'shown';
/** The key of the one workbook kept before projects. */
export const LEGACY_KEY = 'current';

export interface StoredBook {
    readonly key: string;
    readonly name?: string;
    readonly book: unknown;
    readonly createdAt?: string;
    readonly updatedAt?: string;
}

export const summaryOf = (stored: StoredBook): ProjectSummary => ({
    key: stored.key,
    name: typeof stored.name === 'string' ? stored.name : '',
    createdAt: stored.createdAt ?? stored.updatedAt ?? '',
    updatedAt: stored.updatedAt ?? ''
});

export const inOrderMade = (summaries: ProjectSummary[]): ProjectSummary[] =>
    summaries.sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.key.localeCompare(b.key));

/** The record a save writes: the project's name and when it was made kept from `before`, if it was kept. */
export const nextRecord = (before: StoredBook | undefined, key: string, book: unknown, name: string | undefined): StoredBook => {
    const now = new Date().toISOString();
    return {
        key,
        name: before?.name ?? name ?? '',
        book,
        createdAt: before?.createdAt ?? before?.updatedAt ?? now,
        updatedAt: now
    };
};

/** A request's answer: for reading. A write is kept only once its transaction has ended (`written`). */
const settle = <T>(request: IDBRequest<T>): Promise<T> =>
    new Promise((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });

/** Ends once `transaction` has put its writes in the database, and fails where it did not, as for want of room. */
const written = (transaction: IDBTransaction): Promise<void> =>
    new Promise((resolve, reject) => {
        transaction.oncomplete = () => resolve();
        transaction.onabort = () => reject(transaction.error ?? new Error('The browser did not keep the change.'));
    });

/**
 * The projects kept in the browser's IndexedDB, under `RikyuBuilderDB`.
 * `blocked` is told when another tab of the app, still on an older version,
 * holds the database open so it cannot be brought up to this one: nothing is
 * read or saved until that tab is closed or reloaded.
 */
export const BOOK_STORE_BLOCKED = 'rikyu-builder-store-blocked';
export const createIndexedDbBookStore = (
    factory: () => IDBFactory = () => indexedDB,
    blocked: () => void = () => { window.dispatchEvent(new Event(BOOK_STORE_BLOCKED)); }
): BookStore => {
    let opening: Promise<IDBDatabase> | null = null;
    const open = (): Promise<IDBDatabase> => {
        opening ??= new Promise<IDBDatabase>((resolve, reject) => {
            const request = factory().open(BOOK_DATABASE, BOOK_DATABASE_VERSION);
            request.onblocked = () => blocked();
            request.onupgradeneeded = () => {
                if (!request.result.objectStoreNames.contains(BOOKS)) {
                    request.result.createObjectStore(BOOKS, { keyPath: 'key' });
                }
                if (!request.result.objectStoreNames.contains(META)) {
                    request.result.createObjectStore(META, { keyPath: 'key' });
                }
            };
            request.onsuccess = () => {
                // A newer version of the app opened in another tab is let in:
                // this tab lets go, and opens the database again when next it reads or saves.
                request.result.onversionchange = () => {
                    request.result.close();
                    opening = null;
                    opened = null;
                };
                opened = request.result;
                resolve(request.result);
            };
            request.onerror = () => {
                opening = null;
                reject(request.error);
            };
        });
        return opening;
    };
    /** The database once it is open, and each project as it was last read or written here: what a save needs that cannot wait. */
    let opened: IDBDatabase | null = null;
    const seen = new Map<string, StoredBook>();
    const see = (stored: StoredBook): void => { seen.set(stored.key, { ...stored, book: null }); };
    const store = async (name: string, mode: IDBTransactionMode): Promise<IDBObjectStore> =>
        (await open()).transaction([name], mode).objectStore(name);
    /** Changes the record under `key` in one transaction, so no other change comes between reading and writing it. */
    const change = async (key: string, edit: (before: StoredBook | undefined) => StoredBook | undefined): Promise<void> => {
        const books = await store(BOOKS, 'readwrite');
        const request = books.get(key) as IDBRequest<StoredBook | undefined>;
        const done = written(books.transaction);
        let refused: unknown;
        request.onsuccess = () => {
            try {
                const after = edit(request.result);
                if (after) {
                    books.put(after);
                    see(after);
                }
            } catch (error) {
                // A record the browser refuses at once: nothing of it is written, and the reason is told.
                refused = error;
                books.transaction.abort();
            }
        };
        await done.catch((error: unknown) => { throw refused ?? error; });
    };
    return {
        list: async () => {
            // Each workbook is read whole with its name; a person keeps few enough projects for that.
            const all = (await settle((await store(BOOKS, 'readonly')).getAll())) as StoredBook[];
            all.forEach(see);
            return inOrderMade(all.map(summaryOf));
        },
        load: async (key) => ((await settle((await store(BOOKS, 'readonly')).get(key))) as StoredBook | undefined)?.book ?? null,
        save: (key, book, name) => change(key, (before) => nextRecord(before, key, book, name)),
        saveLeaving: (key, book) => {
            const before = seen.get(key);
            if (!opened || !before) return;
            // A browser undoes a transaction whose page goes before it has ended, unless it was told
            // that nothing more is coming: so nothing is read first, and the commit is asked for at once.
            const books = opened.transaction([BOOKS], 'readwrite').objectStore(BOOKS);
            books.put(nextRecord(before, key, book, undefined));
            books.transaction.commit();
        },
        rename: (key, name) => change(key, (before) => before && { ...before, name }),
        remove: async (key) => {
            const books = await store(BOOKS, 'readwrite');
            books.delete(key);
            seen.delete(key);
            await written(books.transaction);
        },
        shown: async () => {
            const record = (await settle((await store(META, 'readonly')).get(SHOWN))) as { value?: unknown } | undefined;
            return typeof record?.value === 'string' ? record.value : null;
        },
        setShown: async (key) => {
            const meta = await store(META, 'readwrite');
            meta.put({ key: SHOWN, value: key });
            await written(meta.transaction);
        }
    };
};

/**
 * Why a kept workbook cannot be opened, or null where it can: shown, it would
 * be blank, or lack what a newer app put in it, and the next change would
 * save that over it.
 */
export const workbookProblem = (book: unknown, empty = 'No sheet of the workbook can be read.'): string | null => {
    const format = book !== null && typeof book === 'object' ? (book as { format?: unknown }).format : undefined;
    const verdict = workbookVerdict(typeof format === 'number' ? format : undefined, savedSheetCount(book));
    return verdict === 'open' ? null : verdict === 'newer' ? 'The workbook was saved by a newer Rikyu Builder.' : empty;
};

/** What a workbook file says it is, so a file of anything else is refused. */
export const WORKBOOK_FILE_FORMAT = 'rikyu-builder-workbook';
const WORKBOOK_FILE_VERSION = 2;

export interface WorkbookFile {
    readonly format: typeof WORKBOOK_FILE_FORMAT;
    readonly version: number;
    readonly book: unknown;
}

/** The workbook as a file holds it. */
export const toWorkbookFile = (book: unknown): WorkbookFile => ({
    format: WORKBOOK_FILE_FORMAT,
    version: WORKBOOK_FILE_VERSION,
    book
});

/** A workbook file's text read back: its workbook, or why it is not one. */
export const readWorkbookFile = (text: string): { book: unknown } | { error: string } => {
    let parsed: unknown;
    try {
        parsed = JSON.parse(text);
    } catch {
        return { error: 'The file is not JSON.' };
    }
    if (parsed === null || typeof parsed !== 'object') return { error: 'The file holds no workbook.' };
    const file = parsed as Partial<WorkbookFile>;
    if (file.format !== WORKBOOK_FILE_FORMAT) return { error: 'The file is not a Rikyu Builder workbook.' };
    if (typeof file.version !== 'number' || file.version > WORKBOOK_FILE_VERSION) {
        return { error: 'The workbook was saved by a newer Rikyu Builder.' };
    }
    // A workbook is one tree of shapes, its sheets the outermost shape's children; one saved before that holds `sheets`.
    const book = file.book as { sheets?: unknown; book?: { children?: unknown } } | null | undefined;
    if (book === null || typeof book !== 'object' || !(Array.isArray(book.sheets) || Array.isArray(book.book?.children))) return { error: 'The file holds no workbook.' };
    // A workbook of which no sheet can be read (today's form without its `format`, say) is refused, not opened blank (R-7).
    const problem = workbookProblem(book, 'The file holds no workbook.');
    return problem === null ? { book } : { error: problem };
};
