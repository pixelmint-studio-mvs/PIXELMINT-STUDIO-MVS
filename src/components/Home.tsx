import { StudioEvent } from './StudioEvent';
import { Preloader } from './Preloader';
import { ShowcaseTrail } from './ShowcaseTrail';
import { getMedia } from '@/lib/catalog';
import { PavilionHero } from './PavilionHero';
import './home-cover.css';
import { SelectedSites } from './SelectedSites';
import { Pillars, Process, ServiceTicker, Team, Upcoming, Communities, Cta } from './Studio';
import { WhyPixelMint } from './WhyPixelMint';
import { FAQ, Identity } from './Explore';
import { Testimonials, StudioStatistics, Arrival } from './StudioMotion';

export function Home() {
  const groups: Record<'posters' | 'logos' | 'cards', string[]> = { posters: [], logos: [], cards: [] };
  for (const item of getMedia()) {
    const kind = item.role === 'society-logo' ? 'logos' : item.category;
    if (kind !== 'posters' && kind !== 'logos' && kind !== 'cards') continue;
    const image = item.srcset.webp.find(size => size.width >= 450) ?? item.srcset.webp.at(-1);
    if (image) groups[kind].push(image.url);
  }
  // Space the smaller collections throughout the deck, including its first three prints.
  const sources = Object.values(groups)
    .flatMap(group => group.map((src, index) => ({ src, position: index / group.length })))
    .sort((a, b) => a.position - b.position)
    .map(item => item.src);
  return <div className="home-edition">
    <Preloader />
    <Arrival />
    <PavilionHero />
    <ServiceTicker />
    <StudioEvent />
    <SelectedSites />
    <Pillars />
    <ShowcaseTrail sources={sources} />
    <div id="studio"><Identity /></div>
    <Upcoming />
    <WhyPixelMint />
    <Team />
    <StudioStatistics />
    <Process />
    <Communities />
    <Testimonials />
    <FAQ />
    <Cta />
  </div>;
}
