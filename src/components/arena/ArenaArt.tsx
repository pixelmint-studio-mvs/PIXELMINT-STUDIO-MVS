'use client';

import Image from 'next/image';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, Expand, Plus, X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { arenaStudies, arenaThemeCards } from '@/config/arena';
import { useIntakeStatus } from '../programmes/use-intake-status';
import './arena-art.css';

const artPath=(name:string)=>'/programmes/arena/'+name+'.webp';

export function ArenaCover({status,children}: {status:string;children?:ReactNode}) {
  const accepting=useIntakeStatus('arena',status.toLowerCase()==='open');
  const statusText=accepting?'Registration open':status.toLowerCase()==='judging'?'Judging in progress':'Registration closed';
  return <header className="arena-art-cover">
    <picture className="arena-hero-image">
      <source media="(max-width: 700px)" srcSet={artPath('cover-small')}/>
      <Image src={artPath('cover')} alt="An angular chrome and lime sculpture rises from the floor of a dark exhibition space." width={1536} height={1024} sizes="100vw" fetchPriority="high" loading="eager"/>
    </picture>
    <div className="arena-art-cover-body"><div className="arena-art-copy">
      <div className="arena-art-entry"><span>Free to enter</span><span>{statusText}</span></div>
      <h1><span>PixelMint</span>Creative <em>Arena</em></h1>
      <p>100% human-created, human-judged visual design competition. Original craft, clear briefs, thoughtful critique.</p>
      <div className="arena-art-actions"><Link href="/arena/register/">{accepting?'Register for the Arena':'Registration details'}</Link>
        <a href="#challenges">Explore the themes</a></div>
      {children}
    </div></div>
  </header>;
}

type Prize={place:string;name:string;benefits:readonly string[]};
export function ArenaPodium({prizes}: {prizes:readonly Prize[]}) {
  return <section className="arena-art-podium" aria-labelledby="arena-prizes">
    <div className="arena-art-section-head"><h2 id="arena-prizes">The prize podium</h2></div>
    <ol className="arena-art-prizes">{[1,0,2].map(rank=>{
      const prize=prizes[rank];
      if (!prize) return null;
      return <li key={prize.place} value={rank+1} data-place={rank+1}>
        <div className="arena-art-plinth" aria-hidden="true"><i/><i/><i/><b>{String(rank+1).padStart(2,'0')}</b></div>
        <div className="arena-art-prize-copy"><span>{prize.place}</span><h3>{prize.name}</h3>
          <ul>{prize.benefits.map(benefit=><li key={benefit}>{benefit}</li>)}</ul></div>
      </li>;
    })}</ol>
  </section>;
}

export function ArenaThemes() {
  const [active,setActive]=useState<string|null>(null);
  return <section id="challenges" className="arena-art-themes" aria-labelledby="arena-themes-title">
    <div className="arena-art-section-head"><h2 id="arena-themes-title">The themes</h2>
      <p>Open a theme to try a practice exercise. You receive your individual competition brief after registering.</p></div>
    <div className="arena-art-theme-grid">{arenaThemeCards.map(theme=>{
      const open=active===theme.image;
      return <button className="arena-art-theme" type="button" key={theme.image} aria-expanded={open}
        aria-label={theme.title+' practice exercise'} aria-describedby={open?'exercise-'+theme.image:undefined}
        onClick={()=>setActive(open?null:theme.image)}>
        <Image src={artPath(theme.image)} alt="" fill sizes="(max-width: 640px) 47vw, (max-width: 1000px) 31vw, 18vw"/>
        <span className="arena-art-theme-shade" aria-hidden="true"/>
        <strong>{theme.title}</strong>
        {open && <span id={'exercise-'+theme.image} className="arena-art-theme-info">{theme.exercise}</span>}
        <Plus className="arena-art-theme-toggle" size={17} aria-hidden="true"/>
      </button>;
    })}</div>
  </section>;
}

export function ArenaStudies() {
  const [selected,setSelected]=useState<number|null>(null);
  const dialog=useRef<HTMLDialogElement>(null);
  const opener=useRef<HTMLButtonElement|null>(null);
  const study=selected===null?null:arenaStudies[selected];
  useEffect(()=>{
    if(selected!==null && !dialog.current?.open)dialog.current?.showModal();
  },[selected]);

  function browse(offset:number) {
    setSelected(current=>current===null?null:(current+offset+arenaStudies.length)%arenaStudies.length);
  }
  return <section id="arena-studies" className="arena-studies" aria-labelledby="arena-studies-title">
    <div className="arena-art-section-head"><h2 id="arena-studies-title">Visual studies</h2><p>Six curated composition studies made for the Arena. Open a study to examine how light, material and hierarchy carry an idea.</p></div>
    <div className="arena-study-grid">{arenaStudies.map((item,index)=><figure key={item.image}>
      <button type="button" aria-haspopup="dialog" aria-label={'Open '+item.title+' study'}
        onClick={event=>{opener.current=event.currentTarget;setSelected(index);}}>
        <Image src={artPath(item.image)} alt={item.alt} width={512} height={512} sizes="(max-width: 700px) 47vw, 30vw"/>
        <span className="arena-study-expand" aria-hidden="true"><Expand size={17}/></span>
      </button>
      <figcaption><h3>{item.title}</h3><p>{item.focus}</p></figcaption>
    </figure>)}</div>
    <dialog className="arena-study-dialog" ref={dialog} aria-labelledby="arena-study-detail-title"
      onClose={()=>{setSelected(null);opener.current?.focus({preventScroll:true});}}
      onClick={event=>{if(event.target===dialog.current)dialog.current?.close();}}
      onKeyDown={event=>{
        if(event.key==='ArrowLeft'){event.preventDefault();browse(-1);}
        if(event.key==='ArrowRight'){event.preventDefault();browse(1);}
      }}>
      {study && <article className="arena-study-detail">
        <button className="arena-study-close" type="button" aria-label="Close study" onClick={()=>dialog.current?.close()}><X size={21}/></button>
        <Image src={artPath(study.image)} alt={study.alt} width={512} height={512} sizes="(max-width: 700px) 90vw, 50vw"/>
        <div className="arena-detail-copy" aria-live="polite"><span>{study.focus}</span><h2 id="arena-study-detail-title">{study.title}</h2><p>{study.note}</p>
          <div className="arena-study-controls"><button aria-label="Previous study" type="button" onClick={()=>browse(-1)}><ChevronLeft/></button>
            <small>{(selected ?? 0)+1} / {arenaStudies.length}</small>
            <button aria-label="Next study" type="button" onClick={()=>browse(1)}><ChevronRight/></button></div>
        </div>
      </article>}
    </dialog>
  </section>;
}
