import Link from 'next/link';
import Image from 'next/image';
import { Plus } from 'lucide-react';
import { projects, upcoming } from '@/config/projects';
import { services, studio } from '@/config/site';
import { pricing } from '@/config/community';
import { Intro, Label, Button, MediaSlot, Cta, Upcoming, Team, ProjectArt, ProjectCard } from './Studio';
import { Compare, FAQ, Gallery, Identity, WorkGrid } from './Explore';
import { Planner } from './Planner';
import { CommunityPage } from './Community';
export function Pages({
  path
}: {
  path: string;
}) {
  if (path.endsWith('privacy') || path.endsWith('terms')) return <Legal path={path} />;
  if (path === 'work') return <>
    <Intro label="Studio / Work" title="Selected work." body="Studio collaborations, creator portfolios and independent concept studies." />
    <section className="paper section">
      <div className="wrap">
        <WorkGrid />
      </div>
    </section>
    <Upcoming />
    <Cta />
  </>;
  if (path === 'work/archi-draft') return <>
    <Intro label="Upcoming / In development" title="ARCHI DRAFT." body={upcoming.description} />
    <section className="section paper">
      <div className="wrap">
        <MediaSlot file="projects/archi-draft.webp" alt="ARCHI DRAFT product preview" className="feature-slot" />
        <div className="reasons">{[['CAD workflows', 'Drafting workflows for an architectural studio.'], ['Student Academy', 'A learning space within the platform for students.'], ['PIXMINT BOT 2.0', 'An integrated AI assistant for CAD knowledge and contextual guidance.']].map(([n, b]) => <article key={n}>
            <h3>{n}</h3>
            <p>{b}</p>
          </article>)}</div>
        <Link className="line-link" href="/work">Back to selected work</Link>
      </div>
    </section>
    <Cta />
  </>;
  if (path.startsWith('work/')) {
    const p = projects.find(v => v.slug === path.slice(5))!;
    return <>
    <Intro label={'Work / ' + p.kind} title={p.name + '.'} body={p.description} />
    <section className="section paper">
      <div className="wrap">
        <div className={'case-art' + (p.gallery ? ' live-case-art' : '')}>
          <ProjectArt project={p} />
        </div>
        <div className="split case-info">
          <div>
            <Label>Project overview</Label>
            <h2>{p.concept ? 'Concept study.' : 'Project notes.'}</h2>
          </div>
          <div>
            <p className="lede">{p.context}</p>
            <dl className="review">
              <div>
                <dt>Classification</dt>
                <dd>{p.kind}</dd>
              </div>
              <div>
                <dt>Focus</dt>
                <dd>{p.categories.join(' · ')}</dd>
              </div>
              {p.tech && <div>
                <dt>Technology</dt>
                <dd>{p.tech.join(' · ')}</dd>
              </div>}
            </dl>
            <div className="actions">
              {p.url && <a className="button secondary" href={p.url} target="_blank" rel="noreferrer">{p.gallery ? 'Visit live website' : 'Visit portfolio'}</a>}
              <Button href="/contact">Start a similar project</Button>
            </div>
          </div>
        </div>
        {p.gallery && <figure className="case-gallery">
          <picture>
            <source media="(max-width:700px)" srcSet={'/' + p.gallery.replace('.webp', '-small.webp')} />
            <Image src={'/' + p.gallery} width={1432} height={895} alt={p.galleryCaption || p.name} />
          </picture>
          <figcaption>{p.galleryCaption}</figcaption>
        </figure>}
        <h2 className="smaller">Related work.</h2>
        <div className="project-grid">{projects.filter(v => v.slug !== p.slug).slice(0, 2).map(x => <ProjectCard p={x} key={x.slug} />)}</div>
      </div>
    </section>
  </>;
  }
  if (path === 'showcase') return <>
    <Intro label="Studio / Showcase" title="The design archive." body="A collection of visual ideas, identities and creative work." />
    <section className="wrap below">
      <Gallery />
    </section>
    <Cta />
  </>;
  if (path === 'services') return <>
    <Intro label="Studio / Services" title="Creative thinking. Digital execution." body="One creative and digital studio for visual communication, websites, applications and connected digital products.">
      <div className="actions">
        <Button href="/contact">Start a project <Plus size={16} /></Button>
        <Button href="#service-list" secondary>Explore services</Button>
      </div>
    </Intro>
    <section id="service-list" className="paper section">
      <div className="wrap">{services.map((s, i) => <article id={s.slug} key={s.slug} className="service-row">
          <div>
            <Label>Service {String(i + 1).padStart(2, '0')}</Label>
            <h2>{s.name}</h2>
            <p>{s.body}</p>
            <div className="actions">
              <Button href={'/contact?service=' + encodeURIComponent(s.short)}>Discuss this service</Button>
              <Link className="line-link" href={'/work?filter=' + encodeURIComponent(s.category)}>See examples</Link>
            </div>
          </div>
          <div>
            <h3>What we can deliver</h3>
            <ul>{s.offers.map(n => <li key={n}>{n}</li>)}</ul>
            <p><b>For</b> {s.for.toLowerCase()}.</p>
            <p><b>Typical output</b> · {s.out}.</p>
          </div>
        </article>)}</div>
    </section>
    <section className="section wrap">
      <Compare />
      <div className="pricing">
        <Label>Project pricing</Label>
        <h2>{pricing.verified ? String(pricing.price) : 'Let’s discuss your project.'}</h2>
        <p>Share your scope and priorities so the studio can prepare a proposal.</p>
        <Button href="/contact">Plan your project</Button>
      </div>
    </section>
  </>;
  if (path === 'about') return <>
    <Intro label="About PixelMint" title="One studio. Many creative possibilities." body="PixelMint Studio MVS helps creators, businesses and startups build their presence through visual design and digital products." />
    <Identity />
    <section className="section wrap">
      <Label>Studio direction</Label>
      <div className="community-grid">
        <article>
          <h2>Mission.</h2>
          <p>Help people and organisations communicate their ideas through thoughtful visual design and useful digital products.</p>
        </article>
        <article>
          <h2>Vision.</h2>
          <p>Build a creative and technology-driven studio where design and digital systems work together.</p>
        </article>
      </div>
    </section>
    <Team />
    <Cta />
  </>;
  if (path === 'contact') return <>
    <Intro label="Studio / Project planner" title="Let’s talk about what you’re building." body="Tell us about your idea. We’ll use the details to understand your requirements and discuss the next steps." />
    <section className="paper section">
      <div className="wrap">
        <Planner />
      </div>
    </section>
    <section className="section wrap">
      <Label>Direct contact</Label>
      <h2>Talk to the studio.</h2>
      <div className="actions contact-actions">
        <a className="button secondary" href={'mailto:' + studio.email}>{studio.email}</a>
        <a className="button secondary" href={studio.whatsapp} target="_blank" rel="noreferrer">WhatsApp</a>
        <a className="button secondary" href={studio.linkedin} target="_blank" rel="noreferrer">LinkedIn</a>
        {studio.instagramVerified && <a className="button secondary" href={studio.instagram} target="_blank" rel="noreferrer">Instagram</a>}
      </div>
    </section>
  </>;
  return <CommunityPage path={path} />;
}
function Legal({
  path
}: {
  path: string;
}) {
  const society = path.startsWith('society'),
    privacy = path.endsWith('privacy');
  const items = privacy ? [['Information you provide', society ? 'Applications, course progress and assessments are handled through the Society services enabled for your intake.' : 'The project planner keeps your draft in the current page while you review it. You choose when to share it with the studio.'], ['How information is used', society ? 'Student records support registration, learning access and assessment. Certificate verification displays only the approved public fields.' : 'The studio uses enquiry details to understand your requirements and communicate about the project.'], ['External services', 'Email, WhatsApp, social links and any connected student services open with their own privacy practices. The studio site does not add advertising trackers.'], ['Access and corrections', 'Contact the studio to ask about information you have shared or request a correction.']] : [['Using the site', 'The studio portfolio provides information about services, work and community programmes.'], ['Creative work', 'Portfolio and community work is shown for viewing. Contact the rights holder for permission before reusing it.'], [society ? 'Course participation' : 'Project scope', society ? 'Each intake specifies its own admission and assessment details. Follow the published course requirements and respect other learners.' : 'Deliverables, fees, revisions, timing and maintenance are agreed in the individual project proposal.'], ['Questions', 'Contact the studio to discuss an enquiry or request clarification before proceeding.']];
  return <>
    <Intro label={society ? 'PixelMint Society' : 'PixelMint Studio'} title={privacy ? 'Privacy notice.' : 'Terms of use.'} body="Studio draft for review." />
    <section className="section paper">
      <div className="wrap policy-grid">
        {items.map(([n, b]) => <article key={n}>
          <h2>{n}</h2>
          <p>{b}</p>
        </article>)}
        <a className="line-link" href={'mailto:' + studio.email}>{studio.email}</a>
      </div>
    </section>
  </>;
}
export { FAQ };
