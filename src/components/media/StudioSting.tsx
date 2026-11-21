'use client';

import { useEffect, useRef, useState } from 'react';
import { useMotionAllowed } from './VideoTile';

export function StudioSting({src,poster,intro=false}: {src:string;poster:string;intro?:boolean}) {
  const video=useRef<HTMLVideoElement>(null);
  const allowed=useMotionAllowed();
  const [visible,setVisible]=useState(false);
  const [finished,setFinished]=useState(false);
  useEffect(()=>{
    if (!allowed) return;
    if (intro) {
      try {
        if (sessionStorage.getItem('pm-studio-intro') || location.pathname!=='/') return;
      } catch {return;}
      const frame=requestAnimationFrame(()=>{
        try {sessionStorage.setItem('pm-studio-intro','1');} catch {return;}
        setVisible(true);
      });
      const timer=setTimeout(()=>setFinished(true),4000);
      return()=>{cancelAnimationFrame(frame);clearTimeout(timer);};
    }
    const player=video.current;if (!player) return;
    const observer=new IntersectionObserver(([entry])=>{if(entry.isIntersecting){setVisible(true);observer.disconnect();}});
    observer.observe(player);return()=>observer.disconnect();
  },[allowed,intro]);
  useEffect(()=>{
    if (!allowed || !visible || finished) return;
    const player=video.current;if (!player) return;
    void player.play().catch(()=>{if (intro) setFinished(true);});
    return()=>player.pause();
  },[allowed,visible,finished,intro]);
  if (intro && (!allowed || !visible || finished)) return null;
  return <div className={intro?'pm-brand-intro':'pm-about-sting'} aria-hidden={intro || undefined}>
    <video ref={video} src={allowed && visible ? src : undefined} poster={poster} preload="none" muted playsInline
      aria-label="PixelMint Studio logo animation" onEnded={()=>setFinished(true)} onError={()=>{if(intro)setFinished(true);}}/>
  </div>;
}
