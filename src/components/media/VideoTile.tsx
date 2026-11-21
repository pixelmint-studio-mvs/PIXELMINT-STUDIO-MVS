'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { MediaFrame } from './MediaFrame';
import type { MediaItem } from '@/lib/catalog-types';

const playing = new Set<HTMLVideoElement>();
type Connection = EventTarget & { saveData?: boolean; effectiveType?: string };
export function useMotionAllowed() {
  const [allowed,setAllowed] = useState(false);
  useEffect(() => {
    const query = matchMedia('(prefers-reduced-motion: reduce)');
    const connection = (navigator as Navigator & {connection?: Connection}).connection;
    const update = () => setAllowed(!query.matches && !connection?.saveData && !['2g','slow-2g'].includes(connection?.effectiveType || ''));
    update(); query.addEventListener('change',update); connection?.addEventListener('change',update);
    return () => {query.removeEventListener('change',update); connection?.removeEventListener('change',update);};
  },[]);
  return allowed;
}
export function VideoTile({item,onOpen,autoPreview=false,eager=false}: {item:MediaItem; onOpen?: () => void; autoPreview?:boolean; eager?:boolean}) {
  const box = useRef<HTMLDivElement>(null), player = useRef<HTMLVideoElement>(null);
  const [visible,setVisible] = useState(false), [intent,setIntent] = useState(false), [paused,setPaused] = useState(false);
  const [active,setActive] = useState(false);
  const allowed = useMotionAllowed();
  useEffect(() => {
    const node = box.current; if (!node) return;
    const obs = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    obs.observe(node); return () => obs.disconnect();
  },[]);
  const want = visible && allowed && (intent || autoPreview) && !paused;
  useEffect(() => {
    const video = player.current;
    if (!video || !want) return;
    if (playing.size >= 3) {const first = playing.values().next().value; first?.pause(); if (first) playing.delete(first);}
    playing.add(video); void video.play().catch(() => playing.delete(video));
    return () => {video.pause(); playing.delete(video);};
  },[want]);
  const enter = useCallback(() => setIntent(true),[]);
  return <div className="pm-video" ref={box} onPointerEnter={enter} onPointerLeave={() => setIntent(false)}
    onFocus={enter} onBlur={e => {if (!e.currentTarget.contains(e.relatedTarget)) setIntent(false);}}>
    <button type="button" className="pm-art-button" aria-label={'Open ' + item.title} onClick={onOpen}>
      <MediaFrame item={item} eager={eager} />
      {visible && allowed && (intent || autoPreview) && <video ref={player} className={active && want ? 'pm-preview playing' : 'pm-preview'}
        src={item.preview} aria-hidden="true" muted playsInline loop preload="none" onPlaying={() => setActive(true)} onPause={() => setActive(false)} />}
      <span className="pm-duration"><Play size={13} aria-hidden="true" />{Math.floor((item.duration || 0)/60)}:{String(Math.floor((item.duration || 0)%60)).padStart(2,'0')}</span>
    </button>
    {allowed && <button type="button" className="pm-pause" aria-label={autoPreview ? (paused ? 'Play film preview' : 'Pause film preview') : (paused ? 'Enable hover preview' : 'Pause hover preview')}
      aria-pressed={paused} onClick={() => {setPaused(!paused); setIntent(true);}}>{paused ? <Play size={16}/> : <Pause size={16}/>}</button>}
  </div>;
}
