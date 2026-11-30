'use client';

import { useEffect, useRef } from 'react';
import { useMotionAllowed } from './VideoTile';

type StudioFilmProps = {
  mp4: string;
  webm?: string;
  poster?: string;
  width: number;
  height: number;
  description: string;
};

export function StudioFilm({ mp4, webm, poster, width, height, description }: StudioFilmProps) {
  const ref = useRef<HTMLVideoElement>(null);
  const started = useRef(false);
  const allowAutoplay = useMotionAllowed();

  useEffect(() => {
    const player = ref.current;
    if (!player || !allowAutoplay || started.current || !('IntersectionObserver' in window)) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.intersectionRatio < 0.35) return;
      observer.disconnect();
      if (started.current || !player.paused || player.ended) return;
      started.current = true;
      player.muted = true;
      void player.play().catch(() => { player.muted = false; });
    }, { threshold: 0.35 });
    observer.observe(player);
    return () => observer.disconnect();
  }, [allowAutoplay]);

  return <video className="about-studio-film" ref={ref} width={width} height={height}
    poster={poster} controls playsInline preload="metadata" aria-label={'PixelMint Studio film. ' + description}
    onPlay={() => { started.current = true; }}>
    <source src={mp4} type="video/mp4" />
    {webm && <source src={webm} type="video/webm" />}
    <a href={mp4}>Watch the PixelMint Studio film</a>
  </video>;
}
