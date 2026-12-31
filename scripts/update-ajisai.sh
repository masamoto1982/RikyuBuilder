#!/usr/bin/env bash
# RB-VER-012-B (docs/quality/TRACEABILITY_MATRIX.md), as `--check`.
#
# Vendor Ajisai, the first of Rikyu Builder's formula languages, from its own
# repository (https://github.com/masamoto1982/Ajisai), as Lua (wasmoon) and
# Scheme (Chibi-Scheme) are vendored: Rikyu Builder builds none of it.
#
# Ajisai commits its WebAssembly build in src/wasm/generated/ together with
# the TypeScript description of its interface (src/wasm-interpreter-types.ts),
# so taking a commit of Ajisai is copying those files from it. The commit taken
# is recorded in src/wasm/generated/UPSTREAM.json.
#
#   scripts/update-ajisai.sh            take Ajisai's main
#   scripts/update-ajisai.sh <ref>      take a branch, tag or commit
#   scripts/update-ajisai.sh --check    check the vendored files are exactly
#                                       those of the recorded commit
set -euo pipefail

repo_root="$(cd "$(dirname "$0")/.." && pwd)"
upstream="${AJISAI_REPOSITORY:-https://github.com/masamoto1982/Ajisai}"
manifest="${repo_root}/src/wasm/generated/UPSTREAM.json"
files=(
  "src/wasm/generated/ajisai_core.js"
  "src/wasm/generated/ajisai_core.d.ts"
  "src/wasm/generated/ajisai_core_bg.wasm"
  "src/wasm/generated/ajisai_core_bg.wasm.d.ts"
  "src/wasm-interpreter-types.ts"
)

check=0
ref="main"
case "${1:-}" in
  --check) check=1; ref="$(node -p "require('${manifest}').commit")" ;;
  "") ;;
  *) ref="$1" ;;
esac

work="$(mktemp -d)"
trap 'rm -rf "${work}"' EXIT
git clone --quiet --filter=blob:none --no-checkout "${upstream}" "${work}/ajisai"
commit="$(git -C "${work}/ajisai" rev-parse -q --verify "origin/${ref}^{commit}" || git -C "${work}/ajisai" rev-parse --verify "${ref}^{commit}")"

status=0
for file in "${files[@]}"; do
  if [[ "${check}" == "1" ]]; then
    if ! git -C "${work}/ajisai" show "${commit}:${file}" | cmp -s - "${repo_root}/${file}"; then
      echo "update-ajisai: ${file} differs from Ajisai ${commit}." >&2
      status=1
    fi
  else
    git -C "${work}/ajisai" show "${commit}:${file}" > "${repo_root}/${file}"
  fi
done

if [[ "${check}" == "1" ]]; then
  [[ "${status}" == "0" ]] && echo "update-ajisai: the vendored Ajisai is exactly ${commit}."
  exit "${status}"
fi

version="$(git -C "${work}/ajisai" show "${commit}:package.json" | node -p "JSON.parse(require('fs').readFileSync(0, 'utf8')).version")"
cat > "${manifest}" <<JSON
{
  "repository": "${upstream}",
  "commit": "${commit}",
  "version": "${version}"
}
JSON
echo "update-ajisai: vendored Ajisai ${version} at ${commit}."
