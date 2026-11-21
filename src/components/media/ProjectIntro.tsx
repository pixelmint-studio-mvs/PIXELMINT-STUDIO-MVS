'use client';

import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import type { MediaItem } from '@/lib/catalog-types';
import './project-intro.css';

const ParticleText = lazy(() => import('./ParticleText'));
const accents = {studio: '#65e6ae', society: '#88e9c6', arena: '#c6f432'};
type World = keyof typeof accents;
type Phase = 'waiting' | 'playing' | 'leaving' | 'done';
type NetworkPreferences = EventTarget & {saveData?: boolean; effectiveType?: string};

export function ProjectIntro({world, title, sting}: {world: World; title: string; sting?: MediaItem}) {
  const [phase, setPhase] = useState<Phase>('waiting');
  const [filmFailed, setFilmFailed] = useState(false);
  const skip = useRef<() => void>(() => {});

  useEffect(() => {
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const network = (navigator as Navigator & {connection?: NetworkPreferences}).connection;
    const shouldSkip = () => document.hidden || motion.matches || network?.saveData ||
      network?.effectiveType === '2g' || network?.effectiveType === 'slow-2g';
    if (shouldSkip() || location.hash || document.activeElement?.matches('input,textarea,select,[contenteditable=true]')) return;

    // The page has already rendered. Any interaction takes precedence over its entrance artwork.
    let finished = false;
    let reveal = 0;
    let finish = 0;
    const start = requestAnimationFrame(() => {
      if (finished) return;
      setPhase('playing');
      reveal = window.setTimeout(() => setPhase('leaving'), 2500);
      finish = window.setTimeout(dismiss, 3000);
    });

    function dismiss() {
      if (finished) return;
      finished = true;
      cancelAnimationFrame(start);
      clearTimeout(reveal);
      clearTimeout(finish);
      setPhase('done');
      detach();
    }
    function checkPreferences() { if (shouldSkip()) dismiss(); }
    function detach() {
      window.removeEventListener('pointerdown', dismiss, true);
      window.removeEventListener('keydown', dismiss, true);
      window.removeEventListener('wheel', dismiss, true);
      window.removeEventListener('pagehide', dismiss);
      document.removeEventListener('visibilitychange', checkPreferences);
      motion.removeEventListener('change', checkPreferences);
      network?.removeEventListener('change', checkPreferences);
    }

    skip.current = dismiss;
    window.addEventListener('pointerdown', dismiss, {capture:true, passive:true});
    window.addEventListener('keydown', dismiss, true);
    window.addEventListener('wheel', dismiss, {capture:true, passive:true});
    window.addEventListener('pagehide', dismiss);
    document.addEventListener('visibilitychange', checkPreferences);
    motion.addEventListener('change', checkPreferences);
    network?.addEventListener('change', checkPreferences);
    return () => {
      finished = true;
      cancelAnimationFrame(start);
      clearTimeout(reveal);
      clearTimeout(finish);
      detach();
    };
  }, []);

  if (phase === 'waiting' || phase === 'done') return null;
  return <div className="pm-project-intro" data-entry-world={world} data-phase={phase}>
    <div className="pm-entry-panels" aria-hidden="true"><i/><i/><i/></div>
    <div className="pm-entry-art" aria-hidden="true" inert>
      <div className="pm-entry-signature">
        {sting?.sting && !filmFailed
          ? <video src={sting.sting} poster={sting.poster} muted autoPlay playsInline preload="none" onError={() => setFilmFailed(true)}/>
          : <span className="pm-entry-badge"/>}
        <span>PixelMint Studio MVS</span>
      </div>
      <div className="pm-entry-type">
        <Suspense fallback={<span className="pm-entry-static">{title}</span>}>
          <ParticleText text={title} color="#f2f5ec" highlightColor={accents[world]} highlightMode="motion"
            intro="gather" shape={world === 'arena' ? 'square' : 'circle'} trigger="mount"
            density={3} particleSize={1.7} scatter={135} gatherDuration={1250} stagger={260}
            clickBurst={false} pointerRepel={0} idleDrift={0} glow={false}
            fontFamily="Geist, Arial, sans-serif" fontWeight={750} fontSize="clamp(2.75rem,8vw,7rem)" style={{}}/>
        </Suspense>
      </div>
    </div>
    <button type="button" className="pm-entry-dismiss" aria-label="Skip intro" onClick={() => skip.current()}>Skip <X size={15} aria-hidden="true"/></button>
  </div>;
}
