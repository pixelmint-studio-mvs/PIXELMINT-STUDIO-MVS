'use client';

import Image from 'next/image';
import { useEffect, useRef } from 'react';
import { studio } from '@/config/site';
import './pavilion-hero.css';

const smoothstep = (t: number) => t * t * (3 - 2 * t);

function usePavilionCamera() {
  const heroRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const hero = heroRef.current;
    const stage = stageRef.current;
    if (!hero || !stage) return;

    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const pointer = matchMedia('(hover: hover) and (pointer: fine)');
    let frame = 0;
    let previous = 0;
    let visible = true;
    let targetX = 0;
    let targetY = 0;
    let x = 0;
    let y = 0;
    let targetTravel = 0;
    let travel = 0;

    const reset = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      previous = 0;
      targetX = targetY = x = y = targetTravel = travel = 0;
      ['--cam-x', '--cam-y', '--travel'].forEach(key => stage.style.removeProperty(key));
    };

    const readScrollTarget = () => {
      const heroRect = hero.getBoundingClientRect();
      const stageRect = stage.getBoundingClientRect();
      const headerHeight = parseFloat(getComputedStyle(stage).top) || 0;
      const runway = Math.max(0, heroRect.height - stageRect.height);
      if (runway <= 1) return 0;
      const raw = (headerHeight - heroRect.top) / runway;
      return smoothstep(Math.min(1, Math.max(0, raw)));
    };

    function draw(now: number) {
      frame = 0;
      if (!stage || !visible || document.hidden || reduced.matches) return;
      targetTravel = readScrollTarget();
      const elapsed = previous ? Math.min(now - previous, 60) : 16;
      previous = now;
      const pointerDamp = 1 - Math.exp(-elapsed / 95);
      const scrollDamp = 1 - Math.exp(-elapsed / 80);
      x += (targetX - x) * pointerDamp;
      y += (targetY - y) * pointerDamp;
      travel += (targetTravel - travel) * scrollDamp;

      stage.style.setProperty('--cam-x', x.toFixed(4));
      stage.style.setProperty('--cam-y', y.toFixed(4));
      stage.style.setProperty('--travel', travel.toFixed(4));

      if (
        Math.abs(targetX - x) +
          Math.abs(targetY - y) +
          Math.abs(targetTravel - travel) >
        0.0008
      ) {
        frame = requestAnimationFrame(draw);
      } else {
        previous = 0;
      }
    }

    function wake() {
      if (!frame && visible && !document.hidden && !reduced.matches) {
        frame = requestAnimationFrame(draw);
      }
    }

    function move(event: PointerEvent) {
      if (!stage || !pointer.matches || event.pointerType === 'touch' || reduced.matches) return;
      const rect = stage.getBoundingClientRect();
      targetX = Math.max(-1, Math.min(1, ((event.clientX - rect.left) / rect.width) * 2 - 1));
      targetY = Math.max(-1, Math.min(1, ((event.clientY - rect.top) / rect.height) * 2 - 1));
      wake();
    }

    function settle() {
      targetX = 0;
      targetY = 0;
      wake();
    }

    function refresh() {
      if (!stage) return;
      const active = visible && !document.hidden && !reduced.matches;
      stage.setAttribute('data-playing', String(active));
      if (active) wake();
      else reset();
    }

    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      refresh();
    });
    observer.observe(hero);
    stage.addEventListener('pointermove', move, { passive: true });
    stage.addEventListener('pointerleave', settle);
    window.addEventListener('scroll', wake, { passive: true });
    window.addEventListener('resize', wake, { passive: true });
    reduced.addEventListener('change', refresh);
    pointer.addEventListener('change', settle);
    document.addEventListener('visibilitychange', refresh);
    refresh();

    return () => {
      observer.disconnect();
      reset();
      stage.removeEventListener('pointermove', move);
      stage.removeEventListener('pointerleave', settle);
      window.removeEventListener('scroll', wake);
      window.removeEventListener('resize', wake);
      reduced.removeEventListener('change', refresh);
      pointer.removeEventListener('change', settle);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);

  return { heroRef, stageRef };
}

export function PavilionHero() {
  const { heroRef, stageRef } = usePavilionCamera();

  return (
    <section
      id="hero"
      ref={heroRef}
      className="pavilion-hero"
      aria-label="PixelMint Studio MVS"
    >
      <div ref={stageRef} className="pavilion-stage">
        <picture className="pavilion-sky" aria-hidden="true">
          <source media="(max-width: 650px)" srcSet="/hero/pavilion/cloud-panorama-mobile.webp"/>
          <Image src="/hero/pavilion/cloud-panorama.webp" width={1672} height={941} alt="" sizes="100vw" loading="eager"/>
        </picture>
        <div className="pavilion-copy">
          <h1>
            <span className="pavilion-line">
              <span>Where design</span>{' '}
            </span>
            <span className="pavilion-line">
              <span>meets technology.</span>
            </span>
          </h1>
          <p className="pavilion-tagline">{studio.tagline}</p>
        </div>

        <div className="pavilion-scene">
          <div className="pavilion-aura" aria-hidden="true" />
          <div className="pavilion-plate">
            <div className="pavilion-lens">
              <div className="pavilion-parallax">
                <div className="pavilion-float">
                  <picture>
                    <source
                      media="(max-width: 600px)"
                      srcSet="/hero/pavilion/botanical-island-800.webp 800w, /hero/pavilion/botanical-island.webp 1536w"
                      sizes="84vw"
                    />
                    <Image
                      src="/hero/pavilion/botanical-island.webp"
                      width={1536}
                      height={1024}
                      fetchPriority="high"
                      loading="eager"
                      alt="A floating moss island with miniature trees, rare ferns and exposed stone roots, flanked by two smaller islands above a sea of clouds."
                    />
                  </picture>
                </div>
              </div>
            </div>
          </div>
          <div className="pavilion-rays" aria-hidden="true" />
          <div className="pavilion-rock pavilion-rock-far" aria-hidden="true">
            <div>
              <Image src="/hero/pavilion/fern-rock.webp" alt="" width={343} height={349} />
            </div>
          </div>
          <div className="pavilion-rock pavilion-rock-near" aria-hidden="true">
            <div>
              <Image src="/hero/pavilion/mint-rock.webp" alt="" width={350} height={330} />
            </div>
          </div>
        </div>

        <div className="pavilion-frame" aria-hidden="true" />
      </div>
    </section>
  );
}
