// The platform seam: what the app asks of the host it runs in. Rikyu Builder
// runs as a web page; file I/O is the browser's (web.ts) and its projects are
// kept in its own IndexedDB store (src/rikyu-builder/book-store.ts).

import { createIndexedDbBookStore, type BookStore } from '../rikyu-builder/book-store';
import { WebFileIO } from './web';

export interface OpenResult {
    readonly filename: string;
    readonly text: string;
}

export interface SaveResult {
    readonly filename: string;
}

export interface FileIO {
    saveJson(defaultName: string, data: unknown): Promise<SaveResult>;
    openJsonFile(): Promise<OpenResult | null>;
}

export interface Runtime {
    onReady(callback: () => void): void;
}

export interface PlatformAdapter {
    readonly fileIO: FileIO;
    /** Where Rikyu Builder keeps its projects between visits. */
    readonly bookStore: BookStore;
    readonly runtime: Runtime;
}

let cachedPlatform: PlatformAdapter | null = null;

export function getPlatform(): PlatformAdapter {
    cachedPlatform ??= {
        fileIO: new WebFileIO(),
        bookStore: createIndexedDbBookStore(),
        runtime: {
            onReady(callback: () => void): void {
                if (document.readyState === 'loading') {
                    document.addEventListener('DOMContentLoaded', callback, { once: true });
                    return;
                }
                callback();
            }
        }
    };
    return cachedPlatform;
}
