'use client';

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { MediaItem } from '@/lib/catalog-types';
import { MediaFrame } from './MediaFrame';

type Variables = CSSProperties & Record<string,string|number>;
// Express both the gutter and the artwork height in column widths so ordering
// and reserved space stay exact between responsive breakpoints, including SSR.
const gutter = 0.03;
function placements(items:MediaItem[],columns:number,spanFeatured:boolean) {
  const heights = Array<number>(columns).fill(0);
  const columnWidth = 100 / (columns + (columns-1) * gutter);
  const offset = (value:number) => value * columnWidth + 'cqw';
  const positions = items.map(item => {
    const span = spanFeatured && item.featured ? Math.min(2, columns) : 1;
    const candidates = heights.slice(0,columns-span+1).map((_,i)=>Math.max(...heights.slice(i,i+span)));
    const level = Math.min(...candidates), col = candidates.indexOf(level);
    const width = span + (span-1)*gutter;
    heights.fill(level + width/(item.aspect || 1) + gutter, col, col+span);
    return {top:offset(level),left:offset(col * (1+gutter)),width:offset(width)};
  });
  return {positions,width:offset(1),height:offset(Math.max(0,Math.max(...heights)-gutter))};
}
export function Masonry({items,children,spanFeatured=false}: {items:MediaItem[];children:(item:MediaItem,index:number)=>ReactNode;spanFeatured?:boolean}) {
  const layouts = [1,2,3].map(n=>placements(items,n,spanFeatured));
  const box:Variables={};
  layouts.forEach((layout,i) => {box['--height'+(i+1)] = layout.height; box['--width'+(i+1)] = layout.width;});
  return <div className="pm-masonry"><div className="pm-grid" style={box}>{items.map((item,index)=>{
    const style:Variables={aspectRatio:item.aspect || 1};
    layouts.forEach((layout,i)=>{const pos=layout.positions[index];style['--left'+(i+1)]=pos.left;style['--top'+(i+1)]=pos.top;style['--width'+(i+1)]=pos.width;});
    return <div key={item.slug} className="pm-grid-item" style={style}>{children(item,index)}</div>;
  })}</div></div>;
}
export function TiltCard({children}: {children:ReactNode}) {
  const ref=useRef<HTMLDivElement>(null);
  function reset() {const s=ref.current?.style; ['--rx','--ry','--gx','--gy','--glare'].forEach(v=>s?.removeProperty(v));}
  return <div className="pm-tilt" ref={ref} onPointerLeave={reset} onPointerMove={e=>{
    if (e.pointerType==='touch' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const box=e.currentTarget.getBoundingClientRect(),x=(e.clientX-box.left)/box.width,y=(e.clientY-box.top)/box.height;
    const s=e.currentTarget.style; s.setProperty('--rx',(0.5-y)*16+'deg');s.setProperty('--ry',(x-0.5)*16+'deg');
    s.setProperty('--gx',x*100+'%');s.setProperty('--gy',y*100+'%');s.setProperty('--glare','.22');
  }}>{children}</div>;
}
export function Marquee({children,reverse=false}: {children:ReactNode;reverse?:boolean}) {
  return <div className={'pm-marquee'+(reverse?' reverse':'')} aria-hidden="true">
    <div className="pm-tape"><div>{children}</div><div>{children}</div></div>
  </div>;
}
export function PosterWall({items}: {items:MediaItem[]}) {
  const wall=useRef<HTMLDivElement>(null), [visible,setVisible]=useState(false), [paused,setPaused]=useState(false);
  useEffect(()=>{const node=wall.current;if(!node)return;
    const watcher=new IntersectionObserver(([e])=>setVisible(e.isIntersecting));watcher.observe(node);return()=>watcher.disconnect();
  },[]);
  if (!items.length) return null;
  return <div className="pm-wall" ref={wall} data-running={visible && !paused}>
    <div className="pm-wall-rows" aria-hidden="true">{[0,1,2].map(row=><Marquee key={row} reverse={row===1}>
      {Array.from({length:6},(_,i)=>{const item=items[(row*3+i)%items.length];return <MediaFrame key={i} item={item} sizes="200px" decorative/>;})}
    </Marquee>)}</div><button className="pm-wall-toggle" aria-pressed={paused} onClick={()=>setPaused(!paused)}>{paused?'Play wall':'Pause wall'}</button>
  </div>;
}
export function Chapter({number,title,count,children}: {number:number;title:string;count:number;children?:ReactNode}) {
  return <header className="pm-chapter"><div><span className="pm-index">{String(number).padStart(2,'0')}</span><h2>{title}</h2></div><p>{children}</p><Counter value={count}/></header>;
}
export function Counter({value}: {value:number}) {
  return <span className="pm-count" aria-label={value+' pieces'}>{String(value).padStart(2,'0')}</span>;
}
export function FilterBar({options,value,onChange}: {options:{value:string;label:string}[];value:string;onChange:(value:string)=>void}) {
  const wrap=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const node=wrap.current;if (!node) return;
    const selected=node.querySelector<HTMLButtonElement>('button[aria-pressed="true"]');
    if (!selected) return;
    const measure=()=>{node.style.setProperty('--indicator-x',selected.offsetLeft+'px');node.style.setProperty('--indicator-w',selected.offsetWidth+'px');};
    measure();const resize=new ResizeObserver(measure);resize.observe(node);resize.observe(selected);return()=>resize.disconnect();
  },[value]);
  return <nav className="pm-filter" aria-label="Filter media"><div ref={wrap}>
    {options.map(o=><button type="button" key={o.value} aria-pressed={value===o.value} onClick={()=>onChange(o.value)}>{o.label}</button>)}
    <span className="pm-indicator" aria-hidden="true"/></div></nav>;
}
