// What every scripts/check-*.mjs shares: where the repository is, how a file
// of it is read, how a failure is reported and how the tree is walked.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';

export const repoRoot = resolve(import.meta.dirname, '../..');

/** A repository file as text; `path` is relative to the repository root. */
export const readText = (path) => readFileSync(resolve(repoRoot, path), 'utf8');

/** A repository file parsed as JSON. */
export const readJson = (path) => JSON.parse(readText(path));

export const exists = (path) => existsSync(resolve(repoRoot, path));

/** The value written after `name` on the command line, or undefined. */
export const flag = (name) => {
  const at = process.argv.indexOf(name);
  return at === -1 ? undefined : process.argv[at + 1];
};

/** Collects one check's failures: `fail` prints each at once, `done` exits 1 if there was any. */
export function reporter(tag) {
  let count = 0;
  return {
    fail(message) {
      count += 1;
      console.error(`[${tag}] ${message}`);
    },
    done(message) {
      if (count > 0) {
        console.error(`[${tag}] ${count} failure(s)`);
        process.exit(1);
      }
      console.log(`[${tag}] ${message}`);
    },
  };
}

/** Every file under `dir` whose name ends in one of `endings`, relative to the repository root. */
export function walk(dir, endings, out = []) {
  const from = resolve(repoRoot, dir);
  if (!existsSync(from)) return out;
  for (const name of readdirSync(from).sort()) {
    if (name.startsWith('.') || name === 'node_modules' || name === 'generated') continue;
    const full = join(from, name);
    if (statSync(full).isDirectory()) walk(full, endings, out);
    else if (endings.some((ending) => name.endsWith(ending))) out.push(relative(repoRoot, full).split(sep).join('/'));
  }
  return out;
}
