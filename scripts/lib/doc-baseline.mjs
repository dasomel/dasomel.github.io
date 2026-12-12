// Pure helpers for checking each doc's baseline marker against the latest
// release recorded in src/data/project-repo-meta.json. No I/O here so the
// logic can be unit-tested with bun:test.

// Docs start their body with a line like
//   > 기준 버전: narwhal v1.5.0 (2026-11-14 릴리스) · 2026-12-11 확인
//   > Based on narwhal v1.5.0 (released 2026-11-14) · checked 2026-12-11
// or, for projects without releases,
//   > 기준 버전: OpenForge main 5bfb7e5 (2026-12-08)
const MARKER_RE = /^>\s*(?:기준 버전:|Based on)\s*(.+)$/m;
const VERSION_RE = /(?:^|\s)((?:[a-z][\w-]*\/)?v\d+\.\d+\.\d+(?:[-+][\w.]+)?)(?=[\s,)]|$)/;
const COMMIT_RE = /\bmain\s+([0-9a-f]{7,40})\b/;
const CHECKED_RE = /(\d{4}-\d{2}-\d{2})\s*(?:확인)|checked\s+(\d{4}-\d{2}-\d{2})/;

// Doc frontmatter `project:` value → which repo and which tag line to compare.
// prefix '' means plain tags only (no `name/` prefix), so Narwhal is not
// compared against the portal/vX.Y.Z tags that share its repository.
export const PROJECT_REPOS = {
  Narwhal: { repo: 'dasomel/narwhal', prefix: '' },
  'Narwhal Portal': { repo: 'dasomel/narwhal', prefix: 'portal/' },
  ldapium: { repo: 'dasomel/ldapium', prefix: '' },
  Beluga: { repo: 'dasomel/beluga', prefix: '' },
  ClusterDeck: { repo: 'dasomel/clusterdeck', prefix: '' },
  'Kube-Ready-Box': { repo: 'dasomel/kube-ready-box', prefix: '' },
  KubeMetal: { repo: 'dasomel/kubemetal', prefix: '' },
  'NFS Quota Agent': { repo: 'dasomel/nfs-quota-agent', prefix: '' },
  OpenForge: { repo: 'dasomel/openforge', prefix: '' },
  Siqoq: { repo: 'dasomel/siqoq', prefix: '' },
};

export function parseFrontmatterValue(source, key) {
  const fm = source.match(/^---\n([\s\S]*?)\n---/);
  if (!fm) return null;
  const line = fm[1].match(new RegExp(`^${key}:\\s*(.+)$`, 'm'));
  return line ? line[1].trim().replace(/^["']|["']$/g, '') : null;
}

export function parseBaseline(source) {
  const marker = source.match(MARKER_RE);
  if (!marker) return null;
  const text = marker[1];
  const version = text.match(VERSION_RE)?.[1] ?? null;
  const commit = version ? null : text.match(COMMIT_RE)?.[1] ?? null;
  const checked = text.match(CHECKED_RE);
  return {
    version,
    commit,
    checkedAt: checked ? checked[1] ?? checked[2] : null,
  };
}

function tagPrefix(tag) {
  const i = tag.lastIndexOf('/');
  return i === -1 ? '' : tag.slice(0, i + 1);
}

// Pick the newest release tag of the given prefix from repo metadata.
// latestRelease wins when it matches (Kube-Ready-Box also carries box tags
// that are not releases); latestTag is the fallback (Narwhal, whose latest
// GitHub release is a portal/ one).
export function latestVersionFor(meta, prefix) {
  if (!meta) return null;
  const candidates = [meta.latestRelease?.tag, meta.latestTag?.name].filter(Boolean);
  return candidates.find((tag) => tagPrefix(tag) === prefix) ?? null;
}

function semverParts(tag) {
  const m = tag.match(/v(\d+)\.(\d+)\.(\d+)/);
  return m ? m.slice(1, 4).map(Number) : null;
}

export function compareVersions(a, b) {
  const pa = semverParts(a);
  const pb = semverParts(b);
  if (!pa || !pb) return null;
  for (let i = 0; i < 3; i += 1) {
    if (pa[i] !== pb[i]) return pa[i] < pb[i] ? -1 : 1;
  }
  return 0;
}

// status: current | stale | ahead | commit-pinned | no-marker | unknown-project | no-release
export function checkDoc({ file, source, repoMeta }) {
  const project = parseFrontmatterValue(source, 'project');
  const baseline = parseBaseline(source);
  const base = { file, project, baseline: baseline?.version ?? baseline?.commit ?? null };
  if (!baseline) return { ...base, status: 'no-marker' };
  if (baseline.commit) return { ...base, status: 'commit-pinned' };
  const target = PROJECT_REPOS[project];
  if (!target) return { ...base, status: 'unknown-project' };
  const latest = latestVersionFor(repoMeta[target.repo], target.prefix);
  if (!latest) return { ...base, status: 'no-release' };
  const cmp = compareVersions(baseline.version, latest);
  const status = cmp === null ? 'unknown-project' : cmp < 0 ? 'stale' : cmp > 0 ? 'ahead' : 'current';
  return { ...base, latest, status };
}

export function summarize(results) {
  const counts = {};
  for (const r of results) counts[r.status] = (counts[r.status] ?? 0) + 1;
  return counts;
}
