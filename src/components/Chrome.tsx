'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Menu, X, Plus, ChevronUp } from 'lucide-react';
import Link from 'next/link';
import Image from 'next/image';
import { nav, studio } from '@/config/site';
export function Wordmark() {
  return <Link className="brand" href="/" aria-label="PixelMint Studio MVS home">
    <Image src="/brand/pms-logo-header.webp" width={42} height={42} alt="" priority />
    <span>PixelMint<span className="word-sub">STUDIO MVS</span></span>
  </Link>;
}
export function Header() {
  const path = usePathname(),
    [open, setOpen] = useState(false),
    toggle = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const measure = () => {
      document.documentElement.style.setProperty('--read', String(scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight)));
    };
    measure();
    addEventListener('scroll', measure, {
      passive: true
    });
    return () => removeEventListener('scroll', measure);
  }, [path]);
  useEffect(() => {
    if (!open) return;
    const close = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        toggle.current?.focus();
      }
    };
    const mq = matchMedia('(min-width: 901px)');
    const onWidth = () => {
      if (mq.matches) setOpen(false);
    };
    document.body.classList.add('menu-is-open');
    document.addEventListener('keydown', close);
    mq.addEventListener('change', onWidth);
    return () => {
      document.body.classList.remove('menu-is-open');
      document.removeEventListener('keydown', close);
      mq.removeEventListener('change', onWidth);
    };
  }, [open]);
  return <header className="masthead" data-home={path === '/' ? true : undefined}>
    <div className="wrap navrow">
      <div onClick={() => setOpen(false)}>
        <Wordmark />
      </div>
      <nav id="menu" aria-label="Main" className={'navlinks ' + (open ? 'open' : '')}>
        {nav.map(([name, href]) => {
          const isCurrent = href === '/' ? path === '/' : path?.startsWith(href);
          return <Link key={href} href={href} aria-current={isCurrent ? 'page' : undefined} onClick={() => setOpen(false)}>{name}</Link>;
        })}
        <Link className="button primary mobile-cta" onClick={() => setOpen(false)} href="/contact">Start a project <Plus size={16} /></Link>
      </nav>
      <Link className="button primary header-cta" href="/contact">Start a project <Plus size={16} /></Link>
      <button ref={toggle} className="menu-toggle" aria-expanded={open} aria-controls="menu" aria-label={open ? 'Close navigation' : 'Open navigation'} onClick={() => setOpen(!open)}>{open ? <X /> : <Menu />}</button>
    </div>
    <div className="read-progress" />
  </header>;
}
export function Footer() {
  return <footer>
    <div className="wrap">
      <div className="foot-grid">
        <div>
          <Wordmark />
          <p>A creative and digital studio for visual identities, websites, apps and connected products.</p>
        </div>
        <div>
          <h3>Studio</h3>
          {nav.slice(0, 5).map(([x, h]) => <Link key={x} href={h}>{x}</Link>)}
          <Link href="/contact">Contact</Link>
        </div>
        <div>
          <h3>Community</h3>
          <Link href="/society">PixelMint Society</Link>
          <Link href="/society/verify">Verify certificate</Link>
          <Link href="/arena">PixelMint Creative Arena</Link>
          <Link href="/work/archidraft">ARCHI DRAFT Platform</Link>
        </div>
        <div>
          <h3>Contact</h3>
          <a href={'mailto:' + studio.email}>{studio.email}</a>
          <a href={studio.whatsapp} target="_blank" rel="noreferrer">WhatsApp</a>
          <a href={studio.linkedin} target="_blank" rel="noreferrer">LinkedIn</a>
        </div>
      </div>
      <div className="foot-word" aria-hidden="true">PIXELMINT</div>
      <div className="foot-base">
        <span>© {new Date().getFullYear()} PixelMint Studio MVS</span>
        <Link href="/privacy">Privacy</Link>
        <Link href="/terms">Terms</Link>
        <a href="#top" className="toplink">Back to top <ChevronUp size={16} /></a>
      </div>
    </div>
  </footer>;
}
