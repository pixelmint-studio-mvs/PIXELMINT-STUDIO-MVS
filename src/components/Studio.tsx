import { StudioCopy } from './StudioCopy';
import Link from 'next/link';
import Image from 'next/image';
import { ArrowUpRight, BookOpen, Plus, MessagesSquare, Trophy } from 'lucide-react';
import { studio, services, steps } from '@/config/site';
import { upcoming, type Project } from '@/config/projects';
import { media } from '@/lib/media';
import { ExploreServicesButton } from './ExploreServicesButton';
import { InvitationCovers } from './DigitalInvitations';
import './community-invite.css';
export function Mark() {
  return <span aria-hidden="true" className="pixels">
    <i />
    <i />
    <i />
  </span>;
}
const tickerItems = ['Posters', 'Thumbnails', 'Social creatives', 'Brand identity', 'Websites', 'Apps', 'SaaS', 'Dashboards'];
export function ServiceTicker() {
  return <div className="ticker" aria-label="Studio capabilities">
    <div>{[0, 1, 2, 3].map(i => <div key={i} aria-hidden={i > 0 || undefined}>{tickerItems.map(v => <span key={v}>
      {v}
      <b aria-hidden="true">✳</b>
    </span>)}</div>)}</div>
  </div>;
}
export function Label({
  children
}: {
  children: React.ReactNode;
}) {
  return <div className="label mono">
    <Mark />
    {children}
  </div>;
}
export function Button({
  href,
  children,
  secondary = false
}: {
  href: string;
  children: React.ReactNode;
  secondary?: boolean;
}) {
  return <Link className={'button ' + (secondary ? 'secondary' : 'primary')} href={href}>{children}</Link>;
}
export function Intro({
  label,
  title,
  body,
  children
}: {
  label: string;
  title: string;
  body?: string;
  children?: React.ReactNode;
}) {
  return <section className="intro wrap">
    <Label>{label}</Label>
    <h1><StudioCopy slot="title">{title}</StudioCopy></h1>
    {body && <p><StudioCopy slot="intro">{body}</StudioCopy></p>}
    {children}
  </section>;
}
export function Cta() {
  return <section className="closing">
    <div className="wrap">
      <Label>Start a conversation</Label>
      <h2>Have an idea?<br /><em>Let’s build it.</em></h2>
      <div className="actions">
        <Button href="/contact">Start a project <Plus size={17} /></Button>
        <a href={studio.whatsapp} target="_blank" rel="noreferrer" className="button secondary"><MessagesSquare size={17} /> Talk on WhatsApp</a>
      </div>
    </div>
  </section>;
}

export function MediaSlot({
  file,
  alt = '',
  className = ''
}: {
  file: string;
  alt?: string;
  className?: string;
}) {
  return <div className={'media-slot ' + className}>{media.includes(file) ? <Image src={'/' + file} alt={alt} fill sizes="(max-width:700px) 100vw, 50vw" className="cover" /> : <span className="slot-corners" aria-hidden="true" />}</div>;
}
export function ProjectArt({
  project: p
}: {
  project: Project;
}) {
  if (p.slug === 'digital-invitations') return <InvitationCovers />;
  return p.concept ? <div className={'concept-art art-' + p.slug} aria-hidden="true">{p.slug === 'form-supply' ? <>
      <small>FORM / SUPPLY</small>
      <b>Form.</b>
      <span className="form-object" />
    </> : p.slug === 'signal-session' ? <>
      <small>PROGRAMME STUDY</small>
      <b>SIGNAL<br />SESSION</b>
      <span className="signal-orbit" />
    </> : <>
      <small>FIELDWORK</small>
      <div className="microboard">{['Plan', 'Make', 'Review'].map(x => <div key={x}>
          <small>{x}</small>
          <i />
          <i />
          <i />
        </div>)}</div>
    </>}</div> : <MediaSlot file={p.media || 'projects/' + p.slug + '.webp'} alt={p.name + ' project preview'} />;
}
export function ProjectCard({
  p
}: {
  p: Project;
}) {
  return <Link href={'/work/' + p.slug} className="project-card">
    <ProjectArt project={p} />
    <div className="card-meta mono">
      {p.kind}
      <span>{p.categories[0]}</span>
    </div>
    <h3>{p.name}</h3>
    <p>{p.description}</p>
  </Link>;
}
export function Upcoming() {
  return <section className="section surface" id="upcoming-projects" aria-label="Upcoming projects">
    <div className="wrap upcoming">
      <div>
        <Label>Upcoming projects</Label>
        <h2>ARCHI<br /><em>DRAFT.</em></h2>
      </div>
      <div>
        <span className="status mono">
          <i />
          {upcoming.status}
        </span>
        <p>{upcoming.description}</p>
        <Button href="/work/archi-draft" secondary>Explore the project <Plus size={15} /></Button>
      </div>
      <ul className="upcoming-list" aria-label="More upcoming projects">
        <li className="upcoming-bot">
          <Image src="/projects/pixmint-bot-mascot.webp" width={96} height={96}
            alt="PIXMINT BOT mascot with mint-green eyes and a leaf emblem" />
          <div><h3>PIXMINT BOT</h3><span>AI assistant · In development</span></div>
        </li>
        <li><div><h3>Project to be announced</h3><span>Details to follow</span></div></li>
      </ul>
    </div>
  </section>;
}

