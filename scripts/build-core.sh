#!/usr/bin/env bash
# RB-VER-018-A (docs/quality/TRACEABILITY_MATRIX.md), as `--check`.
#
# Builds the Rust core (rust/) to WebAssembly, into src/core/generated/.
#
#   npm run build:core            builds, replacing the committed files
#   npm run check:core            builds, and fails unless they are what is committed
#
# The build is committed, as Ajisai's is, so that working on the screen takes
# no Rust. rust/rust-toolchain.toml pins the compiler and rust/Cargo.lock the
# rest, and paths are left out of the module, so any machine builds the same.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
out="${root}/src/core/generated"
scratch="$(mktemp -d)"
trap 'rm -rf "${scratch}"' EXIT

cd "${root}/rust"
version="$(sed -n 's/^wasm-bindgen = { version = "=\([0-9.]*\)".*/\1/p' Cargo.toml)"
tools="${root}/rust/target/tools"
if [[ "$("${tools}/bin/wasm-bindgen" --version 2>/dev/null || true)" != "wasm-bindgen ${version}" ]]; then
  echo "build-core: installing wasm-bindgen ${version} (once)"
  cargo install wasm-bindgen-cli --version "${version}" --locked --quiet --root "${tools}"
fi

export RUSTFLAGS="--remap-path-prefix=${CARGO_HOME:-${HOME}/.cargo}=/cargo --remap-path-prefix=${root}=/rikyu-builder"
cargo build --locked --release --lib --target wasm32-unknown-unknown --features wasm
"${tools}/bin/wasm-bindgen" --target web --remove-producers-section --remove-name-section --out-dir "${scratch}" \
  target/wasm32-unknown-unknown/release/rikyu_core.wasm

if [[ "${1:-}" == "--check" ]]; then
  if ! diff -rq "${scratch}" "${out}"; then
    echo "build-core: src/core/generated/ is not what rust/ builds; run: npm run build:core" >&2
    exit 1
  fi
  echo "build-core: src/core/generated/ is what rust/ builds"
  exit 0
fi
rm -rf "${out}"
mkdir -p "${out}"
cp "${scratch}"/* "${out}/"
echo "build-core: refreshed src/core/generated/ ($(wc -c < "${out}/rikyu_core_bg.wasm") bytes)"
