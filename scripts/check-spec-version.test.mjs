// RB-VER-014-C (docs/quality/TRACEABILITY_MATRIX.md)
// The rule of scripts/lib/spec-version.mjs, without git (npm run test:scripts).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseChangelog, versionProblems } from './lib/spec-version.mjs';

const log = (...sections) => parseChangelog(sections.map(([version, ...kinds]) => `## ${version}\n${kinds.map((kind) => `- **${kind}** x`).join('\n')}\n`).join('\n'));
const state = (version, digest, ...sections) => ({ lock: { specificationVersion: version, digest }, digest, changelog: log(...sections) });
const before = state('beta.1', 'd1', ['beta.1', 'breaking']);
const problems = (after, base = before) => versionProblems({ ...after, base });
const refused = (after, part) => assert.ok(problems(after).some((problem) => problem.includes(part)), problems(after).join('\n'));

test('nothing changed', () => assert.deepEqual(problems(before), []));
test('a new version with its own section', () => {
  for (const kind of ['breaking', 'compatible']) assert.deepEqual(problems(state('beta.2', 'd2', ['beta.2', kind], ['beta.1', 'breaking'])), []);
});
test('an editorial change needs an entry, and no new version', () => {
  assert.deepEqual(problems(state('beta.1', 'd2', ['beta.1', 'breaking', 'editorial'])), []);
  refused(state('beta.1', 'd2', ['beta.1', 'breaking']), 'gained no entry');
});
test('a change of behaviour under a version that stood', () => {
  for (const kind of ['breaking', 'compatible']) refused(state('beta.1', 'd2', ['beta.1', 'breaking', kind]), 'raise specificationVersion');
});
test('a version taken twice', () => {
  const base = state('beta.2', 'd1', ['beta.2', 'breaking'], ['beta.1', 'breaking']);
  assert.ok(problems(state('beta.1', 'd2', ['beta.1', 'breaking', 'editorial']), base).some((problem) => problem.includes('of its own')));
});
test('a stale lock, with no base', () => assert.ok(versionProblems({ ...before, digest: 'd2', base: null })[0].includes('records')));
test('a changelog behind the lock, empty, or with an unknown kind', () => {
  refused(state('beta.2', 'd1', ['beta.1', 'breaking']), 'newest section');
  refused(state('beta.2', 'd1', ['beta.2']), 'no entries');
  refused(state('beta.2', 'd1', ['beta.2', 'other']), 'no kind');
  refused(state('beta.2', 'd1'), 'no `## <version>`');
});
