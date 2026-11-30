import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { StudioCopy } from './StudioCopy';
import { PixelatedImageTrail } from './PixelatedImageTrail';
import './showcase-trail.css';

export function ShowcaseTrail({ sources }: { sources: string[] }) {
  if (!sources.length) return null;
  return (
    <section className="archive-folio" id="showcase-trail" aria-labelledby="folio-heading">
      <PixelatedImageTrail sources={sources} />
      <div className="folio-intro">
        <h2 id="folio-heading"><StudioCopy slot="trail">Every pixel has a <em>history.</em></StudioCopy></h2>
        <p className="folio-instruction">
          <span className="folio-mouse">Move across the canvas to reveal the studio archive.</span>
          <span className="folio-touch">Tap anywhere on the canvas to reveal a piece.</span>
        </p>
        <Link className="folio-link" href="/showcase/">Explore the archive <ArrowUpRight size={17} aria-hidden="true" /></Link>
      </div>
    </section>
  );
}
