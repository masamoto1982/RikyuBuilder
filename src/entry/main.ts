// Rikyu Builder's entry module: index.html imports this file, and it boots
// the app once the document is ready. It is the one place the app and its
// languages are put together: the Rust core, Ajisai's interpreter (the WebAssembly build
// vendored in src/wasm/generated, see AJISAI_UPSTREAM.md), and Lua and Scheme,
// each fetched only when a sheet is written in it.

import { createRikyuBuilder } from '../rikyu-builder/app';
import { startCore } from '../rikyu-builder/core';
import { readSampleHash, RIKYU_SAMPLE_HASH_MARKER } from '../rikyu-builder/sample-link';
import type { GuestCatalog, GuestLanguage } from '../rikyu-builder/guest-language';
import { ajisaiGuest } from '../guests/ajisai/ajisai-guest';
import { getPlatform } from '../platform';
import type { WasmModule } from '../wasm-interpreter-types';

declare const __RB_BUILD_TIMESTAMP__: string;
declare const __RB_RELEASE_VERSION__: string;
declare const __RB_AJISAI_VERSION__: string;

type ElementConstructor<T extends HTMLElement> = {
    new (...args: unknown[]): T;
    readonly name: string;
};

// Every element the app binds to is required at startup: a missing one is a
// broken page, reported once here rather than as a null somewhere later.
function requireElement<T extends HTMLElement>(selector: string, expectedConstructor: ElementConstructor<T>): T {
    const element = document.querySelector(selector);
    if (!element) throw new Error(`Required element ${selector} was not found.`);
    if (!(element instanceof expectedConstructor)) {
        throw new Error(`Required element ${selector} has unexpected type: ${element.constructor.name}.`);
    }
    return element;
}

/** Writes the visitor's year in the footer's copyright line (index.html carries the build's). */
export function setFooterYear(doc: Document = document, now: Date = new Date()): void {
    const el = doc.getElementById('footer-year');
    if (el) el.textContent = String(now.getFullYear());
}

/**
 * The first-visit splash: the mark, the name, what the app is, and which
 * build (with the Ajisai it carries). Click, tap or any key skips it; it is
 * shown at most once per tab, and never to an arrival from a Reference
 * sample, who has already said what they came to do.
 */
function initSplashScreen(): void {
    const splash = document.querySelector<HTMLElement>('#splash-screen');
    if (!splash) return;
    const SESSION_KEY = 'rikyu-builder-splash-seen';
    const markSeen = (): void => {
        try {
            sessionStorage.setItem(SESSION_KEY, '1');
        } catch {
            // Best effort only; worst case the splash reappears next reload.
        }
    };
    if (window.location.hash.startsWith(RIKYU_SAMPLE_HASH_MARKER)) {
        markSeen();
        splash.remove();
        return;
    }
    try {
        if (sessionStorage.getItem(SESSION_KEY) === '1') {
            splash.remove();
            return;
        }
    } catch {
        // sessionStorage unavailable: show the splash every time.
    }
    const line = document.querySelector<HTMLElement>('#splash-version-line');
    if (line) {
        line.hidden = false;
        line.textContent = `${__RB_RELEASE_VERSION__} · build ${__RB_BUILD_TIMESTAMP__} · Ajisai ${__RB_AJISAI_VERSION__}`;
    }
    splash.hidden = false;
    splash.focus();
    window.setTimeout(() => splash.classList.add('splash-detail-visible'), 900);
    let dismissed = false;
    const dismiss = (): void => {
        if (dismissed) return;
        dismissed = true;
        markSeen();
        splash.classList.add('splash-dismissing');
        splash.addEventListener('transitionend', (event) => {
            if (event.target !== splash) return;
            splash.remove();
        });
        window.setTimeout(() => splash.remove(), 400);
    };
    splash.addEventListener('click', dismiss);
    splash.addEventListener('keydown', dismiss);
}

/** Ajisai's WebAssembly, compiled and instantiated once on the main thread. */
async function loadAjisai(): Promise<WasmModule> {
    const wasmUrl = new URL('../wasm/generated/ajisai_core_bg.wasm', import.meta.url);
    let compiled: WebAssembly.Module;
    try {
        compiled = await WebAssembly.compileStreaming(fetch(wasmUrl));
    } catch {
        compiled = await WebAssembly.compile(await (await fetch(wasmUrl)).arrayBuffer());
    }
    const module = await import('../wasm/generated/ajisai_core.js') as unknown as WasmModule;
    if (module.default) await (module.default as (input?: unknown) => Promise<unknown>)({ module_or_path: compiled });
    try {
        module.init_panic_hook?.();
    } catch {
        // An older build without the hook: panics stay opaque.
    }
    return module;
}

