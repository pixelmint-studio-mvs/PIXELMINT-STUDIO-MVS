import Link from 'next/link';
import { BookOpen, Flag, Plus, LockKeyhole } from 'lucide-react';
import { community } from '@/config/community';
import { studio } from '@/config/site';
import { routes } from '@/config/routes';
import { Gallery } from './Explore';
import { Intro, Label, Button } from './Studio';
import { CommunityFlow } from './CommunityFlow';
export const arenaRules = [['Eligibility', 'Each challenge lists its age, location and participation requirements before entry opens.'], ['Submission requirements', 'Use the file formats, size limit and deadline published with the active brief.'], ['Originality', 'Submit your own work and identify any third-party material you have permission to use.'], ['AI assistance', 'Disclose the tools you used and the creative decisions you made.'], ['Intellectual property', 'Creators retain their underlying work. Any permission to publish an entry is requested separately.'], ['Usage permissions', 'Only entries approved for public display appear in the gallery.'], ['Disqualification', 'Eligibility and review procedures are specified when a challenge opens.'], ['Judging and results', 'The challenge brief will identify the judging criteria and how results will be announced.'], ['Privacy', 'Participant contact information is used to administer entries. The public gallery shows only approved artwork and display credits.']];
const descriptions: Record<string, string> = {
  'society/register': 'Choose a course from the active intake and complete the application.',
  'society/exam': 'Registered applicants can access the entrance test through the approved assessment service.',
  'society/status': 'Use the private student service to check the progress of your application.',
  'society/portal/login': 'The student sign-in service verifies your identity before opening your learning record.',
  'society/portal': 'The student portal brings together enrolled courses, modules, progress, assessments, announcements, certificates and profile details.',
  'society/verify': 'Use the issuing register to look up a certificate reference. The register returns the approved public record.',
  'arena/register': 'Choose an open brief and register to take part.',
  'arena/submit': 'Registered participants can send their creative work, disclose AI assistance and confirm originality.'
};
export function Subnav({
  arena,
  path
}: {
  arena: boolean;
  path: string;
}) {
  const root = arena ? '/arena' : '/society';
  const list = arena ? [['Overview', ''], ['Challenges', '#challenges'], ['Rules', '/rules'], ['Gallery', '/gallery'], ['Register', '/register'], ['Submit', '/submit']] : [['Overview', ''], ['Register', '/register'], ['Entrance test', '/exam'], ['Track status', '/status'], ['Student portal', '/portal/login'], ['Verify certificate', '/verify']];
  return <nav className="subnav wrap" aria-label={(arena ? 'Arena' : 'Society') + ' navigation'}>{list.map(([n, p]) => <Link key={n} href={root + p} aria-current={root + p === '/' + path ? 'page' : undefined}>{n}</Link>)}</nav>;
}
export function CommunityPage({
  path
}: {
  path: string;
}) {
  const arena = path.startsWith('arena'),
    root = arena ? 'arena' : 'society',
    brand = arena ? 'AI Creative Arena' : 'PixelMint Society';
  const nav = <Subnav arena={arena} path={path} />;
  if (path === root) return <>
    {nav}
    <Intro label={arena ? 'PixelMint / Creative competition' : 'PixelMint / Learning community'} title={arena ? 'Create. Compete. Get recognized.' : 'Learn. Create. Earn.'} body={arena ? 'Explore a creative brief, develop your idea and share your visual work with the community.' : 'A free learning community for aspiring creators and technology enthusiasts to develop practical skills through structured learning.'}>
      <div className="actions">
        <Button href={arena ? '#challenges' : '#courses'}>
          {arena ? 'View challenges' : 'Explore learning tracks'}
          <Plus size={16} />
        </Button>
        <Button href={arena ? '/arena/gallery' : '/society/portal/login'} secondary>{arena ? 'View gallery' : 'Student access'}</Button>
      </div>
    </Intro>
    <section id={arena ? 'challenges' : 'courses'} className="section paper">
      <div className="wrap split">
        <div>
          <Label>{arena ? 'Competition programme' : 'Society courses'}</Label>
          <h2>{arena ? 'The challenge desk.' : 'Learning tracks.'}</h2>
        </div>
        <div className="information">
          {arena ? <Flag /> : <BookOpen />}
          <h3>{arena ? 'Upcoming challenges' : 'Course announcements'}</h3>
          {arena ? community.arena.challenges.length ? community.arena.challenges.map(c => <article key={c.title}>
            <h3>{c.title}</h3>
            <p>{c.description}</p>
            <small>{c.status} · {c.starts} – {c.ends}</small>
          </article>) : <p>The next creative brief will appear here when its dates and entry requirements are confirmed.</p> : community.society.courses.length ? community.society.courses.map(c => <article key={c.name}>
            <h3>{c.name}</h3>
            <p>{c.description}</p>
            <p>{c.syllabus.join(' · ')}</p>
          </article>) : <p>The Society is preparing its course catalogue. Course names, learning outcomes, duration and intake dates will appear here when confirmed.</p>}
          <Link className="line-link" href={'/' + root + '/register'}>
            {arena ? 'Check entry status' : 'Check registration'}
            <Plus size={15} />
          </Link>
        </div>
      </div>
    </section>
    <section className="section wrap">
      <Label>How to participate</Label>
      <h2>{arena ? 'Enter the Arena.' : 'Join the Society.'}</h2>
      <div className="reasons">{(arena ? [['Read the brief', 'Review the challenge requirements and competition rules.'], ['Register and create', 'Register during the entry period, then develop your original response.'], ['Submit your piece', 'Share your artwork and disclose any AI assistance before the deadline.']] : [['Choose a track', 'Read the syllabus and eligibility details for an open course.'], ['Apply for an intake', 'Complete the registration and follow the stated entrance requirements.'], ['Access your learning', 'Use your private student portal for progress and course materials.']]).map(([n, b]) => <article key={n}>
          <h3>{n}</h3>
          <p>{b}</p>
        </article>)}</div>
      <div className="actions">{(arena ? [['Competition rules', '/arena/rules'], ['Submit work', '/arena/submit']] : [['Application status', '/society/status'], ['Verify a certificate', '/society/verify'], ['Society privacy', '/society/privacy'], ['Society terms', '/society/terms']]).map(([n, h]) => <Button key={n} href={h} secondary>{n}</Button>)}</div>
    </section>
  </>;
  if (path === 'arena/gallery') return <>
    {nav}
    <Intro label={brand} title="The Arena gallery." body="A selection of competition artwork shared with participant permission." />
    <section className="wrap below">
      <Gallery entries={community.arena.gallery} categories={[...new Set(community.arena.gallery.map(i => i.category))]} />
    </section>
  </>;
  if (path === 'arena/rules') return <>
    {nav}
    <Intro label={brand} title="Competition rules." body="General participation guidance. The approved brief will set the rules for each open challenge." />
    <section className="paper section">
      <div className="wrap policy-grid">{arenaRules.map(([n, b]) => <article key={n}>
          <h2>{n}</h2>
          <p>{b}</p>
        </article>)}</div>
    </section>
  </>;
  const slug = path.split('/').pop()!;
  const urls: Record<string, string> = arena ? community.arena.urls : community.society.urls;
  const endpoint = urls[slug];
  return <>
    {nav}
    <Intro label={brand} title={routes[path][0] + '.'} body={descriptions[path]} />
    <section className="wrap below">
      <div className="service-boundary">{endpoint && /^https:\/\//.test(endpoint) ? <>
          <LockKeyhole />
          <h2>Access the service.</h2>
          <a href={endpoint} className="button primary">Continue to {routes[path][0].toLowerCase()}</a>
        </> : process.env.NEXT_PUBLIC_COMMUNITY_API ? <CommunityFlow path={path} /> : <>
          <LockKeyhole size={26} />
          <h2>{slug === 'register' ? 'Registration is closed.' : slug === 'submit' ? 'Submissions are closed.' : slug === 'verify' ? 'Verification is offline.' : slug === 'exam' ? 'No active examination.' : 'Student access is offline.'}</h2>
          <p>{slug === 'verify' ? 'Contact the studio for manual verification of an issued certificate.' : slug === 'register' || slug === 'submit' ? 'The studio will publish the next opening here.' : 'For an existing application or learning record, contact the Society team.'}</p>
          <div className="actions">
            <a className="button primary" href={'mailto:' + studio.email + '?subject=' + encodeURIComponent(routes[path][0])}>Contact the studio</a>
            <Button href={'/' + root} secondary>Back to {arena ? 'Arena' : 'Society'}</Button>
          </div>
        </>}</div>
    </section>
  </>;
}
