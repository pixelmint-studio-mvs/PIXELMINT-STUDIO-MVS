'use client';

import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { archiveSlots, testimonials } from '@/config/community';
import { media } from '@/lib/media';
export function Arrival() {
  const element = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (location.pathname === '/' && location.hash === '#team') {
      location.replace('/about/#team');
      return;
    }
    try {
      if (sessionStorage.getItem('pm-arrived') || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      sessionStorage.setItem('pm-arrived', '1');
    } catch {
      return;
    }
    const el = element.current;
    if (!el) return;
    const animation = el.animate([{
      opacity: 0,
      transform: 'scaleX(0)'
    }, {
      opacity: 1,
      offset: .13
    }, {
      opacity: 1,
      transform: 'scaleX(1)',
      offset: .78
    }, {
      opacity: 0,
      transform: 'scaleX(1)'
    }], {
      duration: 650,
      easing: 'ease-out'
    });
    return () => animation.cancel();
  }, []);
  return <div ref={element} className="arrival" aria-hidden="true" />;
}
export function ArchiveStrip() {
  const items = archiveSlots.filter(slot => media.includes(slot.file) && slot.title && slot.alt);
  const row = useRef<HTMLDivElement>(null);
  if (!items.length) return <div className="archive-frames" aria-hidden="true">
    <i />
    <i />
    <i />
  </div>;
  return <div>
    <div className="filmstrip" ref={row} tabIndex={0} aria-label="Design archive previews">{items.map(item => <Link href="/showcase" key={item.file}>
        <Image src={'/' + item.file} width={330} height={300} alt={item.alt} />
        <span>{item.title}</span>
      </Link>)}</div>
    <div className="scene-tools strip-controls">
      <button aria-label="Previous archive pieces" onClick={() => row.current?.scrollBy({
        left: -280
      })}>
        <ChevronLeft />
      </button>
      <button aria-label="Next archive pieces" onClick={() => row.current?.scrollBy({
        left: 280
      })}>
        <ChevronRight />
      </button>
    </div>
  </div>;
}
export function Testimonials() {
  const verified = testimonials.filter(x => x.verified && x.quote);
  const [index, setIndex] = useState(0),
    touch = useRef(0);
  if (!verified.length) return null;
  const change = (by: number) => setIndex(v => (v + by + verified.length) % verified.length);
  return <section className="section paper" aria-label="Client testimonials">
    <div className="wrap" onTouchStart={e => {
      touch.current = e.touches[0].clientX;
    }} onTouchEnd={e => {
      const d = e.changedTouches[0].clientX - touch.current;
      if (Math.abs(d) > 50) change(d < 0 ? 1 : -1);
    }}>
      <h2>Client words.</h2>
      <blockquote aria-live="polite">
        {verified[index].quote}
        <cite>{verified[index].name}</cite>
      </blockquote>
      {verified.length > 1 && <div className="scene-tools">
        <button aria-label="Previous testimonial" onClick={() => change(-1)}>
          <ChevronLeft />
        </button>
        <button aria-label="Next testimonial" onClick={() => change(1)}>
          <ChevronRight />
        </button>
      </div>}
    </div>
  </section>;
}
