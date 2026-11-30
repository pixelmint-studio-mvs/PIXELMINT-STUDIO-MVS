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
        matchMedia('(prefers-reduced-motion: reduce)').matches ||
        Boolean(window.location.hash)
      ) {
        node.dataset.stage = 'done';
        return;
      }
    } catch {
      node.dataset.stage = 'done';
      return;
    }

    let completed = false;
    node.dataset.stage = 'play';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        completed = true;
        node.dataset.stage = 'done';
        try {
          sessionStorage.setItem('pm-preloader-v1', '1');
        } catch {}
      }
    };
    window.addEventListener('keydown', onKeyDown);

    const leaveTimer = window.setTimeout(() => {
      try {
        sessionStorage.setItem('pm-preloader-v1', '1');
      } catch {}
      node.dataset.stage = 'leave';
    }, 820);

    const doneTimer = window.setTimeout(() => {
      completed = true;
      node.dataset.stage = 'done';
    }, 1080);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.clearTimeout(leaveTimer);
      window.clearTimeout(doneTimer);
      if (!completed) {
        node.dataset.stage = 'done';
      }
    };
  }, []);

  function skip() {
    const node = rootRef.current;
    if (node) node.dataset.stage = 'done';
    try {
      sessionStorage.setItem('pm-preloader-v1', '1');
    } catch {}
  }

  return (
    <div
      ref={rootRef}
      className="pm-preloader"
      data-stage="idle"
      role="status"
      aria-label="Loading PixelMint Studio MVS"
      onClick={skip}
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
        <button
          type="button"
          className="pm-preloader-skip"
          onClick={(e) => {
            e.stopPropagation();
            skip();
          }}
        >
          Skip intro
        </button>
      </div>
    </div>
  );
}
