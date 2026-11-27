'use client';

import { useEffect, useRef } from 'react';
import './preloader.css';

export function Preloader() {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = rootRef.current;
    if (!node) return;
    try {
      if (
        sessionStorage.getItem('pm-preloader-v1') ||
        matchMedia('(prefers-reduced-motion: reduce)').matches
      ) {
        return;
      }
      sessionStorage.setItem('pm-preloader-v1', '1');
    } catch {
      return;
    }

    node.dataset.stage = 'play';
    const leaveTimer = window.setTimeout(() => {
      node.dataset.stage = 'leave';
    }, 920);
    const doneTimer = window.setTimeout(() => {
      node.dataset.stage = 'done';
    }, 1180);

    return () => {
      window.clearTimeout(leaveTimer);
      window.clearTimeout(doneTimer);
    };
  }, []);

  function skip() {
    const node = rootRef.current;
    if (node) node.dataset.stage = 'done';
  }

  return (
    <div
      ref={rootRef}
      className="pm-preloader"
      data-stage="idle"
      role="status"
      aria-label="Loading PixelMint Studio MVS"
    >
      <div className="pm-preloader-inner">
        <div className="pm-preloader-mark" aria-hidden="true">
          <span className="pm-px pm-px-1" />
          <span className="pm-px pm-px-2" />
          <span className="pm-px pm-px-3" />
          <svg className="pm-leaf-glyph" viewBox="0 0 64 64" fill="none">
            <path
              d="M32 10C47 18 51 36 42 50C35 54 25 53 19 46C14 39 17 21 32 10Z"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
            <path
              d="M32 18V51"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
        </div>
        <div className="pm-preloader-word">
          <strong>PixelMint</strong>
          <span className="mono">STUDIO MVS</span>
        </div>
        <button type="button" className="pm-preloader-skip" onClick={skip}>
          Skip intro
        </button>
      </div>
    </div>
  );
}
