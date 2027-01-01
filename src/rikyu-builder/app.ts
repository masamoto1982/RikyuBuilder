// Rikyu Builder, the app (SPECIFICATION.md): its page, its
// title, the projects it keeps in a store of its own (each a workbook with a
// name, listed in the panel) and the canvas that shows the open one. It is handed the languages its formulas may be written in and
// the editor of each, if it has one, and knows none of them: Ajisai is one
// guest, put together with it in `src/entry/main.ts`.

import { createBookSaver } from './book-saver';
import { BOOK_STORE_BLOCKED, type BookStore, type ProjectSummary } from './book-store';
import { createWorkspace, type Workspace, type WorkbookFiles } from './workspace';
import { randomName } from './card-model';
import type { GuestCatalog, GuestLanguage } from './guest-language';
import { createPanel } from './panel';
import { firstReadable, readProject, reasonOf } from './project-opening';

export const APP_NAME = 'Rikyu Builder';

export interface RikyuBuilderOptions {
    /** The page the Sheet is: shown over everything else while it is open. */
    readonly page: HTMLElement;
    /** Where the canvas is drawn, inside the page. */
    readonly workspaceRoot: HTMLElement;
    /** The title bar's name, which reads Rikyu Builder while the Sheet shows and the editor's name otherwise. */
    readonly title: HTMLElement;
    /** The language a new workbook's formulas are written in. */
    readonly guest: GuestLanguage;
    readonly languages: GuestCatalog;
    /** Where Rikyu Builder keeps its projects between visits. */
    readonly bookStore: BookStore;
    readonly files: WorkbookFiles;
    readonly runExclusive: <T>(task: () => Promise<T>) => Promise<T>;
    /** The shown sheet's language changed: the header's editor button follows it. */
    readonly onLanguageShown?: (language: string) => void;
    /** The canvas went into the ops mode or the dev mode: the header's mode button follows it. */
    readonly onMode?: (using: boolean) => void;
}

export interface RikyuBuilder {
    readonly canvas: Workspace;
    /**
     * Shows the Sheet, or (`editorName`) hides it for the editor of that
     * name, a language's own, which covers the same page.
     */
    readonly show: (editorName?: string) => void;
    /** Opens the project shown last, or a first visit's blank one, and shows the Sheet. */
    readonly open: () => Promise<void>;
    /** Opens a Reference sample's workbook as a project of its own, named `name`, beside the others, and shows it. */
    readonly openSample: (book: unknown, name: string) => Promise<void>;
}

/** A project's name not yet taken by another, ignoring case. */
const nameFree = (projects: readonly ProjectSummary[], name: string, except: string | null = null): boolean =>
    !projects.some((project) => project.key !== except && project.name.toLowerCase() === name.toLowerCase());

/** A copy's name, as a shape's copy is named: the original's with the first number after it that is free (`qvkox` → `qvkox1`). */
export const copyName = (projects: readonly ProjectSummary[], name: string): string => {
    const stem = name.replace(/\d+$/, '');
    for (let n = 1; ; n += 1) if (nameFree(projects, `${stem}${n}`)) return `${stem}${n}`;
};

/** Why `name` cannot name a project, or null. */
export const projectNameProblem = (projects: readonly ProjectSummary[], key: string, name: string): string | null => {
    if (name.trim() === '') return 'A project needs a name.';
    if (!nameFree(projects, name.trim(), key)) return `Another project is named ${name.trim()}.`;
    return null;
};

