'use client';

import { Sparkles } from 'lucide-react';
import { PixelatedImageTrail } from './PixelatedImageTrail';
import { ArchiveStrip } from './StudioMotion';
import { trailShowcaseImages } from '@/config/showcase-trail-images';
import './showcase-trail.css';

export function ShowcaseTrail() {
  return (
    <section className="showcase-trail-section" id="showcase-trail" aria-label="Interactive Showcase Trail">
      <div className="showcase-trail-ambient" aria-hidden="true" />

      <div className="wrap">
        {/* Editorial Section Header */}
        <header className="showcase-trail-header">
          <div>
            <div className="showcase-trail-kicker">
              <span className="showcase-trail-kicker-dot" />
              <span>The Design Archive · Interactive Showcase</span>
            </div>
            <h2>
              Every pixel has a <em>history.</em>
            </h2>
          </div>

          <div className="showcase-trail-meta">
            <p>
              Glide your cursor or touch across the interactive canvas below to pull brand identities, campaign posters, and visiting cards from our studio design archive.
            </p>
          </div>
        </header>

        {/* Interactive Canvas Stage */}
        <div className="showcase-trail-canvas-stage">
          <div className="showcase-trail-mesh" aria-hidden="true" />

          {/* Caliper Corner Pins */}
          <span className="showcase-corner-pin pin-tl" aria-hidden="true" />
          <span className="showcase-corner-pin pin-tr" aria-hidden="true" />
          <span className="showcase-corner-pin pin-bl" aria-hidden="true" />
          <span className="showcase-corner-pin pin-br" aria-hidden="true" />

          {/* Background Prompt / Watermark */}
          <div className="showcase-trail-watermark" aria-hidden="true">
            <div className="showcase-trail-watermark-icon">
              <Sparkles size={22} />
            </div>
            <h3>Glide &amp; Move Cursor to Trail Works</h3>
            <p>Logos, Posters &amp; Visiting Cards · Sliced Reveal</p>
          </div>

          {/* The Pixelated Image Trail Component */}
          <PixelatedImageTrail
            images={trailShowcaseImages}
            slices={5}
            imageSize={220}
            spawnThreshold={36}
            smoothing={0.28}
            config={{
              imageLifespan: 1400,
              inDuration: 300,
              outDuration: 420,
              staggerIn: 18,
              staggerOut: 14,
              slideDuration: 1000,
              slideEasing: "cubic-bezier(0.16, 1, 0.3, 1)",
              easing: "cubic-bezier(0.22, 1, 0.36, 1)"
            }}
          />

          {/* Bottom HUD Bar */}
          <div className="showcase-trail-hud">
            <span className="showcase-trail-hud-left">
              REF · 2026.SHOWCASE.TRAIL // CURATED DESIGN ARCHIVE
            </span>
            <span className="showcase-trail-hud-status">
              <span className="hud-status-dot" /> ACTIVE CANVAS
            </span>
          </div>
        </div>

        {/* Accessible 24-Piece Scrollable Design Archive Strip */}
        <ArchiveStrip />
      </div>
    </section>
  );
}

export default ShowcaseTrail;
