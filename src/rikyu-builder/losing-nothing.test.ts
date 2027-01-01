// RB-VER-003-F (docs/quality/TRACEABILITY_MATRIX.md)
//
// Every way a kept project could be lost that was found by reading the code,
// each as it happens: a file cut short by a crash, a file of a newer app, two
// changes of one record at once, a write refused as it is committed, a save
// that fails, a project shown before the last one was kept.

import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createIndexedDbBookStore, type BookStore } from './book-store';
import { createBookSaver } from './book-saver';
import { BOOK_FILE, createFileBookStore, SPARE_FILE, type AppDataFiles } from './file-book-store';
import { firstReadable, readProject } from './project-opening';

const BOOK = { format: 2, grid: 8, book: { children: [{ name: 'Sheet1', children: [] }] }, shown: ['Sheet1'] };
const other = (name: string): unknown => ({ ...BOOK, shown: [name] });

/** A folder whose writing can be cut off: `cutAt(n)` stops the n-th write from then on midway, as a crash does. */
const folder = (initial: Record<string, string> = {}) => {
    const kept = new Map(Object.entries(initial));
    let left = Infinity;
    const files: AppDataFiles = {
        exists: async (name) => kept.has(name),
        read: async (name) => kept.get(name)!,
        write: async (name, text) => {
            left -= 1;
            if (left < 0) throw new Error('not running');
            kept.set(name, left === 0 ? text.slice(0, text.length / 2) : text);
            if (left === 0) throw new Error('cut off');
        }
    };
    return { kept, files, cutAt: (write: number) => { left = write; } };
};

describe('the file of projects', () => {
    it('keeps the project whose save finished, whichever write after it is cut off', async () => {
        for (const write of [1, 2]) {
            const disk = folder();
            await createFileBookStore(disk.files).save('a', BOOK, 'first');
            disk.cutAt(write);
            await expect(createFileBookStore(disk.files).save('b', BOOK, 'second')).rejects.toThrow('cut off');
            // The app is started again, and goes on saving.
            disk.cutAt(Infinity);
            const again = createFileBookStore(disk.files);
            expect((await again.list()).map((project) => project.name)).toContain('first');
            await again.save('c', BOOK, 'third');
            expect((await again.list()).map((project) => project.name)).toEqual(expect.arrayContaining(['first', 'third']));
        }
    });

    it('mends the copy that was cut short first, so a second crash leaves a whole one', async () => {
        const disk = folder();
        await createFileBookStore(disk.files).save('a', BOOK, 'first');
        disk.cutAt(2);
        await expect(createFileBookStore(disk.files).save('b', BOOK, 'second')).rejects.toThrow();
        disk.cutAt(1);
        await expect(createFileBookStore(disk.files).save('c', BOOK, 'third')).rejects.toThrow();
        disk.cutAt(Infinity);
        expect((await createFileBookStore(disk.files).list()).map((project) => project.name)).toEqual(['first', 'second']);
    });

    it('never writes over a file it cannot read, or one of a newer app, and says which file it is', async () => {
        for (const text of ['{"version": 2, "books": [{"key": "a", "na', 'null', '{"version": 3, "books": []}', '{"version": 2}', '{"book": null}']) {
            const disk = folder({ [BOOK_FILE]: text });
            const store = createFileBookStore(disk.files);
            await expect(store.list()).rejects.toThrow(BOOK_FILE);
            await expect(store.save('b', BOOK, 'second')).rejects.toThrow(BOOK_FILE);
            expect([...disk.kept]).toEqual([[BOOK_FILE, text]]);
        }
    });

    it('starts anew where nothing was ever kept, a first save cut off included', async () => {
        const begun: Record<string, string>[] = [{}, { [BOOK_FILE]: '' }, { [SPARE_FILE]: '{"ver' }];
        for (const initial of begun) {
            const store = createFileBookStore(folder(initial).files);
            await expect(store.list()).resolves.toEqual([]);
            await store.save('a', BOOK, 'first');
            await expect(store.load('a')).resolves.toEqual(BOOK);
        }
    });

    it('carries along what it does not understand', async () => {
        const disk = folder({ [BOOK_FILE]: JSON.stringify({ version: 2, shown: null, books: [null, { key: 7 }, { key: 'a', book: BOOK }], more: 1 }) });
        const store = createFileBookStore(disk.files);
        expect((await store.list()).map((project) => project.key)).toEqual(['a']);
        await store.rename('a', 'first');
        await store.remove('zz');
        expect(JSON.parse(disk.kept.get(BOOK_FILE)!)).toEqual({ version: 2, shown: null, books: [null, { key: 7 }, { key: 'a', book: BOOK, name: 'first' }], more: 1 });
    });
});

