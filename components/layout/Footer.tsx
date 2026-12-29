import Link from 'next/link';
import { Rss } from 'lucide-react';
import { Github, Linkedin } from '@/components/icons/brand';

export default function Footer({ locale }: { locale: 'ko' | 'en' }) {
  const year = new Date().getFullYear();
  const base = locale === 'en' ? '/en' : '/ko';
  const rss = locale === 'en' ? '/rss-en.xml' : '/rss.xml';
  return <footer className="mt-auto border-t" style={{borderColor:'var(--border)',backgroundColor:'var(--surface)'}}>
    <div className="mx-auto grid max-w-[1440px] gap-8 px-5 py-10 sm:px-8 md:grid-cols-[1fr_auto] md:items-end lg:px-16">
      <div><div className="font-mono text-[10px] uppercase tracking-[0.16em]" style={{color:'var(--accent)'}}>DASOMEL / OPEN ENGINEERING LAB</div><p className="mt-2 max-w-xl text-sm leading-6" style={{color:'var(--text-muted)'}}>{locale==='en'?'Build real systems. Verify the seams. Publish what survives.':'실제 시스템을 만들고, 경계를 검증하고, 살아남은 것을 공개합니다.'}</p><p className="mt-3 font-mono text-[10px]" style={{color:'var(--text-faint)'}}>© {year} dasomel · BUILD → VERIFY → LEARN → SHARE</p></div>
      <div className="flex flex-wrap items-center gap-2"><Link href={`${base}/projects`} className="rounded-lg border px-3 py-2 font-mono text-[10px] transition-colors hover:bg-[var(--surface-hi)]" style={{color:'var(--text-muted)',borderColor:'var(--border)'}}>WORK</Link><Link href={`${base}/knowledge`} className="rounded-lg border px-3 py-2 font-mono text-[10px] transition-colors hover:bg-[var(--surface-hi)]" style={{color:'var(--text-muted)',borderColor:'var(--border)'}}>KNOWLEDGE</Link><Link href={`${base}/oss/story`} className="rounded-lg border px-3 py-2 font-mono text-[10px] transition-colors hover:bg-[var(--surface-hi)]" style={{color:'var(--text-muted)',borderColor:'var(--border)'}}>STORY</Link><a href="https://github.com/dasomel" target="_blank" rel="noopener noreferrer" className="rounded-lg border p-2 transition-colors hover:bg-[var(--surface-hi)]" aria-label="GitHub" style={{color:'var(--text-faint)',borderColor:'var(--border)'}}><Github className="h-4 w-4"/></a><a href="https://www.linkedin.com/in/ba909924" target="_blank" rel="noopener noreferrer" className="rounded-lg border p-2 transition-colors hover:bg-[var(--surface-hi)]" aria-label="LinkedIn" style={{color:'var(--text-faint)',borderColor:'var(--border)'}}><Linkedin className="h-4 w-4"/></a><a href={rss} className="rounded-lg border p-2 transition-colors hover:bg-[var(--surface-hi)]" aria-label="RSS" style={{color:'var(--text-faint)',borderColor:'var(--border)'}}><Rss className="h-4 w-4"/></a></div>
    </div>
  </footer>;
}
