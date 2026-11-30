'use client';
import { usePublishedContent } from './programmes/published-content';

import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { stats, testimonials } from '@/config/community';

export function Arrival() {
  const element = useRef<HTMLDivElement>(null);
  useEffect(() => {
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

export function Testimonials() {
  const published = usePublishedContent();
  const verified = published ? published.testimonials.map(t => ({name:t.author_name,quote:t.quote})) : testimonials.filter(x => x.verified && x.quote);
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
        {verified[index % verified.length].quote}
        <cite>{verified[index % verified.length].name}</cite>
      </blockquote>
      {verified.length > 1 && <div className="scene-tools">
        <button type="button" aria-label="Previous testimonial" onClick={() => change(-1)}>
          <ChevronLeft />
        </button>
        <button type="button" aria-label="Next testimonial" onClick={() => change(1)}>
          <ChevronRight />
        </button>
      </div>}
    </div>
  </section>;
}

export function StudioStatistics() {
  const content = usePublishedContent();
  const items = content?.statistics ?? stats.filter(item => item.verified).map(item => ({label:item.name,value:item.value}));
  if (!items.length) return null;
  return <section className="wrap section" aria-label="Studio figures">{items.map(item=><p key={item.label}>{item.value} {item.label}</p>)}</section>;
}
