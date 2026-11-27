import { Preloader } from './Preloader';
import { ShowcaseTrail } from './ShowcaseTrail';
import { PavilionHero } from './PavilionHero';
import './home-cover.css';
import { SelectedSites } from './SelectedSites';
import { Pillars, Process, ServiceTicker, Team, Upcoming, Communities, Cta } from './Studio';
import { StudioStudies } from './StudioStudies';
import { StudioFilms } from './Editorial';
import { WhyPixelMint } from './WhyPixelMint';
import { FAQ, Identity } from './Explore';
import { stats } from '@/config/community';
import { Testimonials, Arrival } from './StudioMotion';

export function Home() {
  const verified = stats.filter(x => x.verified);
  return <div className="home-edition">
    <Preloader />
    <Arrival />
    <PavilionHero />
    <ServiceTicker />
    <SelectedSites />
    <Pillars />
    <ShowcaseTrail />
    <div id="studio"><Identity /></div>
    <Upcoming />
    <StudioStudies />
    <Team />
    {verified.length > 0 && <section className="wrap section">{verified.map(x => <p key={x.name}>{x.value} {x.name}</p>)}</section>}
    <WhyPixelMint />
    <Communities />
    <Process />
    <StudioFilms />
    <Testimonials />
    <FAQ />
    <Cta />
  </div>;
}
