'use client';

import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import './explore-services-button.css';

export function ExploreServicesButton() {
  return (
    <Link 
      href="/services" 
      className="pixelmint-explore-btn" 
      aria-label="Explore studio services and capabilities"
    >
      {/* Precision Caliper Corner Pins */}
      <span className="exp-caliper exp-tl" aria-hidden="true" />
      <span className="exp-caliper exp-tr" aria-hidden="true" />
      <span className="exp-caliper exp-bl" aria-hidden="true" />
      <span className="exp-caliper exp-br" aria-hidden="true" />

      {/* Ambient Phosphor Scanline Sheen */}
      <span className="exp-sheen" aria-hidden="true" />

      {/* Left: PixelMint Interactive 3x3 Pixel Matrix */}
      <div className="exp-pixel-matrix" aria-hidden="true">
        <span className="exp-px px-1" />
        <span className="exp-px px-2" />
        <span className="exp-px px-3" />
        <span className="exp-px px-4" />
        <span className="exp-px px-5" />
        <span className="exp-px px-6" />
        <span className="exp-px px-7" />
        <span className="exp-px px-8" />
        <span className="exp-px px-9" />
      </div>

      {/* Center: Dual-Layer Mechanical Rolling Text */}
      <div className="exp-content">
        <div className="exp-roller" aria-hidden="true">
          {/* Default Layer (Rolls Up on Hover) */}
          <div className="exp-row exp-row-default">
            <span className="exp-title">Explore services</span>
            <span className="exp-meta">04 Core Disciplines</span>
          </div>
          {/* Active Layer (Rolls In from Below on Hover) */}
          <div className="exp-row exp-row-hover">
            <span className="exp-title exp-title-accent">Explore services</span>
            <span className="exp-meta exp-meta-accent">Visual · Web · Apps · SaaS</span>
          </div>
        </div>
      </div>

      {/* Right: Kinetic Directional Arrow Capsule */}
      <div className="exp-arrow-capsule" aria-hidden="true">
        <div className="exp-arrow-track">
          <span className="exp-arrow arrow-default">
            <ArrowUpRight size={15} strokeWidth={2.2} />
          </span>
          <span className="exp-arrow arrow-hover">
            <ArrowUpRight size={15} strokeWidth={2.2} />
          </span>
        </div>
      </div>
    </Link>
  );
}

export default ExploreServicesButton;
