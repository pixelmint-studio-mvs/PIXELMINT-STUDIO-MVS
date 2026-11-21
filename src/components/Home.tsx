import Link from 'next/link';
import { Plus, Grid2X2, ScanLine } from 'lucide-react';
import { Specimen } from './Specimen';
import { Label, Button, Pillars, Process, Team, Upcoming, Communities, Cta } from './Studio';
import { WorkGrid, FAQ, Identity } from './Explore';
import { studio, reasons } from '@/config/site';
import { stats } from '@/config/community';
import { ArchiveStrip, Testimonials, Arrival } from './StudioMotion';
export function Home() {
  const verified = stats.filter(x => x.verified);
  return <>
    <Arrival />
    <section className="hero">
      <div className="wrap hero-grid">
        <div className="hero-copy">
          <Label>PixelMint Studio · Media & visual systems</Label>
          <h1>Media, visuals,<br />and digital<br />products—<br /><em>Made to work<br />together.</em></h1>
          <p>{studio.positioning}</p>
          <div className="actions">
            <Button href="/contact">Start a project <Plus size={17} /></Button>
            <Button href="/work" secondary><Grid2X2 size={16} /> See the work</Button>
          </div>
        </div>
        <Specimen />
      </div>
      <div className="wrap hero-foot">
        <span><i /> Independent creative studio</span>
        <a href="#studio"><span className="scroll-icon" />Scroll to explore</a>
      </div>
    </section>
    <div className="ticker" aria-label="Studio capabilities">
      <div>{[0, 1, 2, 3].map(i => <div key={i} aria-hidden={i > 0}>{['Posters', 'Thumbnails', 'Social creatives', 'Brand identity', 'Websites', 'Apps', 'SaaS', 'Dashboards'].map(v => <span key={v}>
            {v}
            <b>✳</b>
          </span>)}</div>)}</div>
    </div>
    <div id="studio">
      <Identity />
    </div>
    <Pillars />
    <section className="section paper">
      <div className="wrap">
        <div className="heading-row">
          <div>
            <Label>Selected work</Label>
            <h2>From the studio.</h2>
          </div>
          <Link className="line-link" href="/work">View all work <Plus size={15} /></Link>
        </div>
        <WorkGrid compact />
      </div>
    </section>
    <Upcoming />
    <section className="section archive-band">
      <div className="wrap split">
        <div>
          <Label>Showcase</Label>
          <h2>The design<br />archive.</h2>
          <p>Posters, thumbnails, identities and campaign artwork from the studio.</p>
          <Button href="/showcase" secondary><ScanLine size={16} /> Open the archive</Button>
        </div>
        <ArchiveStrip />
      </div>
    </section>
    {verified.length > 0 && <section className="wrap section">{verified.map(x => <p key={x.name}>{x.value} {x.name}</p>)}</section>}
    <section className="section paper">
      <div className="wrap">
        <Label>Why PixelMint</Label>
        <h2>How we work.</h2>
        <div className="reasons">{reasons.map(([n, b]) => <article key={n}>
            <h3>{n}</h3>
            <p>{b}</p>
          </article>)}</div>
      </div>
    </section>
    <Process />
    <Communities />
    <Team />
    <Testimonials />
    <FAQ />
    <Cta />
  </>;
}