/** Runs `task` after every task handed in before it has settled: one formula language call at a time. */
const createExclusiveRunner = (): (<T>(task: () => Promise<T>) => Promise<T>) => {
    let last: Promise<unknown> = Promise.resolve();
    return <T>(task: () => Promise<T>): Promise<T> => {
        const run = last.then(task, task);
        last = run.catch(() => undefined);
        return run;
    };
};

async function initializeApplication(): Promise<void> {
    const [wasm] = await Promise.all([loadAjisai(), startCore()]);
    const interpreter = new wasm.AjisaiInterpreter();
    const ajisai = ajisaiGuest(interpreter, wasm.agent_check);

    // Lua and Scheme are each fetched and started only when a sheet is written in it.
    const started = new Map<string, Promise<GuestLanguage>>();
    const starters: Record<string, () => Promise<GuestLanguage>> = {
        Lua: () => import('../guests/lua/start-lua').then(({ startLua }) => startLua()),
        Scheme: () => import('../guests/scheme/start-scheme').then(({ startScheme }) => startScheme())
    };
    const languages: GuestCatalog = {
        names: [ajisai.name, ...Object.keys(starters)],
        load: async (name) => {
            const start = starters[name];
            if (!start) return ajisai;
            const starting = started.get(name) ?? start();
            started.set(name, starting);
            return starting.catch((error: unknown) => {
                started.delete(name);
                throw error;
            });
        }
    };

    const { bookStore, fileIO } = getPlatform();
    const editorBtn = requireElement('#editor-btn', HTMLButtonElement);
    const modeBtn = requireElement('#mode-btn', HTMLButtonElement);
    const rikyuBuilder = createRikyuBuilder({
        page: requireElement('#sheet-page', HTMLElement),
        workspaceRoot: requireElement('#workspace', HTMLElement),
        title: requireElement('.app-brand-meta h1', HTMLElement),
        guest: ajisai,
        languages,
        bookStore,
        files: {
            save: (name, data) => fileIO.saveJson(name, data),
            open: () => fileIO.openJsonFile()
        },
        runExclusive: createExclusiveRunner(),
        // The header's mode button shows the mode the Sheet is in, and switches it.
        onMode: (using) => {
            modeBtn.setAttribute('aria-pressed', String(using));
            requireElement('#mode-btn-name', HTMLElement).textContent = using ? 'Ops mode' : 'Dev mode';
            modeBtn.title = using
                ? 'Ops mode: shapes are used and typed into, never moved, and choosing one blurs nothing. Press (or Ctrl+E) to develop them again'
                : 'Dev mode: shapes are drawn, moved and arranged. Press (or Ctrl+E) to put them in operation';
        },
        // The header's editor button is the shown sheet's language's: its
        // shared code in the large editor, the same for every language.
        onLanguageShown: (language) => {
            requireElement('#editor-btn-name', HTMLElement).textContent = `${language} editor`;
            editorBtn.title = `Open the ${language} editor: the workbook's shared ${language} code, which every ${language} formula may use, in a large editor`;
        }
    });
    modeBtn.addEventListener('click', () => rikyuBuilder.canvas.setUsing(!rikyuBuilder.canvas.using()));
    editorBtn.addEventListener('click', () => rikyuBuilder.canvas.openSharedCode());

    await rikyuBuilder.open();

    // A sample handed over by the Rikyu Builder Reference, opened once as a
    // project of its own; the fragment is stripped so a reload does not open
    // it again.
    const sample = readSampleHash(window.location.hash);
    if (sample) {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
        await rikyuBuilder.openSample(sample.book, sample.name);
    }
}

getPlatform().runtime.onReady(() => {
    setFooterYear();
    initSplashScreen();
    initializeApplication().catch((error: unknown) => {
        console.error('[Rikyu Builder] Failed to start:', error);
        document.body.textContent = `Rikyu Builder could not start: ${error instanceof Error ? error.message : String(error)}`;
    });
});
