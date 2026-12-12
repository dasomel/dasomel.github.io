'use client';

import { useEffect, useState } from 'react';
import { ArrowUp } from 'lucide-react';
import { usePathname } from 'next/navigation';

/** Floating "back to top" button for the long OSS hub and documentation pages. */
export function OssBackToTop() {
  const [visible, setVisible] = useState(false);
  const english = usePathname().startsWith('/oss/en');

  useEffect(() => {
    const onScroll = () => setVisible(window.scrollY > 900);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  if (!visible) return null;
  return (
    <button
      type="button"
      onClick={() => window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })}
      aria-label={english ? 'Back to top' : '맨 위로'}
      className="fixed bottom-5 right-5 z-40 grid h-11 w-11 place-items-center rounded-full border shadow-lg transition hover:-translate-y-0.5"
      style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)', color: 'var(--accent)' }}
    >
      <ArrowUp aria-hidden className="h-4 w-4" />
    </button>
  );
}
