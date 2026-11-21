import Link from 'next/link';
import Image from 'next/image';
import { Plus, Layers, CodeXml, PanelsTopLeft, Smartphone, MessagesSquare } from 'lucide-react';
import { team, studio, services, steps } from '@/config/site';
import { upcoming, type Project } from '@/config/projects';
import { media } from '@/lib/media';
export function Mark() {
  return <span aria-hidden="true" className="pixels">
    <i />
    <i />
    <i />
  </span>;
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
    <h1>{title}</h1>
    {body && <p>{body}</p>}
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
  return <section className="section surface">
    <div className="wrap upcoming">
      <div>
        <Label>Upcoming project</Label>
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
    </div>
  </section>;
}
const icons = [Layers, PanelsTopLeft, Smartphone, CodeXml];
export function Pillars() {
  return <section className="section">
    <div className="wrap">
      <div className="heading-row">
        <div>
          <Label>Studio services</Label>
          <h2>What we build.</h2>
        </div>
        <Link className="line-link" href="/services">Explore services <Plus size={15} /></Link>
      </div>
      <div className="pillar-grid">{services.map((s, i) => {
          const Icon = icons[i];
          return <Link href={'/services#' + s.slug} className="pillar" key={s.slug}>
          <Icon />
          <h3>{s.short}</h3>
          <p>{s.verb}</p>
          <Plus className="pillar-plus" size={16} />
        </Link>;
        })}</div>
    </div>
  </section>;
}
export function Team() {
  return <section id="team" className="section">
    <div className="wrap">
      <Label>The people</Label>
      <h2>Meet the studio.</h2>
      <div className="team-grid">{team.map((p, i) => <article key={p.name}>
          <div className={'monogram mc' + i}>{media.includes('team/' + p.name.toLowerCase().replaceAll(' ', '-') + '.webp') ? <Image src={'/team/' + p.name.toLowerCase().replaceAll(' ', '-') + '.webp'} width={360} height={360} alt={p.name} /> : p.initials}</div>
          <h3>{p.name}</h3>
          <small>{p.role}</small>
          <p>{p.bio}</p>
          <div className="tags">{p.tags.map(t => <span key={t}>{t}</span>)}</div>
          <div className="team-links">
            <a href={p.url} rel="noreferrer" target="_blank">LinkedIn</a>
            {p.extra.map(([n, h]) => <a key={n} href={h} rel="noreferrer" target="_blank">{n}</a>)}
          </div>
        </article>)}</div>
    </div>
  </section>;
}
export function Process() {
  return <section id="process" className="section paper">
    <div className="wrap split">
      <div>
        <Label>Our process</Label>
        <h2>From first idea<br />to launch.</h2>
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
  return <section className="section">
    <div className="wrap">
      <Label>PixelMint community</Label>
      <h2>Create with us.</h2>
      <div className="community-grid">
        <Link href="/society">
          <span className="mono">Learning community</span>
          <h3>PixelMint Society</h3>
          <p>Build practical creative and technical skills through structured learning.</p>
          <b>Explore Society <Plus size={14} /></b>
        </Link>
        <Link href="/arena">
          <span className="mono">Creative competition</span>
          <h3>AI Creative Arena</h3>
          <p>Explore creative briefs, make original work and share ideas with other creators.</p>
          <b>Explore Arena <Plus size={14} /></b>
        </Link>
      </div>
    </div>
  </section>;
}
