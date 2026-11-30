import Image from 'next/image';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { StudioCopy } from './StudioCopy';
import './about-studio-mark.css';

export function AboutStudioMark() {
  return <section className="about-mark" id="studio-mark" aria-labelledby="studio-mark-title">
    <div className="wrap about-mark-spread">
      <div className="about-mark-story">
        <h2 id="studio-mark-title">Why a <em>mint leaf?</em></h2>
        <p className="about-mark-lead"><StudioCopy slot="leaf">
          Look closely at our logo. On the left, a vein branches through a green leaf. On the right, three little squares sit beside it. You can read our name in the drawing before you read the wordmark.
        </StudioCopy></p>
        <dl>
          <div><dt>The leaf</dt><dd><StudioCopy slot="nature">The leaf is our way of showing support for nature. We chose to carry a living form into our digital work. Its curve, branching lines and shades of green give the studio a visual language we can return to.</StudioCopy></dd></div>
          <div><dt>The pixels</dt><dd><StudioCopy slot="pixels">The squares tell the other half of our story. A mark has to read on a small visiting card, hold its shape on a poster, and still feel familiar as an app icon. Working across those sizes is part of our craft.</StudioCopy></dd></div>
        </dl>
        <Link className="about-mark-link" href="/showcase/">Explore the design archive <ArrowUpRight size={16} aria-hidden="true" /></Link>
      </div>
      <figure className="about-mark-plate">
        <picture>
          <source media="(max-width: 640px)" srcSet="/editorial/print-desk-small.webp" />
          <Image src="/editorial/print-desk.webp" width={1536} height={1024} sizes="(max-width: 800px) 100vw, 51vw"
            alt="An emerald glass leaf and three glass pixels resting on a lime-green PixelMint print." />
        </picture>
        <figcaption>
          <Image src="/brand/pms-logo.png" width={64} height={64} alt="PixelMint Studio MVS circular logo" />
          <span>Our studio mark<small>Mint leaf and three pixels, in print and glass.</small></span>
        </figcaption>
      </figure>
    </div>
  </section>;
}
