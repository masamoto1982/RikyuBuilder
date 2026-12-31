#!/usr/bin/env node
// RB-VER-014-C — the specification's version moves when the specification
// does, and the Reference and README.md state the version they follow.
//
//   npm run check:spec-version -- [--base <commit>]   check (against the commit a change starts from)
//   npm run check:spec-version -- --update            record SPECIFICATION.md's digest

import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { flag, readJson, readText, repoRoot, reporter } from './lib/common.mjs';
import { CHANGELOG_PATH, digestOf, LOCK_PATH, parseChangelog, SPECIFICATION_PATH, versionProblems } from './lib/spec-version.mjs';

const report = reporter('spec-version');
const lock = readJson(LOCK_PATH);
const digest = digestOf(readText(SPECIFICATION_PATH));

if (process.argv.includes('--update')) {
  writeFileSync(resolve(repoRoot, LOCK_PATH), `${JSON.stringify({ ...lock, digest }, null, 2)}\n`);
  report.done(`recorded ${SPECIFICATION_PATH} as ${lock.specificationVersion}`);
  process.exit(0);
}

const git = (...args) => execFileSync('git', args, { cwd: repoRoot, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
const ref = flag('--base');
let base = null;
if (ref && !/^0+$/.test(ref)) {
  try {
    git('cat-file', '-e', `${ref}^{commit}`);
  } catch {
    report.fail(`the base commit ${ref} is not here; fetch it first`);
  }
  try {
    base = { lock: JSON.parse(git('show', `${ref}:${LOCK_PATH}`)), changelog: parseChangelog(git('show', `${ref}:${CHANGELOG_PATH}`)) };
  } catch {
    // A base from before the lock: only the tree itself is checked.
  }
}
for (const problem of versionProblems({ lock, digest, changelog: parseChangelog(readText(CHANGELOG_PATH)), base })) report.fail(problem);

const version = lock.specificationVersion;
for (const [path, stated] of [
  [SPECIFICATION_PATH, `Specification version: **${version}**`],
  ['README.md', `| 仕様の版 | ${version} `],
  ['public/docs/rikyu-builder/ja/index.html', `仕様書の版<strong>${version}</strong>`],
]) if (!readText(path).includes(stated)) report.fail(`${path} does not say it follows version ${version} ("${stated}")`);

report.done(`specification ${version}; ${base ? `measured against ${ref.slice(0, 12)}` : 'no base to compare with'}`);
