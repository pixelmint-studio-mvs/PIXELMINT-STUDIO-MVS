'use client';
import { useEffect } from 'react';
import { communityApi, isWorkerApiMode, workerRequest } from './programmes/client-api';

export function PublicImageOverrides(){
  useEffect(()=>{
    if(!isWorkerApiMode()) return;
    let alive=true;
    let observer:MutationObserver|undefined;
    void workerRequest<{images:{source:string;asset_id:string;alt:string}[]}>('/public/site-images').then(({images})=>{
      if(!alive || !images.length)return;
      const bySource=new Map(images.map(i=>[i.source,i]));
      function apply(img:HTMLImageElement){
        if(img.closest('.pm-wall') || !img.getAttribute('src'))return;
        const candidates=[img.getAttribute('src'), img.currentSrc,
          ...Array.from(img.closest('picture')?.querySelectorAll('source') ?? []).flatMap(source => source.srcset.split(',').map(candidate=>candidate.trim().split(/\s+/)[0])),
          ...img.srcset.split(',').map(candidate=>candidate.trim().split(/\s+/)[0])];
        const item=candidates.flatMap(src=>{
          if(!src)return [];
          const url=new URL(src,location.href);
          if(url.origin!==location.origin)return [];
          const path=url.pathname==='/_next/image'?url.searchParams.get('url'):url.pathname;
          const override=bySource.get(path??'');
          return override?[override]:[];
        })[0];
        if(!item)return;
        const replacement=communityApi+'/public/site-images/'+encodeURIComponent(item.asset_id);
        img.closest('picture')?.querySelectorAll('source').forEach(source=>{source.srcset=replacement});
        img.removeAttribute('srcset');img.src=replacement;if(img.alt)img.alt=item.alt;
      }
      const scan=(node:Element)=>{if(node instanceof HTMLImageElement)apply(node);else node.querySelectorAll('img').forEach(apply)};
      scan(document.body);
      observer=new MutationObserver(records=>{for(const record of records){if(record.type==='attributes')scan(record.target as Element);else record.addedNodes.forEach(n=>{if(n instanceof Element)scan(n)})}});
      observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['src']});
    }).catch(()=>{});
    return ()=>{alive=false;observer?.disconnect()};
  },[]);
  return null;
}
