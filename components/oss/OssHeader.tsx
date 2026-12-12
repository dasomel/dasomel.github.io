'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { OssMobileMenu, OssProjectMenu } from '@/components/oss/OssProjectMenu';
import { OSS_NAV_PROJECTS, ossProjectFromPath } from '@/lib/oss';

export default function OssHeader() {
  const pathname = usePathname();
  const english = pathname === '/oss/en' || pathname.startsWith('/oss/en/');
  const locale = english ? 'en' : 'ko';
  const home = english ? '/oss/en/' : '/oss/';
  const switchTo = english
    ? pathname.replace(/^\/oss\/en/, '/oss') || '/oss/'
    : pathname.startsWith('/oss/')
      ? `/oss/en${pathname.slice('/oss'.length)}`
      : '/oss/en/';
  const currentProject = ossProjectFromPath(pathname);
  const repository = (currentProject && OSS_NAV_PROJECTS.find((project) => project.slug === currentProject)?.github) || 'https://github.com/dasomel/openforge';
  const onHub = pathname === home || pathname === home.slice(0, -1);

  return (
    <header className="sticky top-0 z-50 border-b" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--header-bg)', backdropFilter: 'blur(14px) saturate(160%)' }}>
      <div className="mx-auto flex h-[60px] max-w-[1440px] items-center justify-between gap-3 px-5 sm:px-7">
        <div className="flex min-w-0 items-center gap-5 lg:gap-7">
          <Link href={home} className="flex shrink-0 items-center gap-2.5 font-semibold tracking-tight" style={{ color: 'var(--text)' }}>
            <span className="grid h-7 w-7 place-items-center rounded-md font-mono text-[9px] font-bold tracking-tight" style={{ backgroundColor: 'var(--surface-hi)', color: 'var(--accent)', border: '1px solid var(--border)' }}>OSS</span>
            <span className="hidden sm:inline">Engineering Docs</span>
          </Link>
          <nav aria-label={english ? 'OSS main navigation' : 'OSS 주 메뉴'} className="hidden items-center gap-1 text-sm md:flex">
            <Link href={home} aria-current={onHub ? 'page' : undefined} className="rounded-md px-3 py-2 transition hover:bg-[var(--surface-hi)]" style={{ color: onHub ? 'var(--text)' : 'var(--text-muted)', fontWeight: onHub ? 600 : undefined }}>
              {english ? 'Overview' : '개요'}
            </Link>
            <OssProjectMenu locale={locale} />
            <Link href={`/${locale}/oss/dashboard/`} className="rounded-md px-3 py-2 transition hover:bg-[var(--surface-hi)]" style={{ color: 'var(--text-muted)' }}>
              {english ? 'Dashboard' : '대시보드'}
            </Link>
            <Link href={`/${locale}/oss/why/`} className="rounded-md px-3 py-2 font-medium transition hover:bg-[var(--surface-hi)]" style={{ color: 'var(--accent)' }}>
              {english ? 'Why OSS?' : '왜 OSS인가?'}
            </Link>
          </nav>
        </div>
        <nav aria-label={english ? 'Site utilities' : '사이트 도구'} className="flex shrink-0 items-center gap-2 text-sm">
          <ThemeToggle />
          <Link href={switchTo} aria-label={english ? '한국어로 보기' : 'View in English'} className="rounded-md border px-2.5 py-1.5 font-mono text-[11px] font-semibold tracking-wide transition" style={{ color: 'var(--text-muted)', borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}>
            {english ? 'KO' : 'EN'}
          </Link>
          <a href={repository} target="_blank" rel="noreferrer" className="hidden rounded-md px-3 py-2 transition hover:bg-[var(--surface-hi)] lg:block" style={{ color: 'var(--text-muted)' }}>GitHub ↗</a>
          <Link href="/" className="hidden rounded-md px-3 py-2 transition hover:bg-[var(--surface-hi)] lg:block" style={{ color: 'var(--text-faint)' }}>cne.io.kr</Link>
          <OssMobileMenu locale={locale} />
        </nav>
      </div>
    </header>
  );
}
