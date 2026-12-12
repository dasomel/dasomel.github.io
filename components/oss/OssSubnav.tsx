import Link from 'next/link';
import { ossSectionLinks, type OssSectionKey } from '@/lib/oss';
import { OssProjectMenu } from '@/components/oss/OssProjectMenu';

type Props = { locale: 'ko' | 'en'; active?: OssSectionKey };

export function OssSubnav({ locale, active }: Props) {
  const en = locale === 'en';
  const items = ossSectionLinks(locale);

  return (
    <nav aria-label={en ? 'OSS section navigation' : 'OSS 섹션 탐색'} className="relative z-40 border-y" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-hi)' }}>
      <div className="mx-auto flex max-w-[1180px] items-center gap-2 px-5 py-3 sm:px-8">
        <div className="flex min-w-0 flex-1 gap-2 overflow-x-auto [scrollbar-width:none]">
          {items.map((item) => {
            const selected = active === item.key;
            return (
              <Link key={item.key} href={item.href} aria-current={selected ? 'page' : undefined} className="shrink-0 rounded-full px-3.5 py-2 font-mono text-[10px] font-semibold uppercase tracking-[0.1em] transition" style={{ color: selected ? 'var(--accent)' : 'var(--text-muted)', border: `1px solid ${selected ? 'var(--accent)' : 'var(--border)'}`, backgroundColor: selected ? 'var(--accent-dim)' : 'var(--surface)' }}>
                {item.label}
              </Link>
            );
          })}
        </div>
        <OssProjectMenu locale={locale} variant="chip" />
      </div>
    </nav>
  );
}
