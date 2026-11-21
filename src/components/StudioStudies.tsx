'use client';

import Image from 'next/image';
import { useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { ChevronsLeftRight } from 'lucide-react';
import { ElectricMark } from './ElectricMark';

const studies = [
  { id: 'print', label: 'Print proof' },
  { id: 'motion', label: 'Motion study' },
  { id: 'mark', label: 'Electric mark' }
];

function PrintImage({ plate = false }: { plate?: boolean }) {
  return <picture className={plate ? 'proof-colour' : 'proof-key'}>
    <source media="(max-width: 760px)" srcSet="/editorial/print-desk-small.webp" />
    <Image src="/editorial/print-desk.webp" alt={plate ? '' : 'An emerald glass mint leaf and three pixels on a stack of PixelMint print specimens.'} width={1536} height={1024} loading="lazy" />
  </picture>;
}

export function StudioStudies() {
  const [active, setActive] = useState(0);
  const [coverage, setCoverage] = useState(78);
  const [playMotion, setPlayMotion] = useState(false);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  function select(index: number) {
    setPlayMotion(index === 1 && !matchMedia('(prefers-reduced-motion: reduce)').matches);
    setActive(index);
  }
  function move(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const last = studies.length - 1;
    let next: number;
    switch (event.key) {
      case 'ArrowLeft': next = index === 0 ? last : index - 1; break;
      case 'ArrowRight': next = index === last ? 0 : index + 1; break;
      case 'Home': next = 0; break;
      case 'End': next = last; break;
      default: return;
    }
    event.preventDefault();
    tabs.current[next]?.focus();
    select(next);
  }
  return <section id="studio-studies" aria-labelledby="studies-title" className="studio-cover">
    <div className="wrap cover-spread">
      <div className="cover-copy">
        <span className="cover-imprint"><i className="edition-mark" aria-hidden="true" /> Studio studies</span>
        <h2 id="studies-title">From ink<br /><em>to interface.</em></h2>
        <p>Pull a colour proof, play a motion study, or see the studio mark outlined in electric lime.</p>
      </div>
      <div className="study-desk">
        <div className="desk-tabs" role="tablist" aria-label="Studio studies">
          {studies.map((study, index) => <button key={study.id} type="button" role="tab"
            id={'tab-' + study.id} aria-controls={'study-' + study.id}
            aria-selected={index === active} tabIndex={index === active ? 0 : -1}
            ref={el => { tabs.current[index] = el; }} onClick={() => select(index)} onKeyDown={e => move(e, index)}>
            <span aria-hidden="true" className={'study-swatch swatch-' + study.id} />
            {study.label}
          </button>)}
        </div>
        <div role="tabpanel" id="study-print" aria-labelledby="tab-print" hidden={active !== 0}>
          <div className="desk-window print-window" style={{ '--coverage': coverage + '%' } as CSSProperties}>
            <PrintImage /><PrintImage plate />
            <div className="proof-divider" aria-hidden="true"><span><ChevronsLeftRight size={18} /></span></div>
            <input type="range" className="proof-input" min={0} max={100} value={coverage}
              onChange={e => setCoverage(e.currentTarget.valueAsNumber)} aria-label="Reveal the colour pass" aria-valuetext={coverage + '% colour'} />
          </div>
          <div className="desk-caption"><strong>Identity in print</strong><span>Drag to reveal colour</span></div>
        </div>
        <div role="tabpanel" id="study-motion" aria-labelledby="tab-motion" hidden={active !== 1}>
          {active === 1 && <video className="desk-window" controls muted playsInline autoPlay={playMotion} preload="metadata"
            aria-label="Interface in motion, an eight-second silent film" poster="/films/interface-in-motion.webp" src="/films/interface-in-motion.mp4" />}
          <div className="desk-caption"><strong>Interface in motion</strong><span>Silent film · 0:08</span></div>
        </div>
        <div role="tabpanel" id="study-mark" aria-labelledby="tab-mark" hidden={active !== 2} tabIndex={0}>
          {active === 2 && <div className="desk-window mark-window"><div className="brand-art-image">
            <Image src="/brand/pixelmint-electric-mark.webp" width={896} height={896} alt="The PixelMint leaf and three pixels outlined in electric lime." />
            <ElectricMark />
          </div></div>}
          <div className="desk-caption"><strong>The studio mark</strong><span>Emerald &amp; lime</span></div>
        </div>
      </div>
    </div>
  </section>;
}
