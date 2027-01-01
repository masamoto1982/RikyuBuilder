// The platform seam: what the app asks of the host it runs in, and which of
// the two hosts (web page, Tauri desktop app) is answering. `web.ts` and
// `tauri.ts` implement the parts that differ: file I/O, and where the
// projects are kept (IndexedDB on the web, a JSON file in the desktop app's
// data folder, src/rikyu-builder/file-book-store.ts).

import { createIndexedDbBookStore, type BookStore } from '../rikyu-builder/book-store';
import { TauriFileIO, createTauriBookStore } from './tauri';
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

export type RuntimeKind = 'web' | 'tauri';

export interface Runtime {
    onReady(callback: () => void): void;
}

export interface PlatformAdapter {
    readonly fileIO: FileIO;
    /** Where Rikyu Builder keeps its projects between visits. */
    readonly bookStore: BookStore;
    readonly runtime: Runtime;
}

// Injected by vite.config.ts (`define`): 'tauri' in the desktop app's build.
declare const __RB_TARGET__: RuntimeKind;

export function detectRuntimeKind(): RuntimeKind {
    if (typeof __RB_TARGET__ !== 'undefined' && __RB_TARGET__ === 'tauri') {
        return 'tauri';
    }

    if (typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window) {
        return 'tauri';
    }

    return 'web';
}

const runtime: Runtime = {
    onReady(callback: () => void): void {
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', callback, { once: true });
            return;
        }
        callback();
    }
};

let cachedPlatform: PlatformAdapter | null = null;

export function getPlatform(): PlatformAdapter {
    cachedPlatform ??= detectRuntimeKind() === 'tauri'
        ? { fileIO: new TauriFileIO(), bookStore: createTauriBookStore(), runtime }
        : { fileIO: new WebFileIO(), bookStore: createIndexedDbBookStore(), runtime };
    return cachedPlatform;
}
