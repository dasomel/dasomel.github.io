'use client';

import { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChevronDown, Menu, X } from 'lucide-react';
import { OSS_NAV_PROJECTS, OSS_PORTFOLIO_GROUPS, ossGroupAnchor, ossHubHref, ossProjectFromPath, ossProjectHref, ossSectionLinks } from '@/lib/oss';

type Locale = 'ko' | 'en';

function useDisclosure() {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  const [lastPath, setLastPath] = useState(pathname);

  // Close whenever the route changes (a link inside the panel was followed).
  if (pathname !== lastPath) {
    setLastPath(pathname);
    if (open) setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return { open, setOpen, rootRef, pathname };
}

function ProjectGroups({ locale, current, columns }: { locale: Locale; current: string | null; columns: boolean }) {
  const hub = ossHubHref(locale);
  return (
    <div className={columns ? 'grid gap-x-6 gap-y-5 sm:grid-cols-2' : 'space-y-5'}>
      {OSS_PORTFOLIO_GROUPS.map((group) => (
        <div key={group.label}>
          <Link href={`${hub}#${ossGroupAnchor(group.label)}`} className="mb-1.5 block px-2.5 font-mono text-[10px] font-bold uppercase tracking-[0.14em] transition hover:text-[var(--accent)]" style={{ color: 'var(--text-faint)' }}>
            {group.label}
          </Link>
          <ul className="space-y-0.5">
            {OSS_NAV_PROJECTS.filter((project) => project.group === group.label).map((project) => {
              const active = project.slug === current;
              return (
                <li key={project.slug}>
                  <Link
                    href={ossProjectHref(project.slug, locale)}
                    aria-current={active ? 'page' : undefined}
                    className={`flex items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-sm transition ${active ? 'bg-[var(--accent-dim)] font-semibold' : 'hover:bg-[var(--surface-hi)]'}`}
                    style={{ color: active ? 'var(--accent)' : 'var(--text)' }}
                  >
                    <span>{project.title}</span>
                    {active && <span className="font-mono text-[10px] uppercase tracking-[0.1em]">{locale === 'en' ? 'here' : '현재'}</span>}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

/** Desktop dropdown that lists every OSS project, grouped by portfolio area. */
export function OssProjectMenu({ locale, variant = 'header' }: { locale: Locale; variant?: 'header' | 'chip' }) {
  const { open, setOpen, rootRef, pathname } = useDisclosure();
  const panelId = useId();
  const current = ossProjectFromPath(pathname);
  const en = locale === 'en';
  const currentTitle = current ? OSS_NAV_PROJECTS.find((project) => project.slug === current)?.title : null;

  const trigger =
    variant === 'chip'
      ? 'inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 font-mono text-[10px] font-semibold uppercase tracking-[0.1em] transition'
      : 'inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-sm transition hover:bg-[var(--surface-hi)]';
  const triggerStyle =
    variant === 'chip'
      ? { color: 'var(--accent)', border: '1px solid var(--accent)', backgroundColor: 'var(--surface)' }
      : { color: open || current ? 'var(--text)' : 'var(--text-muted)' };

  return (
    <div ref={rootRef} className="relative">
      <button type="button" aria-expanded={open} aria-controls={panelId} aria-haspopup="true" onClick={() => setOpen(!open)} className={trigger} style={triggerStyle}>
        {variant === 'header' && currentTitle ? currentTitle : en ? 'Projects' : '프로젝트'}
        <ChevronDown aria-hidden className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div
          id={panelId}
          className={`absolute z-50 mt-2 w-[min(92vw,540px)] rounded-2xl border p-4 shadow-xl ${variant === 'chip' ? 'right-0' : 'left-0'}`}
          style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
        >
          <div className="mb-3 flex items-center justify-between gap-3 border-b px-2.5 pb-3" style={{ borderColor: 'var(--border-soft)' }}>
            <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
              {en ? `${OSS_NAV_PROJECTS.length} open source projects` : `오픈소스 프로젝트 ${OSS_NAV_PROJECTS.length}개`}
            </span>
            <Link href={ossHubHref(locale)} className="text-xs font-semibold transition hover:underline" style={{ color: 'var(--accent)' }}>
              {en ? 'All projects overview →' : '전체 개요 보기 →'}
            </Link>
          </div>
          <ProjectGroups locale={locale} current={current} columns />
        </div>
      )}
    </div>
  );
}

/** Mobile-only menu button: section links plus the full project list. */
export function OssMobileMenu({ locale }: { locale: Locale }) {
  const { open, setOpen, rootRef, pathname } = useDisclosure();
  const panelId = useId();
  const current = ossProjectFromPath(pathname);
  const en = locale === 'en';

  return (
    <div ref={rootRef} className="md:hidden">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={open ? (en ? 'Close menu' : '메뉴 닫기') : en ? 'Open menu' : '메뉴 열기'}
        onClick={() => setOpen(!open)}
        className="grid h-9 w-9 place-items-center rounded-md border transition"
        style={{ color: 'var(--text)', borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
      >
        {open ? <X aria-hidden className="h-4 w-4" /> : <Menu aria-hidden className="h-4 w-4" />}
      </button>
      {open && (
        <div id={panelId} className="absolute inset-x-0 top-[60px] max-h-[calc(100dvh-60px)] overflow-y-auto border-b px-5 pb-8 pt-5 shadow-lg" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg)' }}>
          <nav aria-label={en ? 'OSS sections' : 'OSS 섹션'}>
            <div className="mb-2 px-2.5 font-mono text-[10px] font-bold uppercase tracking-[0.14em]" style={{ color: 'var(--text-faint)' }}>{en ? 'Sections' : '섹션'}</div>
            <div className="grid grid-cols-2 gap-1.5">
              {ossSectionLinks(locale).map((item) => (
                <Link key={item.key} href={item.href} className="rounded-lg border px-3 py-2.5 text-sm transition hover:bg-[var(--surface-hi)]" style={{ borderColor: 'var(--border)', color: 'var(--text)', backgroundColor: 'var(--surface)' }}>
                  {item.label}
                </Link>
              ))}
            </div>
          </nav>
          <nav aria-label={en ? 'OSS projects' : 'OSS 프로젝트'} className="mt-6">
            <div className="mb-3 px-2.5 font-mono text-[10px] font-bold uppercase tracking-[0.14em]" style={{ color: 'var(--accent)' }}>{en ? 'Projects' : '프로젝트'}</div>
            <ProjectGroups locale={locale} current={current} columns={false} />
          </nav>
        </div>
      )}
    </div>
  );
}
