#!/usr/bin/env node
// docs/quality/TRACEABILITY_MATRIX.md links each requirement to what
// implements it and what verifies it. This holds every link at both ends:
//
//   - an ID in the source has a row, and an ID in a row is in the very file
//     the row names for it (so a row cannot outlive its test);
//   - every path the matrix names exists;
//   - every source file implements a requirement or is listed, with a reason,
//     as implementing none; every test and proof carries an ID;
//   - a requirement without verification is owned up to under 既知の不足, and
//     none of level QL-A may be.
//
// It cannot tell whether a row describes its test rightly: that is for review.

import { exists, readText, reporter, walk } from './lib/common.mjs';
import { GAPS_HEADING, ID, LEVELS, MATRIX_PATH, pathsIn, requirements, RETIRED_HEADING, section, tracedFiles, UNTRACED_HEADING } from './lib/traceability.mjs';

const report = reporter('traceability');
const matrix = readText(MATRIX_PATH);
const rows = requirements(matrix);
const [untraced, gaps, retired] = [UNTRACED_HEADING, GAPS_HEADING, RETIRED_HEADING].map((heading) => {
  const text = section(matrix, heading);
  if (text === null) report.fail(`${MATRIX_PATH} has no section "${heading}"`);
  return text ?? '';
});

const isTest = (path) => /\.(?:test|proof|e2e)\.(?:ts|mjs)$|_(?:tests|proofs)\.rs$/.test(path);
const sources = [...walk('src', ['.ts']), ...walk('e2e', ['.ts']), ...walk('rust/src', ['.rs'])];
/** Where an ID may be claimed. The matrix and the documents cannot stand for their own claims. */
const claimants = [...sources, ...walk('scripts', ['.mjs', '.sh']), 'eslint.config.js'];
const claimed = new Map();
for (const path of claimants) {
  for (const id of readText(path).match(ID) ?? []) claimed.set(id, (claimed.get(id) ?? new Set()).add(path));
}

const live = new Set();
for (const row of rows) {
  if (live.has(row.id)) report.fail(`${row.id} has two rows`);
  live.add(row.id);
  if (row.columns !== 5) report.fail(`${row.id}: a row has 5 columns, this one ${row.columns}`);
  if (!LEVELS.includes(row.level)) report.fail(`${row.id}: "${row.level}" is no quality level`);
  if (row.implementation.length === 0) report.fail(`${row.id} names no implementation`);
  const verified = row.verification.flatMap(({ ids }) => ids);
  if (verified.length === 0 && !gaps.includes(row.id)) report.fail(`${row.id} has no verification and is not listed under "${GAPS_HEADING}"`);
  if (verified.length === 0 && row.level === 'QL-A') report.fail(`${row.id} is QL-A and has no verification`);
  for (const { paths, ids } of row.verification) {
    for (const id of ids) {
      live.add(id);
      if (id.slice(7, 10) !== row.id.slice(7)) report.fail(`${id} stands in the row of ${row.id}`);
      for (const path of paths) if (!claimed.get(id)?.has(path)) report.fail(`${id}: ${path} does not carry it`);
      if (paths.length === 0) report.fail(`${id}: its row names no file`);
    }
    if (ids.length === 0 && paths.length > 0) report.fail(`${row.id}: ${paths.join(', ')} is named without an ID`);
  }
}

const listed = new Set(rows.flatMap(({ verification }) => verification.flatMap(({ paths, ids }) => paths.flatMap((path) => ids.map((id) => `${id} ${path}`)))));
for (const [id, paths] of claimed) {
  for (const path of paths) {
    if (id.startsWith('RB-REQ-') ? !live.has(id) : !listed.has(`${id} ${path}`)) report.fail(`${path} carries ${id}, which has no such row in ${MATRIX_PATH}`);
  }
}
for (const id of retired.match(ID) ?? []) if (claimed.has(id) || live.has(id)) report.fail(`${id} is retired, yet still used`);

for (const path of new Set(pathsIn(matrix))) if (!exists(path)) report.fail(`${MATRIX_PATH} names ${path}, which does not exist`);

const traced = tracedFiles(rows);
const excused = new Set(pathsIn(untraced));
for (const path of sources) {
  if (isTest(path)) {
    if (!/\bRB-VER-/.test(readText(path))) report.fail(`${path} carries no RB-VER ID`);
  } else if (!traced.has(path) && !excused.has(path)) report.fail(`${path} implements no requirement; add it to a row, or to "${UNTRACED_HEADING}" with the reason`);
  else if (traced.has(path) && excused.has(path)) report.fail(`${path} is both traced and listed as not`);
}

report.done(`${rows.length} requirements, ${live.size - rows.length} verifications and ${sources.length} source files agree with the matrix`);
