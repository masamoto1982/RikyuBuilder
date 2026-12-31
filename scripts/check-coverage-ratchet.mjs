#!/usr/bin/env node
// No file implementing a QL-A or QL-B requirement (TRACEABILITY_MATRIX.md) may
// lose branch or line coverage against docs/quality/coverage-baseline.json.
// It is a ratchet, not a fixed percentage: new code in such a file is covered
// at least as well as the file already was. Fractions are compared exactly,
// and istanbul counts from the source, so no rounding or Node version decides.
//
//   npm run test:coverage            measures (coverage/ts/coverage-summary.json)
//   npm run check:coverage-ratchet   compares; with `-- --update`, records the
//                                    figures, in the change that moves them
//   … -- --summary                   prints every traced file as Markdown

import { writeFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { exists, readJson, repoRoot, reporter } from './lib/common.mjs';
import { tracedFiles } from './lib/traceability.mjs';

const REPORT = 'coverage/ts/coverage-summary.json';
const BASELINE = 'docs/quality/coverage-baseline.json';
const METRICS = ['branches', 'lines'];
const report = reporter('coverage-ratchet');

if (!exists(REPORT)) {
  report.fail(`${REPORT} is missing; run: npm run test:coverage`);
  report.done('');
}
const measured = new Map(Object.entries(readJson(REPORT)).map(([path, figures]) =>
  [path === 'total' ? path : relative(repoRoot, path).split('\\').join('/'), Object.fromEntries(METRICS.map((metric) => [metric, { covered: figures[metric].covered, count: figures[metric].total }]))]));
const traced = [...tracedFiles()].filter(([path]) => path.startsWith('src/') && path.endsWith('.ts'));
const gated = traced.filter(([, { level }]) => level === 'QL-A' || level === 'QL-B').map(([path]) => path).sort();
const percent = ({ covered, count }) => (count === 0 ? '100.0%' : `${((100 * covered) / count).toFixed(1)}%`);

if (process.argv.includes('--summary')) {
  const row = (name, about, figures) => `| ${name} | ${about} | ${METRICS.map((metric) => `${percent(figures[metric])} (${figures[metric].covered}/${figures[metric].count})`).join(' | ')} |`;
  console.log(['## カバレッジ', '', '| ファイル | 要件 | 分岐 | 行 |', '|---|---|---|---|', row('**全体**', '', measured.get('total')),
    ...traced.filter(([path]) => measured.has(path)).map(([path, { requirements, level }]) => row(`\`${path}\``, `${requirements.join(', ')} (${level})`, measured.get(path)))].join('\n'));
  process.exit(0);
}

for (const path of gated) if (!measured.has(path)) report.fail(`${path} was not measured`);

if (process.argv.includes('--update')) {
  const files = Object.fromEntries(gated.map((path) => [path, measured.get(path)]));
  const about = 'Branches and lines covered, of those counted, in each file implementing a QL-A or QL-B requirement. No figure may fall: scripts/check-coverage-ratchet.mjs.';
  writeFileSync(resolve(repoRoot, BASELINE), `${JSON.stringify({ _comment: about, files }, null, 2)}\n`);
  report.done(`recorded ${gated.length} files in ${BASELINE}`);
  process.exit(0);
}

const baseline = readJson(BASELINE).files;
const better = [];
for (const path of gated) {
  if (!baseline[path]) {
    report.fail(`${path} has no entry in ${BASELINE}; record it with --update`);
    continue;
  }
  for (const metric of METRICS) {
    const [now, before] = [measured.get(path)?.[metric], baseline[path][metric]].map((each) => (each?.count ? each : { covered: 1, count: 1 }));
    const change = now.covered * before.count - before.covered * now.count;
    if (change < 0) report.fail(`${path}: ${metric} fell from ${percent(before)} (${before.covered}/${before.count}) to ${percent(now)} (${now.covered}/${now.count})`);
    else if (change > 0) better.push(`${path} ${metric} ${percent(before)} -> ${percent(now)}`);
  }
}
for (const path of Object.keys(baseline)) if (!gated.includes(path)) report.fail(`${BASELINE} has an entry for ${path}, which is not gated; drop it with --update`);
for (const line of better) console.log(`[coverage-ratchet] better: ${line} (lock it in with --update)`);
report.done(`${gated.length} QL-A and QL-B files are covered at least as well as recorded`);
