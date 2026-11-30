import {CampaignTerms} from './anniversary/CampaignTerms';
import { PrivacyRights } from './PrivacyRights';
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
import { StudioFilm } from './media/StudioFilm';
import { AboutStudioMark } from './AboutStudioMark';
import { getMedia } from '@/lib/catalog';

function AboutFilm() {
  const [film] = getMedia({ role: 'studio-sting', limit: 1 });
  return film?.mp4 ? <StudioFilm mp4={film.mp4} webm={film.webm} poster={film.poster}
    width={film.width} height={film.height} description={film.alt} /> : null;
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
    <Intro label="About PixelMint" title="One studio. Many creative possibilities." body="We’re PixelMint Studio MVS, a design and development studio led by Mohammed Anas N. We draw identities, design for print, and build websites and apps for creators and growing businesses."><AboutFilm /></Intro>
    <AboutStudioMark />
    <Identity />
    <section className="section wrap about-practice" aria-labelledby="studio-practice-title">
      <div>
        <Label>Inside the studio</Label>
        <h2 id="studio-practice-title">What we make together.</h2>
      </div>
      <div>
        <p>A client’s brief often starts with an everyday question. For SS Builders MVS, it was how to help a future homeowner explore projects, compare materials and estimate a build. Those tasks shaped the website, from the project gallery to the cost estimator.</p>
        <Link href="/work/ss-builders/">See the SS Builders project <Plus size={15} aria-hidden="true" /></Link>
        <p>We also make room for people learning the craft. In <Link href="/society/">PixelMint Society</Link>, students learn through courses and assessments. In <Link href="/arena/">Creative Arena</Link>, entrants work to a brief and submit original artwork for human review.</p>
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
  const items = privacy ? (society ? [
    ['Data we collect', 'Applications, Student IDs (stu-xxxxx@pms), verified Firebase account identity, timed entrance exam attempts, lesson progress, coursework URLs, and uploaded supporting documents (stored privately in Cloudflare D1/R2).'],
    ['Student IDs & access keys', 'Your Student ID (stu-xxxxx@pms) links your cohorts and records. Private Student Access Keys (PMS-STU-) are stored strictly as HMAC-SHA256 hashes—never in plaintext or email. Recovering a lost key immediately revokes the prior key and rotates a new one inside your authenticated portal.'],
    ['Email & portal notifications', 'Society application receipts, admission welcome messages, coursework feedback, and certificate notifications appear in your portal inbox and are queued via our transactional email outbox replying directly to pixelmintstudiomvs@gmail.com. Private live cohort session links stay strictly inside your authenticated portal (/society/portal/) and are omitted from email.'],
    ['Public certificate verification (/society/verify/)', 'Anyone checking a certificate reference sees only the public issuing status (Valid, Superseded, Revoked, or Not found). Valid lookups show holder name, course, issuer, and issue date; Superseded lookups show the rotated replacement reference; Revoked lookups conceal personal holder details.'],
    ['Isolation, retention & deletion', 'Authenticated endpoints enforce strict student-UID ownership so other students cannot read your records or files. Unresolved studio decisions—formal retention windows, statutory governing law, and production sender domain configuration—remain draft-flagged for owner legal sign-off. Email pixelmintstudiomvs@gmail.com for corrections or erasure requests.']
  ] : [
    ['Studio intake & project planner', 'Project briefs (/contact/) submit privately to our Cloudflare Worker API and D1 database. Talent Roster applications (#team) encrypt sensitive fields (name, email, portfolio, message) client-side with RSA-OAEP-256 + AES-256-GCM before upload so only authorised Console administrators can decrypt records.'],
    ['Authentication, media & cookies', 'Public portfolio browsing runs without ad trackers or analytics cookies. Member and Console workspaces use Firebase Authentication and Cloudflare Turnstile verification where configured, preserving entered form details across challenge retry.'],
    ['Transactional email routing', 'Programme confirmations and updates send HTML and plain-text messages with replies routed directly to pixelmintstudiomvs@gmail.com. Delivery status and safe retry controls are tracked internally in the Console outbox, while important notices are mirrored inside member portals.'],
    ['Arena entrant privacy', 'Creative Arena drafts remain strictly private to their creator even if gallery consent is checked. Registration, submission, and replacement enforce server opening/closing deadlines; public galleries display only approved final entries with explicit creator consent.'],
    ['Access, corrections & draft review', 'Contact pixelmintstudiomvs@gmail.com to request updates, correction, or deletion of stored submissions. Retention durations, prize fulfilment logistics, verified production sender domain, and governing law remain pending owner legal sign-off.']
  ]) : (society ? [
    ['Programme access & free core curriculum', 'PixelMint Society core courses, modules, coursework review, and verifiable certificates are free (₹0). Optional paid Live Cohort sessions unlock inside your portal only after manual studio UPI verification.'],
    ['Server-timed entrance exam integrity', 'Entrance exams run on server-recorded start and deadline timestamps (30 questions, single attempt unless extended by an authorised reviewer). Answers save progressively and auto-finalize on expiry.'],
    ['Automatic & verified certification', 'Certificates issue automatically as a single recoverable operation once every published lesson is completed and all required deliverables are approved, or via audited reviewer action. Reissued numbers mark superseded references cleanly on /society/verify/.'],
    ['Private access key security', 'Do not share your private PMS-STU- key. Rotating a lost key inside your verified portal immediately revokes the prior key and never sends raw keys over email.'],
    ['Questions & review status', 'Policy version 2026-11-society-v1 (studio draft awaiting formal owner review on retention schedule and governing law). Contact pixelmintstudiomvs@gmail.com for programme clarifications.']
  ] : [
    ['Using the site & creative work', 'The studio portfolio presents client work, design archives, and interface concepts clearly labelled as concepts. Please contact the rights holder before reproducing or redistributing any visual work.'],
    ['Client project scope', 'Deliverables, budgets, timelines, revision rounds, and maintenance terms are confirmed in written project proposals rather than automated quotes.'],
    ['PixelMint Creative Arena rules', 'Creative Arena competitions are 100% human-created and human-judged. Server deadlines govern registration, draft updates, and final replacements; generative AI artwork is prohibited, and gallery consent publishes only after final submission and moderation approval.'],
    ['Draft review notice', 'Policy version 2026-11-studio-v1 (studio draft awaiting owner decisions on formal retention schedule, prize fulfilment terms, verified sending domain, and governing law). Reach pixelmintstudiomvs@gmail.com prior to relying on these terms.']
  ]);
  return <>
    <Intro label={society ? 'PixelMint Society' : 'PixelMint Studio MVS'} title={privacy ? 'Privacy policy.' : 'Terms of use.'} body="Updated to reflect enforced platform workflows — marked draft pending formal owner legal review." />
    <section className="section paper">
      <div className="wrap policy-grid">
        {!privacy && <article><h2>First anniversary offer</h2><CampaignTerms/></article>}
        {items.map(([n, b]) => <article key={n}>
          <h2>{n}</h2>
          <p>{b}</p>
        </article>)}
        <a className="line-link" href={'mailto:' + studio.email}>{studio.email}</a>
      </div>
    </section>
    {privacy && <PrivacyRights/>}
  </>;
}
export { FAQ };
