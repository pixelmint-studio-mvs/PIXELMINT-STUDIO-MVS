'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Play, X, Film } from 'lucide-react';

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

export { StudioTeam } from './StudioTeam';

