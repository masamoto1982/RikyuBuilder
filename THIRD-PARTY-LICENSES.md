# Third-Party Licenses

Rikyu Builder itself is licensed under the MIT License (see [`LICENSE`](LICENSE)).

This document lists the software that Rikyu Builder **redistributes**: the
components that ship inside its built web bundle and `public/vendor/`, and
the Tauri desktop binary.
Build-time-only tools that are **not** redistributed are listed at the end.

---

## Formula languages and libraries (shipped in the web bundle and `public/vendor/`)

### The Rust core: num-bigint, num-integer, num-traits, wasm-bindgen — MIT OR Apache-2.0

Rikyu Builder's own core (`rust/`, MIT as the rest) is built to WebAssembly at
[`src/core/generated/`](src/core/generated/) and carries these crates and the
Rust standard library, each dual-licensed MIT OR Apache-2.0 and used under the
MIT License, whose text is the same as KaTeX's above but for the copyright line:

| Component | Copyright |
| --- | --- |
| num-bigint, num-integer, num-traits | Copyright (c) 2014 The Rust Project Developers |
| wasm-bindgen | Copyright (c) 2014 Alex Crichton |
| Rust standard library | Copyright (c) The Rust Project Contributors |

### Ajisai guest: Ajisai — MIT License

Ajisai's interpreter, built to WebAssembly in the Ajisai repository
(<https://github.com/masamoto1982/Ajisai>) and vendored at
[`src/wasm/generated/`](src/wasm/generated/) at the commit
[`UPSTREAM.json`](src/wasm/generated/UPSTREAM.json) records
(`scripts/update-ajisai.sh`). Ajisai is © masamoto yamashiro under the MIT
License, the same as Rikyu Builder's. The Rust crates linked into that module
are listed in Ajisai's own `THIRD-PARTY-LICENSES.md` (Core interpreter); all
are MIT or MIT OR Apache-2.0.

### Lua guest: wasmoon 1.16.0, Lua 5.4, Emscripten runtime, musl — MIT License

Rikyu Builder runs formulas written in Lua with [wasmoon](https://github.com/ceifa/wasmoon)
(`src/guests/lua/`), fetched only when a workbook's formulas are written in
Lua: its JavaScript is bundled into a chunk of the web build and its
`glue.wasm` is emitted beside it. `glue.wasm` is the official Lua
interpreter compiled by Emscripten, so it also carries Emscripten's runtime
and the musl C library Emscripten ships. Each is under the MIT License, whose
text is the same as KaTeX's above but for the copyright line:

| Component | Copyright |
| --- | --- |
| wasmoon | Copyright (c) 2023 Gabriel Francisco |
| Lua 5.4 | Copyright (C) 1994-2026 Lua.org, PUC-Rio. |
| Emscripten runtime (MIT, also offered under University of Illinois/NCSA) | Copyright (c) 2010-2014 Emscripten authors, see AUTHORS file. |
| musl libc | Copyright (C) 2005-2020 Rich Felker, et al. |

The four notices in full ship with the app at
[`public/vendor/wasmoon/LICENSE.txt`](public/vendor/wasmoon/LICENSE.txt), and
the back of every sheet names Lua and wasmoon with a link to that file while
a workbook's formulas are written in Lua. Lua.org asks for exactly this: its
copyright notice somewhere in the product or its documentation
(<https://www.lua.org/license.html>).

### Scheme guest: Chibi-Scheme 0.12.0 — BSD-style license; Emscripten runtime, musl — MIT License

Rikyu Builder runs formulas written in Scheme with [Chibi-Scheme](https://github.com/ashinn/chibi-scheme)
(`src/guests/scheme/`), fetched only when a sheet's formulas are written in
Scheme. `scripts/build-scheme-wasm.sh` compiles Chibi-Scheme at a pinned
commit, changed by `src/guests/scheme/chibi/bignum.patch` (faster
long-number division, multiplication and fractions, and a count of their
work), with Emscripten into `chibi.mjs` (bundled into a chunk of the web
build) and `chibi.wasm` (emitted beside it, holding the Scheme libraries
the build lists), so they also carry Emscripten's runtime and the musl C
library Emscripten ships.

| Component | License | Copyright |
| --- | --- | --- |
| Chibi-Scheme | BSD-style (3-clause) | Copyright (c) 2009-2021 Alex Shinn |
| Chibi-Scheme `gc_heap.c` | same as Chibi-Scheme | Copyright (c) 2016 Chris Walsh |
| Emscripten runtime (MIT, also offered under University of Illinois/NCSA) | MIT | Copyright (c) 2010-2014 Emscripten authors, see AUTHORS file. |
| musl libc | MIT | Copyright (C) 2005-2020 Rich Felker, et al. |

The notices in full ship with the app at
[`public/vendor/chibi-scheme/LICENSE.txt`](public/vendor/chibi-scheme/LICENSE.txt), and
the back of every sheet written in Scheme names Chibi-Scheme with a link to
that file, as the BSD license asks of binary redistributions.

### Joining shapes: polygon-clipping 0.15.7 and splaytree 3.2.4 — MIT License; robust-predicates 3.0.3 — Unlicense

Rikyu Builder joins shapes laid over one another (union, overlap, cut,
leave out the overlaps) with [polygon-clipping](https://github.com/mfogel/polygon-clipping)
(`src/rikyu-builder/drawing.ts`), bundled into the web build with the two
libraries it uses: [splaytree](https://github.com/w8r/splay-tree) (MIT) and
[robust-predicates](https://github.com/mourner/robust-predicates)
(Unlicense, public domain; a port of Jonathan Shewchuk's public-domain
predicates). The MIT License's text is the same as KaTeX's above but for the
copyright lines:

| Component | Copyright |
| --- | --- |
| polygon-clipping | Copyright (c) 2018 Mike Fogel; portions from martinez, Copyright (c) 2016 Alexander Milevski |
| splaytree | Copyright (c) Alexander Milevski |
| robust-predicates | Released into the public domain (Unlicense) by Vladimir Agafonkin |

The three notices in full ship with the app at
[`public/vendor/polygon-clipping/LICENSE.txt`](public/vendor/polygon-clipping/LICENSE.txt).
splaytree's package states the MIT License and its author but carries no
license file of its own, so its notice there is the MIT License's text with
that author's name.

---

---

## Desktop application (shipped in the Tauri binary)

The desktop build links the following crates. Each is dual-licensed
**MIT OR Apache-2.0** unless noted; the canonical license texts are those
published with each crate on <https://crates.io> / its source repository.

| Component | License (SPDX) |
| --- | --- |
| `tauri`, `tauri-build` | MIT OR Apache-2.0 |
| `tauri-plugin-fs` | MIT OR Apache-2.0 |
| `tauri-plugin-dialog` | MIT OR Apache-2.0 |
| `tauri-plugin-store` | MIT OR Apache-2.0 |
| `@tauri-apps/api`, `@tauri-apps/plugin-*` (JS) | MIT OR Apache-2.0 |

To regenerate an authoritative, transitive attribution list for the Rust side,
run [`cargo-about`](https://github.com/EmbarkStudios/cargo-about) against
`src-tauri/Cargo.lock`.

---

## Build-time only (NOT redistributed)

These are `devDependencies` / build tooling. Their own code is not included in
any shipped artifact. Listed here for completeness only.

| Tool | License |
| --- | --- |
| Vite | MIT |
| Vitest, `@vitest/coverage-istanbul` | MIT |
| Playwright | Apache-2.0 |
| fake-indexeddb | Apache-2.0 |
| fast-check | MIT |
| linkedom | ISC |
| Kani | MIT OR Apache-2.0 |
| TypeScript | Apache-2.0 |
| ESLint, `@typescript-eslint/*` | MIT |
| `@tauri-apps/cli` | MIT OR Apache-2.0 |
| `@types/node` | MIT |
