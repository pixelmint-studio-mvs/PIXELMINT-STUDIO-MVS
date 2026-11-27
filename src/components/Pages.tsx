import Link from 'next/link';
import Image from 'next/image';
import { Plus } from 'lucide-react';
import { projects, upcoming } from '@/config/projects';
import { services, studio } from '@/config/site';
import { pricing } from '@/config/community';
import { Intro, Label, Button, MediaSlot, Cta, Upcoming, Team, ProjectArt, ProjectCard } from './Studio';
import { Compare, FAQ, Identity, WorkGrid } from './Explore';
import { Planner } from './Planner';
import { CommunityPage } from './Community';
import { DigitalInvitations } from './DigitalInvitations';
import { StudioDesk } from './programmes/StudioDesk';
import { StudioSting } from './media/StudioSting';
import { getMedia } from '@/lib/catalog';

function AboutSting() {
  const [film] = getMedia({ role: 'studio-sting', limit: 1 });
  return film?.sting && film.poster ? <StudioSting src={film.sting} poster={film.poster} /> : null;
}
export function Pages({
  path
}: {
  path: string;
}) {
  if (path.endsWith('privacy') || path.endsWith('terms')) return <Legal path={path} />;
  if (path === 'studio/review') return <StudioDesk/>;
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
  if (path === 'work/digital-invitations') return <DigitalInvitations />;
  if (path.startsWith('work/')) {
    const rawSlug = path.slice(5);
    const slug = rawSlug === 'archi-draft' ? 'archidraft' : rawSlug;
    const p = projects.find(v => v.slug === slug);
    if (!p) return null;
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
    <Intro label="About PixelMint" title="One studio. Many creative possibilities." body="PixelMint Studio MVS helps creators, businesses and startups build their presence through visual design and digital products."><AboutSting /></Intro>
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
  const items = privacy ? [
    ['Information you provide', society ? 'Applications, entrance exam responses, course progress and assessments are stored strictly to administer your participation in PixelMint Society.' : 'The project planner keeps your draft in the current page while you review it. You choose whether to open an email draft, message on WhatsApp, or send the brief when an endpoint is configured.'],
    ['How information is used', society ? 'Student records support registration, identity verification, course access keys, assessments and certificate issuance. Public certificate verification displays only the approved public fields and validity status.' : 'The studio uses enquiry details solely to understand your scope, prepare proposals and communicate about your project.'],
    ...(!society ? [['Team applications', 'Role applications submitted through the studio roster modal are transmitted only for review of creative or technical collaboration enquiries with PixelMint Studio.']] : []),
    ['Retention & external services', 'Enquiries, student records and certificates are retained only as long as required for active communication, learning verification or studio records. Third-party services such as email or WhatsApp open under their own policies; this site does not embed third-party ad trackers.'],
    ['Access and corrections', 'Contact the studio to ask about information you have shared, or to request updates, correction or removal where applicable.']
  ] : [
    ['Using the site', 'The studio portfolio provides information about services, work and community programmes. Availability, intakes and scope are confirmed directly by the studio.'],
    ['Creative work', 'Portfolio work, invitations and showcase pieces are displayed for viewing. Contact the rights holder before reproducing or redistributing any artwork.'],
    [society ? 'Course participation' : 'Project scope', society ? 'Each Society intake publishes its syllabus, assessment rules and completion criteria. Certificates reflect programme completion and do not constitute formal government accreditation unless separately stated.' : 'Deliverables, pricing, revisions, launch schedules and ongoing maintenance are confirmed per project proposal.'],
    ['Questions & review status', 'This legal notice is a draft awaiting formal legal review. Contact the studio for clarifications prior to proceeding.']
  ];
  return <>
    <Intro label={society ? 'PixelMint Society' : 'PixelMint Studio'} title={privacy ? 'Privacy notice.' : 'Terms of use.'} body="Studio draft for review — pending formal legal review." />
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
