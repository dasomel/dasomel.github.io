'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { Doc, Project } from '@/lib/types';
import OssTableOfContents from '@/components/oss/OssTableOfContents';
import { OSS_NAV_PROJECTS, ossGroupAnchor, ossHubHref, ossProjectHref } from '@/lib/oss';

function sectionName(slug: string) {
  const parts = slug.split('/');
  return parts.length > 1 ? parts[1].replace(/-/g, ' ') : 'overview';
}

export default function OssProjectShell({ project, docs, locale, children }: { project: Project; docs: Doc[]; locale: 'ko' | 'en'; children: React.ReactNode }) {
  const pathname = usePathname();
  const base = locale === 'en' ? `/oss/en/${project.slug}` : `/oss/${project.slug}`;
  const overview = docs.find((d) => d.slug === `${project.slug}/overview`);
  const isOverviewActive = pathname === base || pathname === `${base}/` || pathname === `${base}/overview` || pathname === `${base}/overview/`;
  const sections = docs.reduce<Record<string, Doc[]>>((acc, doc) => {
    const key = sectionName(doc.slug);
    if (key === 'overview') return acc;
    (acc[key] ??= []).push(doc);
    return acc;
  }, {});

  const hub = ossHubHref(locale);
  const navProject = OSS_NAV_PROJECTS.find((item) => item.slug === project.slug);
  const pageHref = (page: Doc) => `${base}/${page.slug.split('/').slice(1).join('/')}/`;
  const ordered: { href: string; title: string }[] = [
    { href: `${base}/`, title: locale === 'en' ? 'Overview' : '개요' },
    ...Object.values(sections).flat().map((page) => ({ href: pageHref(page), title: page.title })),
  ];
  const normalized = pathname.endsWith('/') ? pathname : `${pathname}/`;
  const currentIndex = isOverviewActive ? 0 : ordered.findIndex((item) => item.href === normalized);
  const currentDoc = currentIndex > 0 ? ordered[currentIndex] : null;
  const previous = currentIndex > 0 ? ordered[currentIndex - 1] : null;
  const next = currentIndex >= 0 && currentIndex < ordered.length - 1 ? ordered[currentIndex + 1] : null;
  const otherProjects = OSS_NAV_PROJECTS.filter((item) => item.slug !== project.slug);

  const navigation = (
    <nav className="space-y-6" aria-label={locale === 'en' ? 'Documentation' : '문서'}>
      {overview && (
        <Link
          href={`${base}/`}
          aria-current={isOverviewActive ? 'page' : undefined}
          className={`group flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition ${isOverviewActive ? 'bg-[var(--accent-dim)] font-semibold' : 'hover:bg-[var(--surface-hi)] hover:text-[var(--text)]'}`}
          style={{ color: isOverviewActive ? 'var(--accent)' : 'var(--text)' }}
        >
          <span className="h-1.5 w-1.5 rounded-full ring-2" style={{ backgroundColor: 'var(--accent)', boxShadow: '0 0 0 2px var(--accent-dim)' }} />
          {locale === 'en' ? 'Overview' : '개요'}
        </Link>
      )}
      {Object.entries(sections).map(([section, pages]) => (
        <div key={section}>
          <div className="mb-1.5 px-3 text-[11px] font-mono font-bold uppercase tracking-[0.14em]" style={{ color: 'var(--text-faint)' }}>
            {section}
          </div>
          <div className="space-y-0.5">
            {pages.map((page) => {
              const href = pageHref(page);
              const isActive = normalized === href;
              return (
                <Link
                  key={page.slug}
                  href={href}
                  aria-current={isActive ? 'page' : undefined}
                  className={`block rounded-lg px-3 py-1.5 text-sm transition ${isActive ? 'bg-[var(--accent-dim)] font-semibold' : 'hover:bg-[var(--surface-hi)] hover:text-[var(--text)]'}`}
                  style={{
                    color: isActive ? 'var(--accent)' : 'var(--text-muted)',
                    borderLeft: isActive ? '2px solid var(--accent)' : '2px solid transparent',
                  }}
                >
                  {page.title}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );

  const projectSwitcher = (
    <div className="mt-8 border-t pt-6" style={{ borderColor: 'var(--border-soft)' }}>
      <div className="mb-1.5 px-3 font-mono text-[11px] font-bold uppercase tracking-[0.14em]" style={{ color: 'var(--text-faint)' }}>
        {locale === 'en' ? 'Other projects' : '다른 프로젝트'}
      </div>
      <ul className="space-y-0.5">
        {otherProjects.map((item) => (
          <li key={item.slug}>
            <Link href={ossProjectHref(item.slug, locale)} className="block rounded-lg px-3 py-1.5 text-sm transition hover:bg-[var(--surface-hi)] hover:text-[var(--text)]" style={{ color: 'var(--text-muted)' }}>
              {item.title}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );

  return (
    <div className="w-full" style={{ backgroundColor: 'var(--bg)' }}>
      <div className="mx-auto grid max-w-[1440px] grid-cols-1 lg:grid-cols-[250px_minmax(0,1fr)_220px]">
        <aside className="hidden lg:block lg:min-h-[calc(100vh-60px)]" style={{ borderRight: '1px solid var(--border)' }}>
          <div className="sticky top-[60px] max-h-[calc(100vh-60px)] overflow-y-auto px-4 py-8">
            <Link href={hub} className="mb-6 inline-flex items-center gap-1.5 px-2.5 text-xs font-semibold transition hover:text-[var(--accent)]" style={{ color: 'var(--text-muted)' }}>
              ← {locale === 'en' ? 'All OSS projects' : 'OSS 프로젝트 전체'}
            </Link>
            {navigation}
            {projectSwitcher}
          </div>
        </aside>

        <div className="min-w-0 px-6 py-8 sm:px-10 lg:px-14 lg:py-14" style={{ color: 'var(--text)' }}>
          <details className="mb-8 rounded-xl border p-4 lg:hidden" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}>
            <summary className="cursor-pointer text-sm font-semibold" style={{ color: 'var(--text)' }}>
              {locale === 'en' ? `${project.title} docs · ${docs.length} pages` : `${project.title} 문서 목차 · ${docs.length}개`}
            </summary>
            <div className="mt-4 border-t pt-4" style={{ borderColor: 'var(--border-soft)' }}>
              <Link href={hub} className="mb-4 inline-flex items-center gap-1.5 px-2.5 text-xs font-semibold transition hover:text-[var(--accent)]" style={{ color: 'var(--text-muted)' }}>
                ← {locale === 'en' ? 'All OSS projects' : 'OSS 프로젝트 전체'}
              </Link>
              {navigation}
            </div>
          </details>
          <nav aria-label={locale === 'en' ? 'Breadcrumb' : '현재 위치'} className="mb-6 text-xs" style={{ color: 'var(--text-faint)' }}>
            <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
              <li><Link href={hub} className="transition hover:text-[var(--accent)]">OSS</Link></li>
              {navProject && <li className="flex items-center gap-1.5"><span aria-hidden>/</span><Link href={`${hub}#${ossGroupAnchor(navProject.group)}`} className="transition hover:text-[var(--accent)]">{navProject.group}</Link></li>}
              <li className="flex items-center gap-1.5"><span aria-hidden>/</span>{currentDoc ? <Link href={`${base}/`} className="transition hover:text-[var(--accent)]">{project.title}</Link> : <span aria-current="page" style={{ color: 'var(--text-muted)' }}>{project.title}</span>}</li>
              {currentDoc && <li className="flex items-center gap-1.5"><span aria-hidden>/</span><span aria-current="page" style={{ color: 'var(--text-muted)' }}>{currentDoc.title}</span></li>}
            </ol>
          </nav>
          {children}
          {(previous || next) && (
            <nav aria-label={locale === 'en' ? 'Previous and next page' : '이전·다음 문서'} className="mt-14 grid gap-3 border-t pt-8 sm:grid-cols-2" style={{ borderColor: 'var(--border-soft)' }}>
              {previous ? (
                <Link href={previous.href} className="group rounded-xl border px-4 py-3 transition hover:border-[var(--accent)]" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}>
                  <span className="block font-mono text-[10px] uppercase tracking-[0.12em]" style={{ color: 'var(--text-faint)' }}>← {locale === 'en' ? 'Previous' : '이전'}</span>
                  <span className="mt-1 block text-sm font-semibold" style={{ color: 'var(--text)' }}>{previous.title}</span>
                </Link>
              ) : <span className="hidden sm:block" />}
              {next && (
                <Link href={next.href} className="group rounded-xl border px-4 py-3 text-right transition hover:border-[var(--accent)]" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}>
                  <span className="block font-mono text-[10px] uppercase tracking-[0.12em]" style={{ color: 'var(--text-faint)' }}>{locale === 'en' ? 'Next' : '다음'} →</span>
                  <span className="mt-1 block text-sm font-semibold" style={{ color: 'var(--text)' }}>{next.title}</span>
                </Link>
              )}
            </nav>
          )}
        </div>

        <OssTableOfContents title={locale === 'en' ? 'On this page' : '이 페이지의 내용'} />
      </div>
    </div>
  );
}
