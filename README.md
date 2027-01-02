# Rikyu Builder

An application of placeable formulas (配置可能な計算式アプリ).

Shapes are placed freely on a page, as in a drawing program, and each holds a
value or a formula. Formulas are written in a language chosen per sheet:
[Ajisai](https://github.com/masamoto1982/Ajisai), Lua or Scheme. Rikyu
Builder hosts these languages and knows none of them; it owns names,
recalculation, time, input, effects, storage and how values are shown, the
same for every language.

- Specification: [SPECIFICATION.md](SPECIFICATION.md) (canonical)
- Reference (Japanese): `public/docs/rikyu-builder/ja/index.html`
- Licenses of what is redistributed: [THIRD-PARTY-LICENSES.md](THIRD-PARTY-LICENSES.md)

## 版

| 項目 | 値 |
| --- | --- |
| 実装の版 | 1.0.0-beta.1 |
| 仕様の版 | 1.0.0-beta.18 (各版の変更は [`spec/CHANGELOG.md`](spec/CHANGELOG.md)) |
| ビルド番号 | ビルドした日時 `YYYYMMDDHHMM`。起動画面に `版 · build 番号 · Ajisai の版` と出る |

版の上げ方と品質保証の仕組みは [`docs/quality/`](docs/quality/QUALITY_POLICY.md) にあります。

## Develop

```sh
npm ci
npm run dev        # http://localhost:3000
npm run check      # TypeScript
npm run lint
npm test           # Vitest
npm run test:e2e   # the screen, in a browser (once: npx playwright install chromium)
npm run check:file-size
npm run prove      # the exhaustive proofs (docs/quality/FORMAL_VERIFICATION.md)
npm run build      # dist/, deployed to GitHub Pages from main
```

## The Rust core

The rules whose failure would show a wrong value as a right one, or lose what
a person did, are Rust (`rust/`), proved with
[Kani](https://github.com/model-checking/kani) and built to WebAssembly: how
numbers, dates and JSON are read and written, an input's range, the order
shapes are worked out in, how they lie over one another, and undo. The screen
and the formula languages' adapters are TypeScript, and call the core through
`src/rikyu-builder/core.ts` alone. The build is committed
(`src/core/generated/`), so work on the screen needs no Rust; changing
`rust/` does:

```sh
npm run build:core   # rebuild src/core/generated/ (needs rustup)
npm run test:core    # cargo test
npm run prove:kani   # cargo kani, after: cargo install --locked kani-verifier --version 0.68.0 && cargo kani setup
```

## Desktop app

The same app as a Tauri 2 desktop app (`src-tauri/`), for use offline: the
projects are kept in `rikyu-builder-workbook.json` in the app's data folder,
with a spare copy beside it, and workbook files are saved and opened with the system's dialogs. Lua and
Scheme ship inside the app, so nothing is fetched.

```sh
npm run tauri:dev    # needs Rust and the Tauri prerequisites for your OS
npm run tauri:build  # installers in src-tauri/target/release/bundle/
```

## The formula languages

| Language | Runtime | Where |
| --- | --- | --- |
| Ajisai | Ajisai's own WebAssembly build | `src/wasm/generated/`, adapter `src/guests/ajisai/` |
| Lua | wasmoon 1.16.0 (Lua 5.4) | npm `wasmoon`, adapter `src/guests/lua/` |
| Scheme | Chibi-Scheme 0.12.0 built to WebAssembly | `src/guests/scheme/generated/` (`npm run build:scheme-wasm`) |

Each language reaches Rikyu Builder only through the four calls of
`src/rikyu-builder/guest-language.ts`.

Ajisai is vendored, not built here. Its repository commits its WebAssembly
build, and `npm run update:ajisai` (optionally with a branch, tag or commit)
copies that build and `src/wasm-interpreter-types.ts` from it, recording the
commit in `src/wasm/generated/UPSTREAM.json`. `npm run check:ajisai` (run in
CI) checks the vendored files are exactly that commit's.

Rikyu Builder lived in the Ajisai repository until 2026-12-31; its history up
to then is there.

## License

MIT, © masamoto yamashiro. See [LICENSE](LICENSE).
