'use client';

import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowDown, Search, X } from 'lucide-react';
import { Chapter, FilterBar, PosterWall } from '@/components/media/Layouts';
import { Lightbox, useMediaLocation } from '@/components/media/Lightbox';
import { VideoTile } from '@/components/media/VideoTile';
import type { MediaItem } from '@/lib/catalog-types';
import { ArchiveGroup, CaseNotes, Reel } from './ArchivePieces';
import { chapters, commission, discipline, sortArchive } from './archive-data';

const filters=[{value:'all',label:'All'},...chapters.map(c=>({value:c.key,label:c.label}))];
const views=['chapters','masonry','reel'];
const platforms=['youtube','instagram'];
export function Showcase({items}:{items:MediaItem[]}) {
  const {params,update}=useMediaLocation();
  const region=useRef<HTMLDivElement>(null), previous=useRef(new Map<string,DOMRect>());
  const [lastViewed,setLastViewed]=useState<string|null>(null);
  const bySlug=useMemo(()=>new Map(items.map(item=>[item.slug,item])),[items]);
  const category=filters.find(f=>f.value===params.get('cat'))?.value || 'all';
  const view=views.includes(params.get('view') || '') ? params.get('view')! : 'chapters';
  const sort=['newest','name'].includes(params.get('sort') || '') ? params.get('sort')! : 'featured';
  const platform=category==='thumbnails' && platforms.includes(params.get('platform') || '') ? params.get('platform') : null;
  const query=params.get('q') || '', slug=params.get('item');
  const selected=useMemo(()=>{
    const words=query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
    return sortArchive(items.filter(item=>{
      if(category!=='all' && discipline(item)!==category || platform && item.subcategory!==platform) return false;
      const haystack=[item.title,item.alt,item.caption,item.client,item.year,item.subcategory,discipline(item),...(item.tags || [])].filter(Boolean).join(' ').toLocaleLowerCase();
      return words.every(word=>haystack.includes(word));
    }),sort);
  },[category,items,platform,query,sort]);
  const groups=chapters.map(chapter=>({...chapter,items:selected.filter(i=>discipline(i)===chapter.key)}));
  const order=view==='chapters' ? groups.flatMap(g=>g.items) : selected;
  const eagerSlugs=new Set(order.slice(0,8).map(i=>i.slug));
  const wallSlugs = new Set(['archidraft-app-logo','barakah-hampers-logo','braight-construction-logo','draughtsmanstudio-logo','fs-travels-logo','sg-gravy-logo','vxt-logo','perfume-poster','watches-poster','egg-sweet-poster','barakah-hampers-poster']);
  const wall = items.filter(item => wallSlugs.has(item.slug) && item.kind === 'image');
  const films=items.filter(i=>i.kind==='video');
  const film=films.find(i=>i.featured && i.aspect>1) || films.find(i=>i.featured) || films[0];
  const disciplines=new Set(items.map(discipline)).size;
  const setFilters=(data:Record<string,string|null>,replace=false)=>{
    const rects=previous.current;rects.clear();
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      region.current?.querySelectorAll<HTMLElement>('[data-archive-piece]').forEach(node=>rects.set(node.dataset.archivePiece!,node.getBoundingClientRect()));
    }
    update({...data,item:null,frame:null},replace);
  };
  useLayoutEffect(()=>{
    const rects=previous.current;if (!rects.size) return;
    region.current?.querySelectorAll<HTMLElement>('[data-archive-piece]').forEach(node=>{
      const from=rects.get(node.dataset.archivePiece!), to=node.getBoundingClientRect();
      if(to.bottom<0 || to.top>innerHeight || !to.width || !to.height)return;
      if(from) {
        const move='translate('+(from.left-to.left)+'px,'+(from.top-to.top)+'px) scale('+(from.width/to.width)+','+(from.height/to.height)+')';
        node.animate([{transformOrigin:'0 0',transform:move},{transformOrigin:'0 0',transform:'none'}],{duration:380,easing:'cubic-bezier(.22,1,.36,1)'});
      }else node.animate([{opacity:.25},{opacity:1}],{duration:180});
    });
    rects.clear();
  },[category,view,query,platform,sort]);
  function open(item:MediaItem) {setLastViewed(item.slug);update({item:item.slug});}
  function changeItem(next:string|null) {
    if(next || slug)setLastViewed(next || slug);
    update({item:next},true);
  }
  const viewer=slug && !order.some(i=>i.slug===slug) ? items : order;
  return <article className="pm-lab archive-page">
    <header className="archive-hero">
      <PosterWall items={wall}/>
      <div className="archive-cover-copy"><p className="archive-kicker"><i aria-hidden="true"/> {items.length} pieces <span> / </span> {disciplines} disciplines</p>
        <h1>The design<br/><em>archive.</em></h1>
        <a className="archive-browse" href="#archive-index"><ArrowDown size={17}/> Browse the collection</a>
      </div>
      {film && <figure className="archive-monitor"><VideoTile item={film} onOpen={()=>open(film)} autoPreview={!slug} eager/>
        <figcaption><span>Motion study</span>{film.title}</figcaption></figure>}
    </header>
    <div className="archive-index" id="archive-index">
      <div className="archive-toolbar">
        <FilterBar options={filters} value={category} onChange={v=>setFilters({cat:v==='all'?null:v,platform:null})}/>
        <div className="archive-settings"><div className="archive-views" role="group" aria-label="Archive view">{views.map(v=>
          <button key={v} aria-pressed={v===view} onClick={()=>setFilters({view:v==='chapters'?null:v})}>{v}</button>)}</div>
          <label className="archive-search"><Search size={16}/><input type="search" aria-label="Search artwork" placeholder="Search artwork" value={query}
            onChange={e=>setFilters({q:e.target.value || null},true)}/></label>
          <label className="archive-sort"><span>Sort</span><select aria-label="Sort artwork" value={sort} onChange={e=>setFilters({sort:e.target.value==='featured'?null:e.target.value})}>
            <option value="featured">Featured</option><option value="newest">Newest</option><option value="name">Name</option></select></label>
          <span className="archive-results" aria-live="polite">{selected.length} {selected.length===1?'piece':'pieces'}</span>
        </div>
        {category==='thumbnails' && <div className="archive-platforms" role="group" aria-label="Thumbnail platform">
          {[['','All platforms'],['youtube','YouTube'],['instagram','Instagram']].map(([key,label])=><button key={label} aria-pressed={key===(platform || '')} onClick={()=>setFilters({platform:key || null})}>{label}</button>)}</div>}
      </div>
      <div ref={region} className="archive-content">
        {!selected.length ? <div className="archive-empty"><h2>Nothing here yet</h2><button className="pm-outline" onClick={()=>setFilters({cat:null,platform:null,q:null})}><X size={15}/> Clear filters</button></div>
        : view==='reel' ? <Reel items={selected} open={open} slug={params.get('frame')} onSelect={frame=>update({frame},true)}/>
        : view==='masonry' ? <section aria-label="Masonry view"><ArchiveGroup items={selected} kind="masonry" open={open} eagerSlugs={eagerSlugs} virtualize={selected.length>60}/></section>
        : groups.map((group,index)=>group.items.length>0 && <section key={group.key} id={'chapter-'+group.key} className="archive-chapter">
          <Chapter number={index+1} title={group.label} count={group.items.length}>{group.intro}</Chapter>
          <ArchiveGroup items={group.items} kind={group.key} open={open} eagerSlugs={eagerSlugs} virtualize={group.items.length>60}/>
        </section>)}
      </div>
    </div>
    <section className="archive-closing"><div><h2>Commission a design like this.</h2><Link href="/arena/">Explore the Creative Arena</Link></div>
      <Link className="archive-start" href={commission(slug || lastViewed)}>Start a project</Link></section>
    <Lightbox items={viewer} slug={slug} onChange={changeItem} identitySurfaces panel={item=><CaseNotes item={item} bySlug={bySlug}/>}/>
  </article>;
}
