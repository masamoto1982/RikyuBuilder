import { defineConfig } from '@playwright/test';

// The screen's tests (e2e/*.e2e.ts): the app as it is shipped, built and
// served as files, worked in a browser as a person works it. Apart from
// `npm test`, which runs in Node with no page. E2E_BASE_URL runs them on an
// app already being served (`npm run dev`) in place of a build.
const port = 4173;
const served = process.env.E2E_BASE_URL;

export default defineConfig({
    testDir: 'e2e',
    testMatch: '**/*.e2e.ts',
    outputDir: 'test-results',
    fullyParallel: true,
    forbidOnly: true,
    // A test that passes only when run again has found something: it is not run again.
    retries: 0,
    workers: 2,
    timeout: 20_000,
    expect: { timeout: 5_000 },
    reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
    use: {
        baseURL: served ?? `http://localhost:${port}`,
        viewport: { width: 1280, height: 800 },
        locale: 'en-US',
        trace: 'retain-on-failure'
    },
    ...(served ? {} : {
        webServer: {
            command: `npx vite build --logLevel warn && npx vite preview --port ${port} --strictPort`,
            port,
            reuseExistingServer: false,
            timeout: 60_000
        }
    })
});
