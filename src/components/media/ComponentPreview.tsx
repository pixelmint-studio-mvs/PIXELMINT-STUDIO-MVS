'use client';

import { useEffect, useState } from 'react';
import { MediaFrame, Skeleton } from './MediaFrame';
import { Lightbox, useMediaLocation } from './Lightbox';
import { Chapter, FilterBar, Masonry, PosterWall, TiltCard } from './Layouts';
import { VideoTile } from './VideoTile';
import { communityApi, isWorkerApiMode } from '@/components/programmes/client-api';
import { getFirebasePublicConfig } from '@/lib/firebase-client';
import type { MediaItem } from '@/lib/catalog-types';
const filters = [
  {value:'all',label:'All media'},{value:'posters',label:'Posters'},{value:'thumbnails',label:'Thumbnails'},
  {value:'logos',label:'Identity'},{value:'cards',label:'Cards'},{value:'motion',label:'Motion'},{value:'brand',label:'Studio marks'}
];
export function ComponentPreview({items}: {items:MediaItem[]}) {
  const {params,update}=useMediaLocation();
  const [flipped,setFlipped]=useState(false);
  const [health, setHealth] = useState<string>('checking');
  const workerMode = isWorkerApiMode();
  const fb = getFirebasePublicConfig();
  useEffect(() => {
    if (!workerMode) {
      Promise.resolve().then(() => setHealth('legacy-local (/api/community)'));
      return;
    }
    let active = true;
    fetch(`${communityApi}/health`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((data: { environment?: string; storageProvider?: string }) => {
        if (active) setHealth(`ok (${data.environment ?? 'unknown'} · ${data.storageProvider ?? 'memory'})`);
      })
      .catch(() => {
        if (active) setHealth('unreachable');
      });
    return () => { active = false; };
  }, [workerMode]);
  const cat=filters.find(f=>f.value===params.get('cat'))?.value || 'all';
  const selected=items.filter(item=>cat==='all'||item.category===cat);
  const posters=items.filter(item=>item.featured && ['thumbnails','posters'].includes(item.category));
  const card=items.find(item=>item.category==='cards' && item.pairWith);
  const reverse=card && items.find(item=>item.slug===card.pairWith);
  const sample=flipped && reverse ? reverse : card;
  return <article className="pm-lab">
    <header className="pm-cover"><div className="pm-cover-copy"><span className="pm-kicker">PixelMint Studio MVS / Media</span><h1>Media<br/><em>workshop.</em></h1>
      <p>Explore the studio’s poster wall, motion previews and print details.</p></div>
      <PosterWall items={posters.length ? posters : items.filter(item=>item.kind==='image').slice(0,6)}/></header>
    <div className="pm-lab-section"><Chapter number={1} title="Artwork viewer" count={selected.length}/>
      <FilterBar options={filters} value={cat} onChange={v=>update({cat:v==='all'?null:v,item:null})}/>
      <Masonry items={selected}>{(item,i)=>item.kind==='video'?<VideoTile item={item} onOpen={()=>update({item:item.slug})}/>:
        <button className="pm-art-button" onClick={()=>update({item:item.slug})} aria-label={'Open '+item.title}>
          <MediaFrame item={item} eager={i<3}/><span className="pm-art-label">{item.title}</span></button>}</Masonry>
      {!selected.length && <p>Nothing here yet.</p>}
      {sample && <><Chapter number={2} title="Print detail" count={reverse?2:1}/><div className="pm-print">
        <TiltCard><button className="pm-art-button" aria-label="Flip visiting card" aria-pressed={flipped} onClick={()=>setFlipped(!flipped)}><MediaFrame key={sample.slug} item={sample}/></button></TiltCard>
        <div><h3>{sample.title}</h3><p>{sample.alt}</p>{reverse && <button className="pm-outline" onClick={()=>setFlipped(!flipped)}>Show {flipped?'front':'reverse'}</button>}</div></div></>}
      {items.length>0 && <details className="pm-swatch"><summary>Loading placeholders</summary><div>{items.slice(0,5).map(i=><figure key={i.slug}><Skeleton color={i.dominantColor}/><figcaption>{i.title}</figcaption></figure>)}</div></details>}
      <details className="pm-swatch" open data-testid="dev-diagnostics">
        <summary>Platform diagnostics (browser-safe only)</summary>
        <dl style={{ display: 'grid', gap: 8, marginTop: 10 }}>
          <div><dt>Active community backend</dt><dd><code>{workerMode ? 'Cloudflare Worker API' : 'Legacy local SQLite (/api/community)'}</code></dd></div>
          <div><dt>API base</dt><dd><code>{communityApi}</code></dd></div>
          <div><dt>Worker health</dt><dd><code>{health}</code></dd></div>
          <div><dt>Firebase Web SDK</dt><dd><code>{fb ? `configured (${fb.projectId})` : 'unconfigured'}</code></dd></div>
        </dl>
      </details>
    </div><Lightbox items={selected} slug={params.get('item')} onChange={slug=>update({item:slug},true)}/>
  </article>;
}