export function Pillars() {
  return <section className="service-index" aria-labelledby="service-index-title">
    <div className="wrap service-spread">
      <div>
        <h2 id="service-index-title"><StudioCopy slot="services">What we <em>make.</em></StudioCopy></h2>
        <ExploreServicesButton />
      </div>
      <div className="service-list">
        {services.map(service => <Link key={service.slug} href={'/services#' + service.slug}>
          <span><strong>{service.short}</strong><small>{service.offers.slice(0, 3).join(' · ')}</small></span>
          <Plus aria-hidden="true" size={22} />
        </Link>)}
      </div>
    </div>
  </section>;
}

export { StudioTeam as Team } from './Editorial';
export function Process() {
  return <section id="process" className="section paper">
    <div className="wrap split">
      <div>
        <Label>Our process</Label>
        <h2><StudioCopy slot="process">From first idea<br />to launch.</StudioCopy></h2>
      </div>
      <div className="accordions">{steps.map(([n, b, d], i) => <details key={n} open={i === 0}>
          <summary>
            <span className="mono step-no">{String(i + 1).padStart(2, '0')}</span>
            {n}
            <Plus size={17} />
          </summary>
          <p>{b}</p>
          <small>{d}</small>
        </details>)}</div>
    </div>
  </section>;
}
export function Communities() {
  const programmes = [
    {
      slug: 'society',
      name: 'PixelMint Society',
      category: 'Structured learning studio',
      icon: BookOpen,
      description: 'Apply, complete the entrance exam, follow guided design & engineering tracks, and earn verifiable certificates.',
      action: 'Explore Society'
    },
    {
      slug: 'arena',
      name: 'PixelMint Creative Arena',
      category: 'Human-created juried exhibition',
      icon: Trophy,
      description: '100% human-created, human-judged design briefs with published rubric feedback and curated gallery showcases.',
      action: 'Explore Arena'
    }
  ];
  return <section id="community" className="section community-invite" aria-labelledby="community-heading">
    <div className="wrap">
      <Label>PixelMint community</Label>
      <h2 id="community-heading"><StudioCopy slot="community">Create <em>with us.</em></StudioCopy></h2>
      <div className="community-portals">
        {programmes.map(({ slug, name, category, icon: Icon, description, action }) => (
          <Link key={slug} className={`community-portal community-portal--${slug}`} href={`/${slug}/`}
            aria-labelledby={`community-${slug}-title`} aria-describedby={`community-${slug}-description`}>
            <div className="community-portal-cover">
              <picture>
                <source media="(max-width: 600px)" srcSet={`/programmes/${slug}/cover-small.webp`} />
                <Image src={`/programmes/${slug}/cover.webp`} fill sizes="(max-width: 760px) 100vw, 50vw" alt="" />
              </picture>
              <span className="community-category mono"><Icon size={17} aria-hidden="true" />{category}</span>
              <h3 id={`community-${slug}-title`}>{name}</h3>
            </div>
            <div className="community-portal-foot">
              <p id={`community-${slug}-description`}>{description}</p>
              <span className="community-portal-action">{action}<ArrowUpRight size={18} aria-hidden="true" /></span>
            </div>
          </Link>
        ))}
      </div>
    </div>
  </section>;
}
export { ExploreServicesButton };

