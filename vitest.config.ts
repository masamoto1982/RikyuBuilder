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
        setupFiles: ['./vitest.setup.ts'],
        environment: 'node',
        globals: false,
        dangerouslyIgnoreUnhandledErrors: false,
        passWithNoTests: false,
        // Only `npm run test:coverage` measures. Istanbul counts from the
        // source, so the figures scripts/check-coverage-ratchet.mjs compares
        // are the same on every Node version; a file no test loads counts as
        // 0% rather than going unlisted.
        coverage: {
            provider: 'istanbul',
            include: ['src/**/*.ts'],
            exclude: ['src/**/*.{test,proof}.ts', 'src/**/*.d.ts', 'src/proof-support.ts', 'src/guests/workbook-driver.ts'],
            reporter: ['text-summary', 'json-summary', 'lcov', 'html'],
            reportsDirectory: 'coverage/ts',
        },
    },
});
