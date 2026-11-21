import { ShowcaseTrail } from './ShowcaseTrail';
import { PavilionHero } from './PavilionHero';
import './home-cover.css';
import { SelectedSites } from './SelectedSites';
import { Label, Pillars, Process, Team, Upcoming, Communities, Cta } from './Studio';
import { FAQ, Identity } from './Explore';
import { reasons } from '@/config/site';
import { stats } from '@/config/community';
import { Testimonials, Arrival } from './StudioMotion';
export function Home() {
  const verified = stats.filter(x => x.verified);
  return <div className="home-edition">
    <Arrival />
    <PavilionHero />
    <SelectedSites />
    <Pillars />
    <ShowcaseTrail />
    <div id="studio"><Identity /></div>
    <Team />
    <Upcoming />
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
    <Testimonials />
    <FAQ />
    <Cta />
  </div>;
}
