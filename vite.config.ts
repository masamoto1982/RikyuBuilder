import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';

// The desktop app (src-tauri/) builds with RB_BUILD_TARGET=tauri.
const target = process.env.RB_BUILD_TARGET === 'tauri' ? 'tauri' : 'web';

const json = (path: string): Record<string, string> =>
  JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));

// The version package.json declares, and the Ajisai build vendored in
// src/wasm/generated (scripts/update-ajisai.sh writes UPSTREAM.json there).
const releaseVersion = json('./package.json').version;
const ajisai = json('./src/wasm/generated/UPSTREAM.json');

function buildTimestampLabel(): string {
  const now = new Date();
  const pad = (n: number): string => `${n}`.padStart(2, '0');
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}${pad(now.getHours())}${pad(now.getMinutes())}`;
}

export default defineConfig({
  root: '.',
  plugins: [
    {
      // The footer's copyright year, written into index.html at build time so
      // the line shows a year before any script runs (main.ts then brings it
      // up to the visitor's year).
      name: 'rb-build-year',
      transformIndexHtml: (html) => html.replaceAll('%RB_BUILD_YEAR%', String(new Date().getFullYear()))
    }
  ],
  base: target === 'tauri' ? '/' : './',
  define: {
    __RB_TARGET__: JSON.stringify(target),
    __RB_BUILD_TIMESTAMP__: JSON.stringify(buildTimestampLabel()),
    __RB_RELEASE_VERSION__: JSON.stringify(releaseVersion),
    __RB_AJISAI_VERSION__: JSON.stringify(`${ajisai.version} (${ajisai.commit.slice(0, 7)})`)
  },
  server: {
    host: '0.0.0.0',
    port: 3000,
    open: false,
    strictPort: true
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: true,
    rollupOptions: {
      // Resolved at runtime inside the Tauri WebView and never bundled:
      // src/platform/tauri.ts imports them with `@vite-ignore`.
      external: [/^@tauri-apps\//]
    }
  },
  optimizeDeps: {
    exclude: ['./src/wasm/generated/ajisai_core.js']
  },
  publicDir: 'public'
});