const newKey = (): string => `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

export const createRikyuBuilder = (options: RikyuBuilderOptions): RikyuBuilder => {
    const { page, title, bookStore } = options;
    let canvas: Workspace | null = null;
    /** The project shown, whose workbook the canvas holds. */
    let shownKey: string | null = null;
    let projects: ProjectSummary[] = [];
    /**
     * Set while another project's workbook is being put on the canvas: until
     * it shows, the canvas holds neither the old workbook nor the new one
     * whole, so nothing is saved.
     */
    let switching: object | null = null;
    const bookSaver = createBookSaver(
        bookStore,
        () => (canvas && shownKey !== null && switching === null ? { key: shownKey, book: canvas.save() } : null),
        () => {
            panel.notice('The project could not be saved; changes since the last save will not survive a reload. Saving is tried again by itself; Save workbook…, on a sheet\'s back, keeps it in a file meanwhile.');
        },
        () => panel.notice(null)
    );
    // Nothing is saved until the kept workbook has been read: a blank
    // workbook shown because the store could not be read must not be saved
    // over the one it keeps.
    let bookOpened = false;

    // Another tab, opened before an update, holds the store at its old version: say so, once, as nothing is read or saved till it lets go.
    let toldBlocked = false;
    window.addEventListener(BOOK_STORE_BLOCKED, () => {
        if (toldBlocked) return;
        toldBlocked = true;
        panel.notice('Another Rikyu Builder tab, opened before an update, is holding the saved projects. Close or reload that tab; until then projects are neither read nor saved.');
    });
    const failed = (what: string) => (error: unknown): void => {
        console.error(`[Rikyu Builder] ${what}:`, error);
        panel.notice(`${what}: ${reasonOf(error)}`);
    };
    const refresh = async (): Promise<void> => {
        projects = await bookStore.list();
        if (toldBlocked) panel.notice(null);
        toldBlocked = false;
        panel.render(projects, shownKey);
        // A phone shows the project's name with the sheet's place, so it follows a rename.
        canvas?.placeChanged();
    };
    /** Puts `book` on the canvas as project `key`; `then` once it shows. */
    const showProject = (key: string, book: unknown, then?: () => void): void => {
        const token = {};
        switching = token;
        shownKey = key;
        panel.render(projects, shownKey);
        shown.restore(book, () => {
            if (switching === token) switching = null;
            shown.placeChanged();
            then?.();
        }, key);
        void bookStore.setShown(key).catch(failed('The shown project could not be kept'));
    };
    /** Saves the shown project's last changes; answers whether they are all kept. */
    const settle = (): Promise<boolean> => bookSaver.flush();
    /**
     * Before another project takes the shown one's place on the canvas, the
     * shown one's last changes are kept, or it stays. Asked just before the
     * other is shown, as a change may be made while the other is being read.
     */
    const leave = async (): Promise<void> => {
        if (!(await settle())) throw new Error('the last changes to the project shown could not be saved, so it stays open');
    };
    const freshName = (): string => randomName(Math.random, (name) => nameFree(projects, name));
    /**
     * Opens `book` as a project of its own beside the one shown, named `stem`
     * (numbered as a copy is where a project has that name), and shows it,
     * saying `told(name)`: a workbook file opened (U-10), or a Reference sample.
     */
    const openBeside = (book: unknown, stem: string, told: (name: string) => string): Promise<void> =>
        (async () => {
            const key = newKey();
            const wanted = stem.trim() || freshName();
            const name = nameFree(projects, wanted) ? wanted : copyName(projects, wanted);
            const now = new Date().toISOString();
            await bookStore.save(key, book, name);
            projects = [...projects, { key, name, createdAt: now, updatedAt: now }];
            await leave();
            await new Promise<void>((resolve) => showProject(key, book, resolve));
            await refresh();
            shown.toast(told(name));
        })().catch(failed('The workbook could not be opened'));

    const panel = createPanel({
        open: (key) => {
            void (async () => {
                const book = await readProject(bookStore, key);
                await leave();
                showProject(key, book);
                await refresh();
            })().catch(failed('The project could not be opened'));
        },
        create: () => {
            void (async () => {
                await leave();
                const key = newKey();
                const name = freshName();
                const now = new Date().toISOString();
                // The list shows the project at once, before the store has kept it.
                projects = [...projects, { key, name, createdAt: now, updatedAt: now }];
                await new Promise<void>((resolve) => showProject(key, null, resolve));
                await bookStore.save(key, shown.save(), name);
                await refresh();
            })().catch(failed('The project could not be made'));
        },
        rename: (key, name) => {
            const problem = projectNameProblem(projects, key, name);
            if (problem !== null) return problem;
            projects = projects.map((project) => (project.key === key ? { ...project, name: name.trim() } : project));
            panel.render(projects, shownKey);
            void bookStore.rename(key, name.trim()).then(refresh).catch(failed('The project could not be renamed'));
            return null;
        },
        duplicate: (key) => {
            void (async () => {
                await settle();
                const original = projects.find((project) => project.key === key);
                const book = key === shownKey ? shown.save() : await readProject(bookStore, key);
                const copy = newKey();
                const name = copyName(projects, original?.name ?? freshName());
                const now = new Date().toISOString();
                projects = [...projects, { key: copy, name, createdAt: now, updatedAt: now }];
                panel.render(projects, shownKey);
                await bookStore.save(copy, book, name);
                await refresh();
                // The copy is made, and the original stays open: said, so the original is not changed by mistake (W-11).
                shown.toast(`Duplicated ${original?.name ?? 'the project'} as ${name}. ${key === shownKey ? `${original?.name ?? 'The original'} is still the one open; open ${name} in the list to change the copy.` : ''}`.trim());
            })().catch(failed('The project could not be duplicated'));
        },
        remove: (key) => {
            const project = projects.find((each) => each.key === key);
            if (!project || projects.length <= 1) return;
            if (!window.confirm(`Delete the project ${project.name}? Every sheet in it is deleted, and this cannot be undone. Save workbook…, on a sheet's back, keeps it in a file first.`)) return;
            void (async () => {
                if (key === shownKey) {
                    // The list shows the newest first: the one under it is the one made before it.
                    const at = projects.findIndex((each) => each.key === key);
                    const next = projects[at - 1] ?? projects[at + 1]!;
                    const book = await readProject(bookStore, next.key);
                    // Its changes go with it, but a save of it under way is waited for, or it would be made again.
                    await settle();
                    showProject(next.key, book);
                }
                await bookStore.remove(key);
                await refresh();
            })().catch(failed('The project could not be deleted'));
        }
    });

    canvas = createWorkspace(options.guest, options.workspaceRoot, {
        languages: options.languages,
        onChanged: () => { if (bookOpened) bookSaver.request(); },
        files: options.files,
        runExclusive: options.runExclusive,
        onLanguageShown: (language) => options.onLanguageShown?.(language),
        onMode: (using) => options.onMode?.(using),
        projectName: () => projects.find((project) => project.key === shownKey)?.name ?? '',
        // A workbook file opens as a project of its own, beside the one shown, named after the file (U-10).
        openAsProject: (book, filename) => {
            void openBeside(book, filename.replace(/\.json$/iu, ''), (name) => `Opened ${filename} as the project ${name}; the project shown before stays in the list.`);
        },
        panel: panel.element,
        onToolsChanged: () => panel.toolsChanged()
    });
    const shown = canvas;
    panel.useTools(() => shown.tools());

    const show = (editorName?: string): void => {
        const open = editorName === undefined;
        page.hidden = !open;
        if (open) document.body.dataset.page = 'sheet';
        else delete document.body.dataset.page;
        const name = editorName ?? APP_NAME;
        title.textContent = name;
        document.title = name;
    };

    const open = async (): Promise<void> => {
        let saved: unknown = null;
        let key: string | null = null;
        try {
            projects = await bookStore.list();
            // The workbook kept before projects had names is named as a new one is.
            for (const project of projects.filter((each) => each.name === '')) {
                const name = freshName();
                await bookStore.rename(project.key, name);
                projects = projects.map((each) => (each === project ? { ...each, name } : each));
            }
            const { opened, unread } = await firstReadable(bookStore, projects, await bookStore.shown());
            if (opened) ({ key, book: saved } = opened);
            if (unread.length > 0) panel.notice(`Could not be opened, and left as it is: ${unread.join(', ')}`);
            bookOpened = true;
        } catch (error) {
            console.error('[Rikyu Builder] Failed to open the saved workbook:', error);
            panel.notice(`The saved projects could not be read, so changes to the Sheet are not saved until the page is loaded again. ${reasonOf(error)}`);
        }
        if (key === null) {
            // A first visit, or no project that can be read: a new one, of one blank sheet.
            key = newKey();
            const name = freshName();
            await new Promise<void>((resolve) => showProject(key!, null, resolve));
            if (bookOpened) {
                await bookStore.save(key, shown.save(), name).catch(failed('The new project could not be saved'));
                projects = await bookStore.list().catch(() => projects);
            } else {
                projects = [{ key, name, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }];
            }
        } else {
            showProject(key, saved);
        }
        panel.render(projects, shownKey);
        // The shown project's name now known: the canvas names its article by it.
        shown.placeChanged();
        if (bookOpened && toldBlocked) {
            panel.notice(null);
            toldBlocked = false;
        }
        show();
    };

    const openSample = (book: unknown, name: string): Promise<void> =>
        openBeside(book, name, (named) => `Opened the Reference sample as the project ${named}; your other projects stay in the list.`);

    return { canvas: shown, show, open, openSample };
};
