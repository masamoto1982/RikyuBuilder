// RB-VER-011-B (docs/quality/TRACEABILITY_MATRIX.md)
//
// The Tauri host with its plugins replaced by fakes: the save dialog answers
// with a path the user picked, and the data folder is not there at first.

import { expect, it, vi } from 'vitest';

const fsState = vi.hoisted(() => ({ written: [] as string[], folder: false, kept: new Map<string, string>() }));

vi.mock('@tauri-apps/plugin-dialog', () => ({
    save: async () => '/home/u/Documents/my-words-backup.json',
    open: async () => null
}));
vi.mock('@tauri-apps/plugin-fs', () => ({
    BaseDirectory: { AppData: 1 },
    writeTextFile: async (path: string, text: string, options?: { baseDir?: number }) => {
        if (options?.baseDir === 1 && !fsState.folder) throw new Error('No such file or directory');
        fsState.written.push(path);
        fsState.kept.set(path, text);
    },
    mkdir: async () => { fsState.folder = true; },
    exists: async (path: string) => fsState.kept.has(path),
    readTextFile: async (path: string) => fsState.kept.get(path)
}));

import { createTauriBookStore, TauriFileIO } from './tauri';

it('reports an export under the name the user chose, not the one offered', async () => {
    const saved = await new TauriFileIO().saveJson('user-words.json', { words: [] });
    expect(fsState.written).toContain('/home/u/Documents/my-words-backup.json');
    expect(saved.filename).toBe('my-words-backup.json');
});

it('keeps the projects in the app\'s data folder, making it first, and reads them back', async () => {
    const book = { format: 2, book: { children: [] } };
    await createTauriBookStore().save('a', book, 'first');
    await expect(createTauriBookStore().load('a')).resolves.toEqual(book);
});
