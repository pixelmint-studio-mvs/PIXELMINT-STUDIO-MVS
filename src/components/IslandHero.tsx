'use client';

import { useEffect, useRef } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowDown, Plus } from 'lucide-react';
import { islandChapters } from '@/config/island';
import { mountIslandFlight } from '@/lib/island-flight';
import './island-hero.css';

export function IslandHero() {
  const root = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!root.current) return;
    return mountIslandFlight(root.current);
  }, []);

  return <section className="island-story" ref={root} aria-label="Explore the PixelMint studio island">
    <div className="island-window">
      {islandChapters.map((chapter, index) => {
        const Heading = index === 0 ? 'h1' : 'h2';
        const next = islandChapters[index + 1];
        return <article className="island-shot" id={'island-' + chapter.id} key={chapter.id}
          aria-labelledby={'island-heading-' + chapter.id}>
          <div className="island-media">
            <picture>
              <source media="(max-width: 700px)" srcSet={'/editorial/' + chapter.mobileImage + '.webp'} />
              <Image src={'/editorial/' + chapter.image + '.webp'} width={1600} height={900}
                loading={index === 0 ? 'eager' : 'lazy'} fetchPriority={index === 0 ? 'high' : 'auto'} alt={chapter.alt} />
            </picture>
          </div>
          <div className="island-atmosphere" aria-hidden="true" />
          <div className="wrap island-spread">
            <div className="island-copy">
              <span className="island-kicker"><i className="edition-mark" aria-hidden="true" />{chapter.kicker}</span>
              <Heading id={'island-heading-' + chapter.id} tabIndex={-1}>{chapter.title} <em>{chapter.accent}</em></Heading>
              <p>{chapter.body}</p>
              <div className="island-actions">
                {chapter.links.map(([label, href], n) => <Link href={href} key={href} className={n === 0 ? 'island-primary' : 'island-secondary'}>{label}</Link>)}
              </div>
            </div>
          </div>
          {next && <a className="island-waypoint" data-destination={index + 1} href={'#island-' + next.id}
            aria-label={index === 0 ? 'Fly to the print terrace' : 'Enter the glass studio'}>
            <span className="waypoint-label"><Plus size={13} aria-hidden="true" />{index === 0 ? 'Print terrace' : 'Enter studio'}</span>
            <span className="waypoint-pole" aria-hidden="true" />
          </a>}
        </article>;
      })}
      <div className="island-tour-controls">
        <a className="island-next" data-tour-next href="#island-identity">
          <ArrowDown size={16} aria-hidden="true" /><span>Scroll to the terrace</span>
        </a>
        <nav className="island-rail" aria-label="Island stops">
          {islandChapters.map((chapter, index) => <a key={chapter.id} data-destination={index} href={'#island-' + chapter.id}>
            <span aria-hidden="true" />{chapter.label}
          </a>)}
        </nav>
      </div>
    </div>
  </section>;
}
