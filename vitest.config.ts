import { defineConfig } from 'vitest/config';

// Tests sit beside the source (src/**/*.test.ts) and run in Node with no DOM.
export default defineConfig({
    // The build-time constants vite.config.ts defines, so a module that
    // reads one loads in a test.
    define: {
        __RB_BUILD_TIMESTAMP__: JSON.stringify('test'),
        __RB_RELEASE_VERSION__: JSON.stringify('test'),
        __RB_AJISAI_VERSION__: JSON.stringify('test'),
    },
    test: {
        include: ['src/**/*.test.ts'],
        environment: 'node',
        globals: false,
        dangerouslyIgnoreUnhandledErrors: false,
        passWithNoTests: false,
    },
});
