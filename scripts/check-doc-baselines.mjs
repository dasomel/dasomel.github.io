// Report docs whose "기준 버전 / Based on" marker is older than the project's
// latest release in src/data/project-repo-meta.json (refreshed daily by the
// project-metadata job). Reads local files only; no network.
//
//   bun scripts/check-doc-baselines.mjs            # report, always exit 0
//   bun scripts/check-doc-baselines.mjs --strict   # exit 1 when any doc is stale
//   bun scripts/check-doc-baselines.mjs --json out.json
import fs from 'node:fs/promises';
import path from 'node:path';
import { checkDoc, summarize } from './lib/doc-baseline.mjs';

const ROOT = process.cwd();
const docsDir = path.join(ROOT, 'src', 'content', 'docs');
const metaFile = path.join(ROOT, 'src', 'data', 'project-repo-meta.json');

const args = process.argv.slice(2);
const strict = args.includes('--strict');
const jsonIndex = args.indexOf('--json');
const jsonOut = jsonIndex !== -1 ? args[jsonIndex + 1] : null;

const repoMeta = JSON.parse(await fs.readFile(metaFile, 'utf8'));
const files = (await fs.readdir(docsDir)).filter((f) => f.endsWith('.md')).sort();

const results = [];
for (const file of files) {
  const source = await fs.readFile(path.join(docsDir, file), 'utf8');
  results.push(checkDoc({ file, source, repoMeta }));
}

const counts = summarize(results);
console.log(`Doc baseline check — ${results.length} docs`);
for (const [status, n] of Object.entries(counts).sort()) console.log(`  ${status}: ${n}`);

const stale = results.filter((r) => r.status === 'stale');
if (stale.length) {
  console.log('\nStale docs (baseline < latest release):');
  const byProject = new Map();
  for (const r of stale) {
    const key = `${r.project}: ${r.baseline} → ${r.latest}`;
    byProject.set(key, [...(byProject.get(key) ?? []), r.file]);
  }
  for (const [key, list] of byProject) console.log(`  ${key} (${list.length})\n    ${list.join('\n    ')}`);
}

const missing = results.filter((r) => r.status === 'no-marker');
if (missing.length) console.log(`\nNo baseline marker (${missing.length}): ${missing.map((r) => r.file).join(', ')}`);

if (jsonOut) {
  await fs.writeFile(jsonOut, `${JSON.stringify({ counts, results }, null, 2)}\n`, 'utf8');
  console.log(`\nWrote ${jsonOut}`);
}

if (strict && stale.length) process.exit(1);
