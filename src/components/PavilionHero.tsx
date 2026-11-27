'use client';

import Image from 'next/image';
import Link from 'next/link';
import { ArrowDown, Pause, Play } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { studio } from '@/config/site';
import './pavilion-hero.css';

const views = [
  { id: 'island', label: 'Island', lines: ['Where design', 'meets technology.'] },
  { id: 'pavilion', label: 'Pavilion', lines: ['Brand identities.', 'Digital experiences.'] }
] as const;
type CameraView = typeof views[number]['id'];

// The photograph fixes the horizon. Only the apparent displacement changes with depth.
function useCamera(paused: boolean) {
  const stage = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = stage.current;
    if (!node) return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const pointer = matchMedia('(hover: hover) and (pointer: fine)');
    let frame = 0, previous = 0, visible = true;
    let targetX = 0, targetY = 0, x = 0, y = 0, travel = 0;
    const reset = () => {
      cancelAnimationFrame(frame); frame = 0; previous = 0;
      targetX = targetY = x = y = travel = 0;
      ['--cam-x','--cam-y','--travel'].forEach(key => node.style.removeProperty(key));
    };
    function draw(now: number) {
      frame = 0;
      if (!node || !visible || document.hidden || paused || reduced.matches) return;
      const rect = node.getBoundingClientRect();
      const targetTravel = Math.min(1, Math.max(0, -rect.top / Math.max(rect.height, 1)));
      const elapsed = previous ? Math.min(now - previous, 60) : 16;
      previous = now;
      const damping = 1 - Math.exp(-elapsed / 125);
      x += (targetX - x) * damping;
      y += (targetY - y) * damping;
      travel += (targetTravel - travel) * damping;
      node.style.setProperty('--cam-x', x.toFixed(4));
      node.style.setProperty('--cam-y', y.toFixed(4));
      node.style.setProperty('--travel', travel.toFixed(4));
      if (Math.abs(targetX-x) + Math.abs(targetY-y) + Math.abs(targetTravel-travel) > .001) {
        frame = requestAnimationFrame(draw);
      } else previous = 0;
    }
    function wake() {
      if (!frame && visible && !document.hidden && !paused && !reduced.matches) frame = requestAnimationFrame(draw);
    }
    function move(event: PointerEvent) {
      if (!node || !pointer.matches || event.pointerType === 'touch' || paused || reduced.matches) return;
      const rect = node.getBoundingClientRect();
      targetX = Math.max(-1, Math.min(1, (event.clientX-rect.left)/rect.width*2-1));
      targetY = Math.max(-1, Math.min(1, (event.clientY-rect.top)/rect.height*2-1));
      wake();
    }
    function settle() { targetX = targetY = 0; wake(); }
    function refresh() {
      if (!node) return;
      const active = visible && !document.hidden && !paused && !reduced.matches;
      node.setAttribute('data-playing', String(active));
      if (active) wake(); else reset();
    }
    const observer = new IntersectionObserver(([entry]) => {visible=entry.isIntersecting; refresh();});
    observer.observe(node);
    node.addEventListener('pointermove', move, {passive:true});
    node.addEventListener('pointerleave', settle);
    window.addEventListener('scroll', wake, {passive:true});
    reduced.addEventListener('change',refresh);
    pointer.addEventListener('change',settle);
    document.addEventListener('visibilitychange',refresh);
    refresh();
    return () => {
      observer.disconnect(); reset();
      node.removeEventListener('pointermove',move); node.removeEventListener('pointerleave',settle);
      window.removeEventListener('scroll',wake); reduced.removeEventListener('change',refresh);
      pointer.removeEventListener('change',settle); document.removeEventListener('visibilitychange',refresh);
    };
  },[paused]);
  return stage;
}

export function PavilionHero() {
  const [view,setView] = useState<CameraView>('island');
  const [paused,setPaused] = useState(false);
  const stage = useCamera(paused);
  const shot = views.find(v=>v.id===view)!;
  return <section id="hero" className="pavilion-hero" data-view={view} data-paused={paused} aria-label="PixelMint Studio MVS">
    <div ref={stage} className="pavilion-stage">
      <div className="pavilion-copy">
        <h1 key={view}>{shot.lines.map((line,i)=><span className="pavilion-line" key={line}><span>{line}</span>{i===0?' ':null}</span>)}</h1>
        <p className="pavilion-tagline">{studio.tagline}</p>
      </div>
      <div className="pavilion-scene">
        <div className="pavilion-plate">
          <div className="pavilion-lens"><div className="pavilion-parallax"><div className="pavilion-float">
            <picture>
              <source media="(max-width: 600px)" srcSet="/hero/pavilion/pavilion-900.webp 900w, /hero/pavilion/pavilion-1376.webp 1376w" sizes="195vw"/>
              <Image src="/hero/pavilion/pavilion-1376.webp" width={1376} height={768} fetchPriority="high" loading="eager"
                alt="A glass design studio with a cantilevered roof on a floating, tree-lined island above the clouds."/>
            </picture>
          </div></div></div>
        </div>
        <div className="pavilion-rays" aria-hidden="true"/>
        <div className="pavilion-rock pavilion-rock-far" aria-hidden="true"><div><Image src="/hero/pavilion/fern-rock.webp" alt="" width={343} height={349}/></div></div>
        <div className="pavilion-rock pavilion-rock-near" aria-hidden="true"><div><Image src="/hero/pavilion/mint-rock.webp" alt="" width={350} height={330}/></div></div>
      </div>
      <div className="pavilion-frame" aria-hidden="true"/>
    </div>
    <div className="pavilion-dock">
      <div className="pavilion-actions">
        <Link className="pavilion-project" href="/contact/">Start a project</Link>
        <Link className="pavilion-work" href="/work/">View projects</Link>
      </div>
      <a className="pavilion-scroll" href="#selected-work" aria-label="Scroll to selected work"><ArrowDown size={17} aria-hidden="true"/></a>
      <div className="pavilion-controls">
        <div className="pavilion-switch" role="group" aria-label="Camera view">
          {views.map(v=><button key={v.id} type="button" aria-pressed={v.id===view} onClick={()=>setView(v.id)}>{v.label}</button>)}
        </div>
        <button className="pavilion-motion" type="button" aria-pressed={paused} aria-label="Pause scene motion"
          title={paused?'Resume scene motion':'Pause scene motion'} onClick={()=>setPaused(!paused)}>
          {paused?<Play size={15} aria-hidden="true"/>:<Pause size={15} aria-hidden="true"/>}
        </button>
      </div>
    </div>
  </section>;
}
