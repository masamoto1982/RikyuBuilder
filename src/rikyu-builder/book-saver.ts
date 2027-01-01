// When the workbook shown is saved: a little after each change, at once when
// the page is left, and again by itself when a save fails. Which changes are
// kept, and whether a save is due, the Rust core counts
// (`rust/src/saving.rs`, proved with Kani).

import type { BookStore } from './book-store';
import { createSaver, retryDelay } from './core';

/** How long after a change the workbook is saved, so a drag is saved once, not at every square. */
const SAVE_DELAY_MS = 400;

export interface BookSaver {
    /** The workbook changed: saves it in a little while. */
    readonly request: () => void;
    /** Saves what is not kept yet and waits for it, and for any save under way; answers whether every change is kept. */
    readonly flush: () => Promise<boolean>;
}

/**
 * Saves the project's workbook `read` gives (null while there is none to be
 * saved). `failed` is told once when saves begin to fail, not at every one
 * after it, and `recovered` when one is kept again.
 */
export const createBookSaver = (
    store: BookStore,
    read: () => { readonly key: string; readonly book: unknown } | null,
    failed: (error: unknown) => void,
    recovered: () => void = () => undefined
): BookSaver => {
    const saver = createSaver();
    let timer: ReturnType<typeof setTimeout> | null = null;
    let failures = 0;
    /** The save begun last: whether it was kept. */
    let latest: Promise<boolean> = Promise.resolve(true);

    const wait = (milliseconds: number): void => {
        if (timer !== null) clearTimeout(timer);
        timer = setTimeout(() => void flush(), milliseconds);
    };
    const save = async (number: number): Promise<boolean> => {
        try {
            const project = read();
            if (project) await store.save(project.key, project.book);
            saver.end(number, true);
            if (failures > 0) recovered();
            failures = 0;
            return true;
        } catch (error) {
            saver.end(number, false);
            failures += 1;
            console.error('Failed to save the workbook:', error);
            if (failures === 1) failed(error);
            wait(retryDelay(failures));
            return false;
        }
    };
    const flush = async (): Promise<boolean> => {
        do {
            if (timer !== null) clearTimeout(timer);
            timer = null;
            const number = saver.begin();
            if (number !== undefined) latest = save(number);
            if (!(await latest)) return false;
            // A change made while that save was under way is not in it.
        } while (!saver.settled());
        return true;
    };
    if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'hidden') void flush();
        });
        window.addEventListener('pagehide', () => {
            if (saver.settled()) return;
            // The page may be gone before a save that reads first has ended, one already under way among them.
            try {
                const project = read();
                if (project) store.saveLeaving?.(project.key, project.book);
            } catch (error) {
                console.error('Failed to save the workbook as the page was left:', error);
            }
            void flush();
        });
    }
    return {
        request: () => {
            saver.change();
            wait(SAVE_DELAY_MS);
        },
        flush
    };
};
