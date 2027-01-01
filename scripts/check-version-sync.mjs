#!/usr/bin/env node
// RB-VER-017-A — one version, stated alike everywhere (as in Ajisai).
//
// package.json is what is right; every other place must repeat it. Beside it
// the version of each vendored language is stated as what is really vendored.

import { readJson, readText, reporter } from './lib/common.mjs';

const report = reporter('version-sync');
const { version, dependencies } = readJson('package.json');
const match = (path, pattern) => readText(path).match(pattern)?.[1];
const same = (where, stated, expected = version) => {
  if (stated !== expected) report.fail(`${where} says ${stated ?? 'nothing'}, not ${expected}`);
};

const form = /^(\d+\.\d+\.\d+)(?:-beta\.(\d+))?$/.exec(version);
if (!form) report.fail(`package.json: ${version} is neither X.Y.Z nor X.Y.Z-beta.N`);
const lock = readJson('package-lock.json');
same('package-lock.json', lock.version);
same('package-lock.json, packages[""]', lock.packages[''].version);
same('src-tauri/Cargo.toml', match('src-tauri/Cargo.toml', /^version = "([^"]+)"/m));
same('src-tauri/Cargo.lock', match('src-tauri/Cargo.lock', /name = "rikyu-builder-tauri"\nversion = "([^"]+)"/));
same('rust/Cargo.toml', match('rust/Cargo.toml', /^version = "([^"]+)"/m));
same('rust/Cargo.lock', match('rust/Cargo.lock', /name = "rikyu-core"\nversion = "([^"]+)"/));
const tauri = readJson('src-tauri/tauri.conf.json');
same('src-tauri/tauri.conf.json', tauri.version);
// Windows Installer takes numbers only, so X.Y.Z-beta.N is X.Y.Z.N there.
if (form) same('src-tauri/tauri.conf.json, bundle.windows.wix.version', tauri.bundle.windows?.wix?.version, form[2] ? `${form[1]}.${form[2]}` : `${form[1]}.65535`);
same('README.md, 実装の版', match('README.md', /^\| 実装の版 \| ([^ |]+)/m));

for (const path of ['README.md', 'THIRD-PARTY-LICENSES.md']) same(`${path}, wasmoon`, match(path, /wasmoon (\d+\.\d+\.\d+)/), dependencies.wasmoon);

report.done(`every manifest and README.md declare ${version}`);
