'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Box, Play, X, Plus, Minus, Aperture, Film } from 'lucide-react';
import { team } from '@/config/site';
import { media } from '@/lib/media';
import dynamic from 'next/dynamic';
const Specimen = dynamic(() => import('./Specimen').then(module => module.Specimen), {
  loading: () => <p className="film-description" role="status">Loading the 3D leaf…</p>
});

function Modal({ title, children, close }: { title: string; children: ReactNode; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const opener = document.activeElement;
    const overflow = document.body.style.overflow;
    dialog.showModal();
    document.body.style.overflow = 'hidden';
    return () => {
      dialog.close();
      document.body.style.overflow = overflow;
      if (opener instanceof HTMLElement) opener.focus({ preventScroll: true });
    };
  }, []);
  return <dialog className="edition-dialog" aria-label={title} ref={ref} onCancel={close}
    onClick={event => { if (event.target === ref.current) close(); }}>
    <div className="dialog-shell">
      <div className="dialog-bar"><strong>{title}</strong><button type="button" onClick={close} aria-label="Close viewer"><X size={21} /></button></div>
      {children}
    </div>
  </dialog>;
}

export function LeafHero() {
  const [open, setOpen] = useState(false);
  const art = useRef<HTMLDivElement>(null);
  const [mx, my] = ['--mx', '--my'];
  return <section className="edition-hero" aria-labelledby="hero-title"
    onPointerMove={e => {
      if (e.pointerType !== 'mouse' || !art.current || !matchMedia('(prefers-reduced-motion: no-preference)').matches) return;
      const b = e.currentTarget.getBoundingClientRect();
      art.current.style.setProperty(mx, ((e.clientX - b.left) / b.width * 12 - 6).toFixed(1) + 'px');
      art.current.style.setProperty(my, ((e.clientY - b.top) / b.height * 9 - 4.5).toFixed(1) + 'px');
    }}
    onPointerLeave={() => { art.current?.style.removeProperty(mx); art.current?.style.removeProperty(my); }}>
    <div className="botanical-scene" ref={art}>
      <picture><source media="(max-width: 720px)" srcSet="/editorial/leaf-hero-small.webp" />
        <Image src="/editorial/leaf-hero.webp" width={1672} height={941} loading="eager" fetchPriority="high" alt="An emerald mint leaf suspended in black space, with sculpted silver veins and glass pixels." />
      </picture>
    </div>
    <div className="wrap edition-hero-inner">
      <div className="edition-hero-copy">
        <span className="edition-kicker"><i className="edition-mark" aria-hidden="true" /> PixelMint Studio MVS</span>
        <h1 id="hero-title">Ideas take <br /><em>shape.</em></h1>
        <p>Media, visuals, and digital products made to work together. We design identities, build websites, and bring new products to life.</p>
        <div className="edition-actions">
          <a className="edition-button mint" href="#selected-work">Explore our work</a>
          <Link className="edition-button glass" href="/contact">Start a project</Link>
        </div>
      </div>
      <button className="specimen-launch" type="button" onClick={() => setOpen(true)} aria-haspopup="dialog">
        <span className="orbit-icon"><Box size={20} /></span><span><small>Interactive object</small>Explore the leaf in 3D</span>
      </button>
    </div>
    {open && <Modal title="The PixelMint leaf" close={() => setOpen(false)}><Specimen /></Modal>}
  </section>;
}

const films = [{
  file: 'identity-in-print', title: 'Identity in print', category: 'Visual identity',
  description: 'Black ink meets a second pass of lime on textured paper.'
}, {
  file: 'interface-in-motion', title: 'Interface in motion', category: 'Digital product',
  description: 'A wireframe opens into four illuminated layers of glass.'
}];

export function StudioFilms() {
  const [film, setFilm] = useState<(typeof films)[number] | null>(null);
  return <section className="edition-films" id="films">
    <div className="wrap">
      <div className="edition-heading">
        <div><span className="edition-kicker"><Film size={16} /> The screening room</span>
          <h2>Studio <em>films.</em></h2></div>
        <p>Two short motion studies from the studio. One follows ink onto paper, the other takes an interface apart.</p>
      </div>
      <div className="film-grid">{films.map(f => <article className="film-item" key={f.file}>
        <button className="film-trigger" type="button" aria-haspopup="dialog" aria-label={'Play ' + f.title} onClick={() => setFilm(f)}>
          <Image alt="" src={'/films/' + f.file + '.webp'} width={1152} height={648} sizes="(max-width:700px) 100vw, 50vw" />
          <span className="play-disc"><Play size={22} fill="currentColor" /></span>
          <span className="runtime">0:08</span>
        </button>
        <div className="film-info"><h3>{f.title}</h3><span>{f.category}</span></div>
      </article>)}</div>
      <Link className="edition-text-link film-archive" href="/showcase">Explore the design archive</Link>
    </div>
    {film && <Modal title={film.title} close={() => setFilm(null)}>
      <video aria-label={film.title} aria-describedby="film-description" controls playsInline autoPlay preload="metadata" poster={'/films/' + film.file + '.webp'} src={'/films/' + film.file + '.mp4'} />
      <p className="film-description" id="film-description">{film.description} Silent film, eight seconds.</p>
    </Modal>}
  </section>;
}

const desks = ['creative', 'engineering', 'design', 'growth'];
const studyDescriptions = ['Folded lime paper and a drafting pencil', 'An emerald circuit assembly', 'Translucent lavender interface layers', 'Orange modular bars arranged in a rising sequence'];
export function StudioTeam() {
  const [active, setActive] = useState(0);
  const member = team[active];
  const portrait = 'team/' + member.name.toLowerCase().replaceAll(' ', '-') + '.webp';
  const photo = media.includes(portrait);
  return <section className="edition-team" id="team">
    <div className="wrap">
      <div className="edition-heading"><div>
        <span className="edition-kicker"><Aperture size={16} /> The people</span>
        <h2>Meet the <em>studio.</em></h2>
      </div><p>Four people bring creative direction, engineering, design, and growth to the same table.</p></div>
      <div className="team-spread">
        <div className="team-still">
          <Image key={member.name} src={photo ? '/' + portrait : '/editorial/team-' + desks[active] + '.webp'} alt={photo ? member.name : studyDescriptions[active]} fill sizes="(max-width:700px) 100vw, 48vw" />
          <div className="still-caption"><span>{photo ? 'Studio portrait' : 'Discipline study'}</span><strong>{member.tags[0]}</strong></div>
        </div>
        <div className="team-roster">{team.map((p, i) => <div key={p.name} className={'roster-row' + (i === active ? ' is-active' : '')}>
          <h3><button type="button" aria-expanded={i === active} aria-controls={'roster-detail-' + i} aria-disabled={i === active} onClick={() => setActive(i)}>
            <span>{p.name}<small>{p.role}</small></span>{i === active ? <Minus size={20} /> : <Plus size={20} />}
          </button></h3>
          <div id={'roster-detail-' + i} className="roster-detail" hidden={i !== active}>
            <p>{p.bio}</p><ul className="roster-tags">{p.tags.map(t => <li key={t}>{t}</li>)}</ul>
            <div className="roster-links"><a href={p.url} target="_blank" rel="noreferrer">LinkedIn</a>
              {p.extra.map(([label, href]) => <a key={href} href={href} target="_blank" rel="noreferrer">{label}</a>)}</div>
          </div>
        </div>)}</div>
      </div>
    </div>
  </section>;
}

