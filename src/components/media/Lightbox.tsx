'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, Share2, X } from 'lucide-react';
import { MediaFrame } from './MediaFrame';
import type { MediaItem } from '@/lib/catalog-types';

export function useMediaLocation() {
  const [params,setParams] = useState<URLSearchParams>(() => new URLSearchParams());
  useEffect(() => {
    const read = () => setParams(new URLSearchParams(location.search));
    read(); addEventListener('popstate',read);
    return () => removeEventListener('popstate',read);
  },[]);
  const update = useCallback((updates:Record<string,string|null>,replace=false) => {
    const url = new URL(location.href);
    const hadItem = url.searchParams.has('item');
    for (const [k,v] of Object.entries(updates)) {if (v) url.searchParams.set(k,v); else url.searchParams.delete(k);}
    if (url.href === location.href) return;
    const state = {...history.state};
    if (state.pmViewerOpened && replace && updates.item === null && Object.keys(updates).length === 1) {
      history.back();
      return;
    }
    // A direct artwork link has no archive entry to return to. Only mark viewer visits opened on this page.
    if (!replace && !hadItem && updates.item) state.pmViewerOpened = true;
    else if (!replace || !url.searchParams.has('item')) delete state.pmViewerOpened;
    if (replace) history.replaceState(state,'',url); else history.pushState(state,'',url);
    setParams(new URLSearchParams(url.search));
  },[]);
  return {params,update};
}
export function Lightbox({items,slug,onChange,panel,identitySurfaces=false}: {
  items:MediaItem[]; slug:string|null; onChange:(slug:string|null) => void;
  panel?:(item:MediaItem)=>ReactNode; identitySurfaces?:boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null), returnTo = useRef<HTMLElement|null>(null), touch = useRef(0);
  const [notice,setNotice] = useState(''), [loop,setLoop] = useState(false);
  const [surface,setSurface] = useState('White');
  const index = items.findIndex(item => item.slug === slug), item = items[index], opened = !!item;
  const identity = identitySurfaces && (item?.category === 'logos' || item?.category === 'brand');
  const step = (n:number) => {setNotice('');onChange(items[(index+n+items.length)%items.length].slug);};
  useEffect(() => {
    const node = dialog.current;
    if (!node || !opened) return;
    returnTo.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    node.showModal(); const overflow = document.body.style.overflow; document.body.style.overflow = 'hidden';
    return () => {node.close();document.body.style.overflow=overflow;returnTo.current?.focus({preventScroll:true});};
  },[opened]);
  useEffect(() => {
    if (!item || items.length < 2) return;
    for (const offset of [-1,1]) {
      const next = items[(index + offset + items.length)%items.length];
      const src = next.poster || next.srcset.webp[0]?.url;
      if (src) {const image = new Image(); image.src = src;}
    }
  },[item,index,items]);
  async function share() {
    try {
      if (navigator.share) await navigator.share({title:item.title,url:location.href});
      else {await navigator.clipboard.writeText(location.href); setNotice('Link copied');}
    } catch (error) {if (!(error instanceof DOMException && error.name === 'AbortError')) setNotice(location.href);}
  }
  return <dialog ref={dialog} className={'pm-dialog' + (panel ? ' archive-dialog' : '')} aria-labelledby="pm-lightbox-title" onCancel={e => {e.preventDefault();onChange(null);}}
    onClick={e => {if (e.target === dialog.current) onChange(null);}}
    onKeyDown={e => {if (!opened || e.target instanceof HTMLVideoElement || e.target instanceof HTMLInputElement) return;
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {e.preventDefault();step(e.key==='ArrowRight'?1:-1);}}}>
    {item && <div className="pm-dialog-body">
      <div className="pm-dialog-bar"><span>{index+1} / {items.length}</span><button aria-label="Close viewer" autoFocus onClick={() => onChange(null)}><X/></button></div>
      <div className="pm-stage" data-surface={identity ? surface : undefined} onTouchStart={e => {touch.current=e.touches[0].clientX;}} onTouchEnd={e => {
        const delta=e.changedTouches[0].clientX-touch.current; if (Math.abs(delta)>65 && item.kind!=='video') step(delta<0?1:-1);}}>
        {item.kind === 'video' ? <video key={item.slug} aria-label={item.alt} controls playsInline loop={loop} preload="metadata" poster={item.poster} controlsList="nodownload">
          <source src={item.mp4} type="video/mp4"/><source src={item.webm} type="video/webm"/></video> : <MediaFrame key={item.slug} item={item} eager sizes="92vw"/>}
      </div>
      {identity && <div className="archive-surfaces" aria-label="Logo background">{['White','Midnight','Lime'].map(color=><button type="button" key={color} aria-pressed={color===surface} onClick={()=>setSurface(color)}>{color}</button>)}</div>}
      <div className="pm-dialog-foot"><div><small>{item.category === 'brand' ? 'Studio identity' : item.category}</small><h2 id="pm-lightbox-title">{item.title}</h2>
        {item.caption && <p>{item.caption}</p>}{item.kind==='video' && <label><input type="checkbox" checked={loop} onChange={e=>setLoop(e.target.checked)}/> Loop film</label>}</div>
        <div className="pm-controls"><button onClick={share} aria-label="Share artwork"><Share2/></button>
        {items.length>1 && <><button onClick={()=>step(-1)} aria-label="Previous artwork"><ChevronLeft/></button><button onClick={()=>step(1)} aria-label="Next artwork"><ChevronRight/></button></>}</div>
      </div><span role="status">{notice}</span>
      {panel && <aside className="archive-case" key={item.slug}>{panel(item)}</aside>}
    </div>}
  </dialog>;
}
