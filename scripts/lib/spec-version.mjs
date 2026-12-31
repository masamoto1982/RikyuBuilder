// The rule that ties SPECIFICATION.md to its version, as Ajisai has it:
// spec/version-lock.json records the version and the digest of the text it was
// given to, spec/CHANGELOG.md what changed in each, so that a gate sees the
// specification move under a version, or a changelog, that did not.
//
// Ajisai digests its machine-read sources and its prose apart. Here all is
// prose, so the author says what kind each change is, and any change to what
// the app does, breaking or compatible, takes a new version.

import { createHash } from 'node:crypto';

export const LOCK_PATH = 'spec/version-lock.json';
export const CHANGELOG_PATH = 'spec/CHANGELOG.md';
export const SPECIFICATION_PATH = 'SPECIFICATION.md';
export const ENTRY_KINDS = ['breaking', 'compatible', 'editorial'];

export const digestOf = (text) => createHash('sha256').update(text).digest('hex');

/** The changelog as data: a section for each `## <version>`, newest first, with the kinds of its `- **kind** …` entries. */
export function parseChangelog(text) {
  const sections = [];
  for (const line of text.split('\n')) {
    const heading = line.match(/^## (\S+)\s*$/);
    if (heading) sections.push({ version: heading[1], kinds: [] });
    const entry = line.match(/^- \*\*([a-z]+)\*\*/);
    if (entry && sections.length > 0) sections.at(-1).kinds.push(entry[1]);
  }
  return sections;
}

const count = (section, kind) => (section?.kinds ?? []).filter((each) => each === kind).length;

/** What is wrong with the tree, and, given `base` (the lock and changelog the change starts from), with the change. */
export function versionProblems({ lock, digest, changelog, base }) {
  const problems = [];
  const version = lock.specificationVersion;
  if (lock.digest !== digest) {
    problems.push(`${SPECIFICATION_PATH} is not the text ${LOCK_PATH} records; say what changed in ${CHANGELOG_PATH}, raise specificationVersion unless it is editorial, and run: npm run check:spec-version -- --update`);
  }
  const [top] = changelog;
  if (!top) return [...problems, `${CHANGELOG_PATH} has no \`## <version>\` section`];
  if (top.version !== version) problems.push(`${CHANGELOG_PATH}'s newest section is ${top.version}, but ${LOCK_PATH} says ${version}`);
  if (top.kinds.length === 0) problems.push(`${CHANGELOG_PATH}'s section ${top.version} has no entries`);
  for (const kind of top.kinds) if (!ENTRY_KINDS.includes(kind)) problems.push(`${CHANGELOG_PATH}: "${kind}" is no kind of entry`);
  if (!base) return problems;

  const moved = base.lock.specificationVersion !== version;
  const before = base.changelog.find((section) => section.version === top.version);
  const added = (kind) => count(top, kind) > count(before, kind);
  if (moved && before) problems.push(`${version} was already in ${CHANGELOG_PATH}; take a version of its own`);
  if (!moved && (added('breaking') || added('compatible'))) problems.push(`what the app does changed under ${version}, which already stood; raise specificationVersion`);
  if (base.lock.digest !== digest && !ENTRY_KINDS.some(added)) problems.push(`${SPECIFICATION_PATH} changed and ${CHANGELOG_PATH} gained no entry for it`);
  return problems;
}
