'use client';

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, RotateCw } from 'lucide-react';
import { Masonry, TiltCard } from '@/components/media/Layouts';
import { MediaFrame, Skeleton } from '@/components/media/MediaFrame';
import { VideoTile } from '@/components/media/VideoTile';
import type { MediaItem } from '@/lib/catalog-types';
import { commission, discipline, type Discipline } from './archive-data';

type OpenPiece = (item:MediaItem)=>void;
const watchers = new WeakMap<Element,(visible:boolean)=>void>();
let observer:IntersectionObserver | undefined;
function WindowedPiece({item,children,open}:{item:MediaItem;children:ReactNode;open:OpenPiece}) {
  const root=useRef<HTMLDivElement>(null);
  const [visible,setVisible]=useState(false);
  useEffect(()=>{
    const element=root.current;if (!element) return;
    observer ??= new IntersectionObserver(entries=>entries.forEach(entry=>watchers.get(entry.target)?.(entry.isIntersecting)),{rootMargin:'700px'});
    watchers.set(element,setVisible);observer.observe(element);
    return ()=>{observer?.unobserve(element);watchers.delete(element);};
  },[]);
  return <div ref={root} className="archive-cell-window" style={{aspectRatio:item.aspect}}>{visible ? children :
    <button className="pm-art-button" aria-label={'Open '+item.title} onClick={()=>open(item)}><Skeleton color={item.dominantColor}/></button>}</div>;
}
function Artwork({item,open,eager}:{item:MediaItem;open:OpenPiece;eager:boolean}) {
  return <button type="button" className="pm-art-button archive-art" onClick={()=>open(item)} aria-label={'Open '+item.title}>
    <MediaFrame item={item} eager={eager}/><span className="pm-art-label">{item.title}</span>
  </button>;
}
function CardPrint({item,pair,open,eager}:{item:MediaItem;pair?:MediaItem;open:OpenPiece;eager:boolean}) {
  const [reverse,setReverse]=useState(false);
  const shown=reverse && pair ? pair : item;
  return <div className="archive-card">
    <TiltCard>{pair ? <button className="pm-art-button" aria-label={'Flip '+item.title} aria-pressed={reverse} onClick={()=>setReverse(!reverse)}>
      <span key={shown.slug} className="archive-card-face"><MediaFrame item={shown} eager={eager}/></span>
      <span className="archive-flip"><RotateCw size={14}/> Flip</span></button> : <Artwork item={item} open={open} eager={eager}/>}</TiltCard>
    <button className="archive-text-button" onClick={()=>open(shown)} aria-label={'Open '+shown.title}>{shown.title}</button>
  </div>;
}
export function ArchiveGroup({items,kind,open,eagerSlugs,virtualize}: {
  items:MediaItem[];kind:Discipline|'masonry';open:OpenPiece;eagerSlugs:Set<string>;virtualize:boolean;
}) {
  function tile(item:MediaItem,child?:ReactNode) {
    const eager=eagerSlugs.has(item.slug);
    const body=child || (item.kind==='video' ? <VideoTile item={item} onOpen={()=>open(item)} eager={eager}/> : <Artwork item={item} open={open} eager={eager}/>);
    return <div key={item.slug} data-archive-piece={item.slug} className="archive-cell" style={{'--piece-color':item.dominantColor} as CSSProperties}>
      {virtualize && !eager ? <WindowedPiece item={item} open={open}>{body}</WindowedPiece> : body}</div>;
  }
  if (kind==='masonry' || kind==='posters') return <Masonry items={items} spanFeatured={kind==='posters'}>{item=>tile(item)}</Masonry>;
  if (kind==='thumbnails') return <>{['youtube','instagram'].map(platform=>{
    const group=items.filter(i=>i.subcategory===platform);if (!group.length) return null;
    return <div key={platform} className={'archive-social '+platform}><h3>{platform==='youtube'?'YouTube':'Instagram'}</h3>
      <div className="archive-tiles">{group.map(item=>tile(item))}</div></div>;
  })}</>;
  if (kind==='cards') {
    const seen=new Set<string>();
    const matchingCards=new Map(items.map(item=>[item.slug,item]));
    return <div className="archive-card-rail" aria-label="Visiting cards">{items.map(item=>{
      if(seen.has(item.slug))return null;
      const partner=item.pairWith ? matchingCards.get(item.pairWith) : undefined;
      seen.add(item.slug);if(partner)seen.add(partner.slug);
      const front=partner?.slug.endsWith('-front') ? partner : item;
      const back=front===partner ? item : partner;
      return tile(front,<CardPrint item={front} pair={back} open={open} eager={eagerSlugs.has(front.slug)}/>);
    })}</div>;
  }
  return <div className={'archive-tiles archive-'+kind}>{items.map(item=>tile(item))}</div>;
}
export function Reel({items,open,slug,onSelect}:{items:MediaItem[];open:OpenPiece;slug:string|null;onSelect:(slug:string)=>void}) {
  const pos=Math.max(0,items.findIndex(i=>i.slug===slug)),item=items[pos];
  if(!item)return null;
  const step=(offset:number)=>onSelect(items[(pos+offset+items.length)%items.length].slug);
  return <div className="archive-reel" role="region" aria-label="Archive reel" onKeyDown={e=>{
    if (e.key==='ArrowRight' || e.key==='ArrowLeft') {e.preventDefault();step(e.key==='ArrowRight'?1:-1);}
  }}><div className="archive-reel-stage" data-archive-piece={item.slug}>
    {item.kind==='video'?<VideoTile key={item.slug} item={item} onOpen={()=>open(item)} eager/>:<Artwork key={item.slug} item={item} open={open} eager/>}</div>
    <div className="archive-reel-controls"><div aria-live="polite"><small>{String(pos+1).padStart(2,'0')} / {items.length} · {discipline(item)}</small><h3>{item.title}</h3></div>
      <div><button aria-label="Previous reel piece" onClick={()=>step(-1)}><ChevronLeft/></button><button aria-label="Next reel piece" onClick={()=>step(1)}><ChevronRight/></button></div></div>
  </div>;
}
function Comparison({before,after}:{before:MediaItem;after:MediaItem}) {
  const [percent,setPercent]=useState(50);
  return <figure className="archive-compare"><div><MediaFrame item={after}/>
    <span style={{clipPath:'inset(0 '+(100-percent)+'% 0 0)'}}><MediaFrame item={before}/></span></div>
    <label>Before and after<input type="range" min="0" max="100" value={percent} aria-valuetext={percent+'% before'} onChange={e=>setPercent(Number(e.target.value))}/></label></figure>;
}
export function CaseNotes({item,bySlug}:{item:MediaItem;bySlug:Map<string,MediaItem>}) {
  const comparison=item.beforeAfter, before=comparison && bySlug.get(comparison.before), after=comparison && bySlug.get(comparison.after);
  const hasNotes=item.brief || item.client || item.year || item.tools?.length || (before && after);
  return <>{item.featured && hasNotes && <><h3>Case notes</h3>{item.brief && <p>{item.brief}</p>}
    {(item.client || item.year || item.tools?.length) && <dl>{item.client && <><dt>Client</dt><dd>{item.client}</dd></>}
      {item.year && <><dt>Year</dt><dd>{item.year}</dd></>}{!!item.tools?.length && <><dt>Tools</dt><dd>{item.tools.join(', ')}</dd></>}</dl>}
    {before && after && <Comparison before={before} after={after}/>}</>}
    <Link className="archive-commission-link" href={commission(item.slug)}>Commission a design like this</Link></>;
}
