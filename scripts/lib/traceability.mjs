// docs/quality/TRACEABILITY_MATRIX.md read as data, once for every check that
// needs it: the requirement rows, and the closing sections' text.

import { readText } from './common.mjs';

export const MATRIX_PATH = 'docs/quality/TRACEABILITY_MATRIX.md';
export const LEVELS = ['QL-A', 'QL-B', 'QL-C', 'QL-D'];
export const UNTRACED_HEADING = '## 要件に結び付けないファイル';
export const GAPS_HEADING = '## 既知の不足';
export const RETIRED_HEADING = '## 退役したID';
export const ID = /\bRB-(?:REQ-\d{3}|VER-\d{3}-[A-Z])\b/g;

/** Repository paths written in backticks: a separator or a known file name at the root, and an extension. */
const PATH = /`((?:[\w.@-]+\/)*[\w.@-]+\.(?:ts|rs|mjs|js|sh|md|html|json|yml|toml|css))`/g;
export const pathsIn = (text) => [...text.matchAll(PATH)].map((match) => match[1]);

/** The text under `heading`, up to the next heading of the same depth; null when there is none. */
export function section(text, heading) {
  const at = text.indexOf(`${heading}\n`);
  if (at === -1) return null;
  const next = text.indexOf('\n## ', at + heading.length);
  return text.slice(at + heading.length, next === -1 ? undefined : next);
}

/** The rows: | **RB-REQ-00N** | statement | implementation | verification | QL-x | */
export function requirements(text = readText(MATRIX_PATH)) {
  const rows = [];
  for (const line of text.split('\n')) {
    const cells = line.split('|').map((cell) => cell.trim());
    const id = cells[1]?.match(/^\*\*(RB-REQ-\d{3})\*\*$/)?.[1];
    if (!id) continue;
    rows.push({
      id,
      columns: cells.length - 2,
      statement: cells[2] ?? '',
      implementation: pathsIn(cells[3] ?? ''),
      // Each verification is `path` — ID, ID …, separated by `<br>`.
      verification: (cells[4] ?? '').split('<br>').map((each) => ({ paths: pathsIn(each), ids: each.match(ID) ?? [] })),
      level: cells[5] ?? '',
    });
  }
  return rows;
}

/** Each file some requirement is implemented in, with those requirements and the highest of their levels. */
export function tracedFiles(rows = requirements()) {
  const traced = new Map();
  for (const { id, implementation, level } of rows) {
    for (const path of implementation) {
      const entry = traced.get(path) ?? { requirements: [], level };
      entry.requirements.push(id);
      if (LEVELS.indexOf(level) < LEVELS.indexOf(entry.level)) entry.level = level;
      traced.set(path, entry);
    }
  }
  return traced;
}
