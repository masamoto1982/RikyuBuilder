import tsParser from '@typescript-eslint/parser';
import tsPlugin from '@typescript-eslint/eslint-plugin';

export default [
  {
    ignores: [
      'node_modules/**',
      'dist/**', 'coverage/**', 'test-results/**', 'playwright-report/**',
      'src/wasm/generated/**',
      'src/core/generated/**',
      'rust/target/**',
      'public/**',
      '**/*.js',
      '**/*.mjs',
      '**/*.cjs',
    ],
  },
  {
    files: ['src/**/*.ts', 'e2e/**/*.ts', 'playwright.config.ts'],
    languageOptions: {
      parser: tsParser,
      parserOptions: {
        ecmaVersion: 2022,
        sourceType: 'module',
      },
    },
    plugins: {
      '@typescript-eslint': tsPlugin,
    },
    rules: {
      ...tsPlugin.configs.recommended.rules,
      'no-unused-vars': 'off',
      '@typescript-eslint/no-unused-vars': [
        'warn',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-empty-object-type': 'off',
      'no-eval': 'error',
    },
  },
  {
    // RB-VER-013-A. Rikyu Builder knows no one language: it reaches its formulas' language
    // only through the guest it is handed (src/rikyu-builder/guest-language.ts),
    // and imports nothing of the platform, which src/entry/main.ts hands it.
    files: ['src/rikyu-builder/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/wasm-interpreter-types', '**/wasm/**', '**/workers/**', '**/ajisai-guest', '**/guests/**', 'wasmoon', '**/entry/**', '**/platform/**'],
              message: 'Rikyu Builder reaches a formula language only through the GuestLanguage it is handed, and the platform only through what src/entry/main.ts hands it.',
            },
          ],
        },
      ],
    },
  },
];