describe('the projects in the browser', () => {
    it('keeps both a save and a rename asked for at once', async () => {
        const store = createIndexedDbBookStore(() => factory);
        const factory = new IDBFactory();
        await store.save('a', BOOK, 'first');
        await Promise.all([store.save('a', other('x')), store.rename('a', 'renamed')]);
        await Promise.all([store.rename('a', 'again'), store.save('a', other('y'))]);
        await expect(store.load('a')).resolves.toEqual(other('y'));
        expect((await store.list()).map((project) => project.name)).toEqual(['again']);
    });

    it('says a save failed when the browser refuses it only as it is committed', async () => {
        const factory = new IDBFactory();
        const store = createIndexedDbBookStore(() => factory);
        await store.save('a', BOOK, 'first');
        // As a full disk does: the request succeeds, and the transaction is then undone.
        const database = (await new Promise<IDBDatabase>((resolve) => {
            const request = factory.open('RikyuBuilderDB');
            request.onsuccess = () => resolve(request.result);
        }));
        const objectStore = Object.getPrototypeOf(database.transaction(['books']).objectStore('books')) as IDBObjectStore;
        const put = vi.spyOn(objectStore, 'put').mockImplementation(function (this: IDBObjectStore, value: unknown) {
            put.mockRestore();
            const request = this.put(value);
            request.addEventListener('success', () => this.transaction.abort());
            return request;
        });
        await expect(store.save('a', other('x'))).rejects.toBeDefined();
        await expect(store.load('a')).resolves.toEqual(BOOK);
    });

    it('tells why a record the browser cannot keep was refused, and leaves the one kept', async () => {
        const factory = new IDBFactory();
        const store = createIndexedDbBookStore(() => factory);
        await store.save('a', BOOK, 'first');
        await expect(store.save('a', () => undefined)).rejects.toMatchObject({ name: 'DataCloneError' });
        await expect(store.load('a')).resolves.toEqual(BOOK);
    });

    it('keeps what is saved as the page is left, its name too, and makes no project it has not seen', async () => {
        const factory = new IDBFactory();
        const store = createIndexedDbBookStore(() => factory);
        store.saveLeaving!('a', other('too early'));
        await store.save('a', BOOK, 'first');
        store.saveLeaving!('a', other('last'));
        store.saveLeaving!('b', BOOK);
        const again = createIndexedDbBookStore(() => factory);
        await expect(again.load('a')).resolves.toEqual(other('last'));
        expect((await again.list()).map((project) => project.name)).toEqual(['first']);
        // A project kept by another visit is known once the list is read.
        again.saveLeaving!('a', other('later'));
        await expect(again.load('a')).resolves.toEqual(other('later'));
    });

    it('lets a newer app in another tab have the database, and writes nothing in it after', async () => {
        const factory = new IDBFactory();
        const store = createIndexedDbBookStore(() => factory);
        await store.save('a', BOOK, 'first');
        const newer = await new Promise<IDBDatabase>((resolve, reject) => {
            const request = factory.open('RikyuBuilderDB', 3);
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
        store.saveLeaving!('a', other('old app'));
        await expect(store.save('a', other('old app'))).rejects.toMatchObject({ name: 'VersionError' });
        const kept = await new Promise((resolve) => {
            const request = newer.transaction(['books']).objectStore('books').get('a');
            request.onsuccess = () => resolve((request.result as { book: unknown }).book);
        });
        expect(kept).toEqual(BOOK);
    });

    it('remembers the project shown, and removes one', async () => {
        const factory = new IDBFactory();
        const store = createIndexedDbBookStore(() => factory);
        await expect(store.shown()).resolves.toBeNull();
        await store.save('a', BOOK);
        await store.setShown('a');
        await store.rename('none', 'x');
        await expect(store.shown()).resolves.toBe('a');
        await store.remove('a');
        await expect(store.list()).resolves.toEqual([]);
        await expect(store.load('a')).resolves.toBeNull();
    });
});

describe('the project opened first', () => {
    it('is the one shown last, or the first that can be read, the others told of and left as they are', async () => {
        const store = createFileBookStore(folder().files);
        const projects = [];
        for (const [key, book] of [['a', BOOK], ['b', { ...BOOK, format: 3 }], ['c', {}]] as const) {
            await store.save(key, book, `project ${key}`);
            projects.push((await store.list()).find((each) => each.key === key)!);
        }
        await expect(firstReadable(store, projects, 'a')).resolves.toEqual({ opened: { key: 'a', book: BOOK }, unread: [] });
        await expect(firstReadable(store, projects, 'b')).resolves.toEqual({ opened: { key: 'a', book: BOOK }, unread: ['project b (The workbook was saved by a newer Rikyu Builder.)'] });
        await expect(firstReadable(store, projects.slice(2), null)).resolves.toEqual({ opened: null, unread: ['project c (No sheet of the workbook can be read.)'] });
        await expect(readProject(store, 'gone')).rejects.toThrow('The project is no longer kept.');
        await expect(store.load('b')).resolves.toEqual({ ...BOOK, format: 3 });
    });
});

describe('the saver', () => {
    beforeEach(() => { vi.useFakeTimers(); vi.spyOn(console, 'error').mockImplementation(() => undefined); });
    afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

    /** A store whose saves end when told to, and a canvas that holds `held.book`. */
    const setting = () => {
        const held = { book: 0 };
        const saves: { book: unknown; end: (error?: Error) => void }[] = [];
        const store = {
            save: (_key: string, book: unknown) => new Promise<void>((resolve, reject) => {
                saves.push({ book, end: (error) => (error ? reject(error) : resolve()) });
            })
        } as unknown as BookStore;
        const failed = vi.fn();
        const recovered = vi.fn();
        const saver = createBookSaver(store, () => ({ key: 'a', book: held.book }), failed, recovered);
        const change = (): void => { held.book += 1; saver.request(); };
        return { saver, saves, failed, recovered, change };
    };

    it('saves a little after the last of several changes, once', async () => {
        const { saves, change } = setting();
        change();
        await vi.advanceTimersByTimeAsync(300);
        change();
        await vi.advanceTimersByTimeAsync(399);
        expect(saves).toHaveLength(0);
        await vi.advanceTimersByTimeAsync(1);
        expect(saves.map((save) => save.book)).toEqual([2]);
    });

    it('waits, before another project is shown, for the save already under way', async () => {
        const { saver, saves, change } = setting();
        change();
        await vi.advanceTimersByTimeAsync(400);
        let settled: boolean | null = null;
        void saver.flush().then((kept) => { settled = kept; });
        await vi.advanceTimersByTimeAsync(0);
        expect(settled).toBeNull();
        change();
        saves[0]!.end();
        await vi.advanceTimersByTimeAsync(0);
        expect(saves.map((save) => save.book)).toEqual([1, 2]);
        expect(settled).toBeNull();
        saves[1]!.end();
        await vi.advanceTimersByTimeAsync(0);
        expect(settled).toBe(true);
    });

    it('tries a failed save again by itself, says so once, and says when it is kept', async () => {
        const { saver, saves, failed, recovered, change } = setting();
        change();
        const flushed = saver.flush();
        saves[0]!.end(new Error('full'));
        await expect(flushed).resolves.toBe(false);
        expect(failed).toHaveBeenCalledTimes(1);
        await vi.advanceTimersByTimeAsync(60_000);
        expect(saves).toHaveLength(2);
        saves[1]!.end(new Error('full'));
        await vi.advanceTimersByTimeAsync(60_000);
        expect(saves).toHaveLength(3);
        expect(failed).toHaveBeenCalledTimes(1);
        expect(recovered).not.toHaveBeenCalled();
        saves[2]!.end();
        await vi.advanceTimersByTimeAsync(0);
        expect(recovered).toHaveBeenCalledTimes(1);
        await expect(saver.flush()).resolves.toBe(true);
        await vi.advanceTimersByTimeAsync(600_000);
        expect(saves).toHaveLength(3);
    });

    it('saves without waiting as the page is left, once anything is not kept', async () => {
        const page = new EventTarget();
        vi.stubGlobal('window', page);
        vi.stubGlobal('document', Object.assign(new EventTarget(), { visibilityState: 'hidden' }));
        try {
            const leaving: unknown[] = [];
            let book: string | null = 'x';
            const save = vi.fn(async () => undefined);
            const store = { save, saveLeaving: (_key: string, kept: unknown) => { leaving.push(kept); } } as unknown as BookStore;
            const saver = createBookSaver(store, () => {
                if (book === 'broken') throw new Error('cannot be read');
                return book === null ? null : { key: 'a', book };
            }, vi.fn());
            const leave = (): void => { saver.request(); page.dispatchEvent(new Event('pagehide')); };
            page.dispatchEvent(new Event('pagehide'));
            expect(leaving).toEqual([]);
            leave();
            expect(leaving).toEqual(['x']);
            await vi.advanceTimersByTimeAsync(0);
            expect(save).toHaveBeenCalledTimes(1);
            for (book of [null, 'broken']) leave();
            expect(leaving).toEqual(['x']);
            await vi.advanceTimersByTimeAsync(0);
            // Hidden, as where another tab is shown, it is saved as at any time.
            book = 'y';
            saver.request();
            document.dispatchEvent(new Event('visibilitychange'));
            await vi.advanceTimersByTimeAsync(0);
            expect(save).toHaveBeenLastCalledWith('a', 'y');
            expect(leaving).toEqual(['x']);
        } finally {
            vi.unstubAllGlobals();
        }
    });
});
