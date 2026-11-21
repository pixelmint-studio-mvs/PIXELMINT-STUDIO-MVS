'use client';

import { useState } from 'react';
import type { MediaItem, Rendition } from '@/lib/catalog-types';

const sources = (sizes: Rendition[]) => sizes.map(s => s.url + ' ' + s.width + 'w').join(', ');
export function Skeleton({color}: {color: string}) {
  return <span className="pm-skeleton" style={{backgroundColor:color}} aria-hidden="true" />;
}
export function MediaFrame({item, sizes='(max-width: 640px) 94vw, (max-width: 1000px) 46vw, 30vw', eager=false, decorative=false}: {
  item: MediaItem; sizes?: string; eager?: boolean; decorative?: boolean;
}) {
  const [loaded,setLoaded] = useState('');
  const [failed,setFailed] = useState('');
  const fallback = item.poster || item.srcset.webp[0]?.url;
  const broken = failed === item.slug || !fallback;
  return <span className="pm-frame" style={{aspectRatio:item.aspect || 1, backgroundColor:item.dominantColor, backgroundImage:'url("' + item.blurDataURL + '")'}}>
    {broken ? <span className="pm-fallback">{decorative ? '' : item.title + ' · Preview unavailable'}</span> :
      <picture>
        {item.srcset.avif.length > 0 && <source type="image/avif" srcSet={sources(item.srcset.avif)} sizes={sizes} />}
        <img src={fallback} srcSet={item.srcset.webp.length ? sources(item.srcset.webp) : undefined} sizes={sizes}
          width={item.width} height={item.height} alt={decorative ? '' : item.alt} loading={eager ? 'eager' : 'lazy'} decoding="async"
          className={loaded === item.slug ? 'is-loaded' : ''} onLoad={() => setLoaded(item.slug)} onError={() => setFailed(item.slug)} />
      </picture>}
  </span>;
}
