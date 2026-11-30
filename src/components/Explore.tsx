'use client';
import { usePublishedContent } from './programmes/published-content';

import { useEffect, useRef, useState } from 'react';
import { Search, Plus, ChevronLeft, ChevronRight, X } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { filters, projects } from '@/config/projects';
import { faq, services, studio } from '@/config/site';
import { archiveCategories, archiveSlots } from '@/config/community';
import { media } from '@/lib/media';
import { ProjectCard, Label, Mark } from './Studio';
function Chips({
  items,
  value,
  onChange
}: {
  items: string[];
  value: string;
  onChange: (s: string) => void;
}) {
  return <div className="chips">{items.map(item => <button key={item} aria-pressed={value === item} onClick={() => onChange(item)}>{item}</button>)}</div>;
}
export function WorkGrid({
  compact = false
}: {
  compact?: boolean;
}) {
  const [filter, setFilter] = useState('All');
  useEffect(() => {
    const update = () => {
      const f = new URLSearchParams(location.search).get('filter');
      setFilter(f && filters.includes(f) ? f : 'All');
    };
    update();
    addEventListener('popstate', update);
    return () => removeEventListener('popstate', update);
  }, []);
  const list = projects.filter(p => filter === 'All' || p.categories.includes(filter) || filter === 'Concept Projects' && p.concept);
  function choose(f: string) {
    setFilter(f);
    if (!compact) {
      const u = new URL(location.href);
      if (f === 'All') u.searchParams.delete('filter');else u.searchParams.set('filter', f);
      history.replaceState(null, '', u);
    }
  }
  return <div>
    <Chips items={filters} value={filter} onChange={choose} />
    {list.length ? <div className="project-grid" aria-live="polite">{list.map(p => <ProjectCard key={p.slug} p={p} />)}</div> :
      <p className="archive-empty" aria-live="polite">No projects match this filter yet.</p>}
  </div>;
}
export function FAQ() {
  const [query, setQuery] = useState('');
  const content = usePublishedContent();
  const custom = (content?.faqs ?? []).map(f => [f.category, f.question, f.answer]);
  const questions = new Set(custom.map(f => f[1].trim().toLowerCase()));
  const list = [...custom, ...faq.filter(f => !questions.has(f[1].trim().toLowerCase()))].filter(v => v.join(' ').toLowerCase().includes(query.toLowerCase()));
  return <section className="paper section">
    <div className="wrap split">
      <div>
        <Label>FAQ</Label>
        <h2>Good questions.</h2>
        <label className="search">
          <Search size={17} />
          <input aria-label="Search frequently asked questions" placeholder="Search questions" value={query} onChange={e => setQuery(e.target.value)} />
        </label>
      </div>
      <div className="accordions">{list.map(([c, q, a]) => <details key={q}>
          <summary>
            {q}
            <Plus size={16} />
          </summary>
          <small>{c}</small>
          <p>{a}</p>
        </details>)}{!list.length && <p>No matching questions. Try “project” or “design”.</p>}</div>
    </div>
  </section>;
}
export function Identity() {
  const [surface, setSurface] = useState('Poster');
  return <section className="section paper identity">
    <div className="wrap split">
      <div>
        <Label>Media &amp; visual systems</Label>
        <h2>One identity.<br />Many surfaces.</h2>
        <p className="lede">Media carries the message. Visual design gives it a recognisable identity. Systems bring it to the screens people use.</p>
        <p className="identity-positioning">{studio.positioning}</p>
        <Chips items={['Poster', 'Website', 'App', 'Dashboard']} value={surface} onChange={setSurface} />
      </div>
      <div className={'identity-display identity-' + surface.toLowerCase()}>
        <div className="demo-body">
          <div className="demo-bar">
            <Mark />
            <span className="mono">PIXELMINT</span>
          </div>
          <div className="demo-content">
            <strong>Make<br />your mark.</strong>
            <div className="demo-blocks">
              <i />
              <i />
              <i />
            </div>
          </div>
          {surface === 'Dashboard' && <div className="demo-chart">{[71, 48, 83, 63, 92, 52, 68].map((v, i) => <i key={i} style={{
              height: v + '%'
            }} />)}</div>}
        </div>
        <span className="demo-caption mono">{surface} study</span>
      </div>
    </div>
  </section>;
}
export function Compare() {
  const [sel, setSel] = useState(0),
    s = services[sel];
  return <div className="compare">
    <Label>Compare services</Label>
    <h2>Find your fit.</h2>
    <Chips items={services.map(v => v.short)} value={s.short} onChange={n => setSel(services.findIndex(x => x.short === n))} />
    <div className="compare-details">
      <div>
        <small>Suitable for</small>
        <p>{s.for}</p>
      </div>
      <div>
        <small>Typical output</small>
        <p>{s.out}</p>
      </div>
    </div>
    <Link href={'/contact?service=' + encodeURIComponent(s.short)} className="line-link">Discuss {s.short.toLowerCase()} <Plus size={15} /></Link>
  </div>;
}
export type GalleryItem = {
  title: string;
  category: string;
  image: string;
  alt?: string;
  credit?: string;
};
export function Gallery({
  entries,
  categories = archiveCategories
}: {
  entries?: GalleryItem[];
  categories?: string[];
}) {
  const all = entries ?? archiveSlots.filter(s => media.includes(s.file) && s.title && s.alt).map(s => ({
    title: s.title,
    category: s.category,
    alt: s.alt,
    image: '/' + s.file
  }));
  const [cat, setCat] = useState('All'),
    [slide, setSlide] = useState<number | null>(null),
    dialog = useRef<HTMLDialogElement>(null),
    touch = useRef(0);
  const list = all.filter(x => cat === 'All' || x.category === cat);
  const current = slide == null ? null : list[slide];
  useEffect(() => {
    if (slide === null) return;
    const d = dialog.current;
    if (d && !d.open) d.showModal();
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = '';
    };
  }, [slide]);
  const close = () => {
    dialog.current?.close();
    setSlide(null);
  };
  const next = (n: number) => {
    if (list.length) setSlide(((slide ?? 0) + n + list.length) % list.length);
  };
  return <>
    <Chips items={['All', ...categories]} value={cat} onChange={setCat} />
    {list.length ? <div className="gallery-grid">{list.map((x, i) => <button key={x.image} onClick={() => setSlide(i)}>
        <Image src={x.image} width={720} height={540} alt={x.alt || x.title} />
        <b>{x.title}</b>
      </button>)}</div> : <div className="archive-empty">
      <div className="empty-window" aria-hidden="true">
        <i />
        <i />
      </div>
      <p aria-live="polite">{cat === 'All' ? entries ? 'The gallery opens with the first approved entries.' : 'The studio is preparing the first archive selection.' : 'No published pieces in ' + cat.toLowerCase() + ' yet.'}</p>
    </div>}
    <dialog ref={dialog} aria-label="Artwork viewer" onCancel={close} onClose={() => setSlide(null)} onKeyDown={e => {
      if (e.key === 'ArrowRight') next(1);
      if (e.key === 'ArrowLeft') next(-1);
    }} onTouchStart={e => {
      touch.current = e.touches[0].clientX;
    }} onTouchEnd={e => {
      const dx = e.changedTouches[0].clientX - touch.current;
      if (Math.abs(dx) > 50) next(dx < 0 ? 1 : -1);
    }}>{current && <>
        <button className="close" aria-label="Close artwork" onClick={close}>
          <X />
        </button>
        <Image width={1200} height={900} src={current.image} alt={current.alt || current.title} />
        <div className="viewer-bar">
          <button aria-label="Previous artwork" onClick={() => next(-1)}>
            <ChevronLeft />
          </button>
          <span>{current.title} · {current.category}</span>
          <button aria-label="Next artwork" onClick={() => next(1)}>
            <ChevronRight />
          </button>
        </div>
      </>}</dialog>
  </>;
}
