import Link from 'next/link';
import { OSS_NAV_PROJECTS, OSS_PORTFOLIO_GROUPS, ossGroupAnchor, ossProjectHref } from '@/lib/oss';

/** Hub-page jump bar: every project one click away, grouped by portfolio area. */
export function OssProjectQuickNav({ locale, docsByProject }: { locale: 'ko' | 'en'; docsByProject: Map<string, number> }) {
  const en = locale === 'en';
  return (
    <nav id="projects" aria-label={en ? 'Jump to a project' : '프로젝트 바로가기'} className="scroll-mt-24 rounded-2xl border p-5 sm:p-6" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold" style={{ color: 'var(--text)' }}>{en ? 'Jump to a project' : '프로젝트 바로가기'}</h2>
        <span className="text-xs" style={{ color: 'var(--text-faint)' }}>
          {en ? `${OSS_NAV_PROJECTS.length} projects · pick one to open its docs` : `${OSS_NAV_PROJECTS.length}개 프로젝트 · 누르면 바로 문서로 이동합니다`}
        </span>
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {OSS_PORTFOLIO_GROUPS.map((group) => (
          <div key={group.label} className="rounded-xl p-3" style={{ backgroundColor: 'var(--bg-subtle)', border: '1px solid var(--border-soft)' }}>
            <a href={`#${ossGroupAnchor(group.label)}`} className="block px-1 font-mono text-[10px] font-bold uppercase tracking-[0.14em] transition hover:text-[var(--accent)]" style={{ color: 'var(--text-faint)' }}>
              {group.label} ↓
            </a>
            <ul className="mt-2 space-y-1">
              {OSS_NAV_PROJECTS.filter((project) => project.group === group.label).map((project) => (
                <li key={project.slug}>
                  <Link href={ossProjectHref(project.slug, locale)} className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-sm font-medium transition hover:bg-[var(--surface-hi)] hover:text-[var(--accent)]" style={{ color: 'var(--text)', backgroundColor: 'var(--surface)' }}>
                    <span>{project.title}</span>
                    <span className="shrink-0 font-mono text-[10px]" style={{ color: 'var(--text-faint)' }}>{docsByProject.get(project.slug) ?? 0} docs</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </nav>
  );
}
