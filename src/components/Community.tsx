import Link from 'next/link';
import Image from 'next/image';
import { community } from '@/config/community';
import { routes } from '@/config/routes';
import { Gallery } from './Explore';
import { CommunityFlow } from './CommunityFlow';
import { Arena } from './arena/Arena';
import { ReviewedGallery } from './arena/ReviewedGallery';
import { Society } from './society/Society';
export const arenaRules = [['Eligibility', 'Each challenge lists its age, location and participation requirements before entry opens.'], ['Submission requirements', 'Use the file formats, size limit and deadline published with the active brief.'], ['Originality', 'Submit your own work and identify any third-party material you have permission to use.'], ['AI assistance', 'Disclose the tools you used and the creative decisions you made.'], ['Intellectual property', 'Creators retain their underlying work. Any permission to publish an entry is requested separately.'], ['Usage permissions', 'Only entries approved for public display appear in the gallery.'], ['Disqualification', 'Eligibility and review procedures are specified when a challenge opens.'], ['Judging and results', 'The challenge brief will identify the judging criteria and how results will be announced.'], ['Privacy', 'Participant contact information is used to administer entries. The public gallery shows only approved artwork and display credits.']];
const descriptions: Record<string, string> = {
  'society/register': 'Choose a course from the active intake and complete the application.',
  'society/exam': 'Take your entrance test here. You can return to the same attempt while the timer is running.',
  'society/status': 'Use the private student service to check the progress of your application.',
  'society/portal/login': 'The student sign-in service verifies your identity before opening your learning record.',
  'society/portal': 'The student portal brings together enrolled courses, modules, progress, assessments, announcements, certificates and profile details.',
  'society/verify': 'Use the issuing register to look up a certificate reference. The register returns the approved public record.',
  'arena/register': 'Choose an open brief and register to take part.',
  'arena/submit': 'Registered participants can send their creative work, disclose AI assistance and confirm originality.'
};
export function CommunityPage({ path }: { path: string }) {
  if (path === 'arena') return <Arena />;
  if (path === 'society') return <Society />;
  const arena = path.startsWith('arena/'), group = arena ? 'arena' : 'society';
  const slug = path.split('/').pop()!;
  if (path === 'arena/rules') return <section className="programme-wrap programme-section">
    <header className="desk-heading"><h1>Competition rules</h1><p>Read the participation rules, then check the requirements in your assigned brief.</p></header>
    <ol className="journey-list rules-list">{arenaRules.map(([title, detail]) => <li key={title}><h2>{title}</h2><p>{detail}</p></li>)}</ol>
    <Link className="prog-button" href="/arena/register/">Registration details</Link></section>;
  if (path === 'arena/gallery') return <section className="programme-wrap programme-section"><header className="desk-heading"><h1>Arena gallery</h1><p>Competition artwork shared with participant permission.</p></header>
    <ReviewedGallery>{community.arena.gallery.length ? <Gallery entries={community.arena.gallery} categories={[...new Set(community.arena.gallery.map(i => i.category))]} /> :
      <div className="gallery-wait arena-gallery-preview"><Image src="/programmes/arena/gallery.webp" width={512} height={512} alt="Framed concept prints in a softly lit exhibition space." />
        <div><h2>The first entries land after judging</h2><p>Selected entries will appear here with their creator’s credit. Until then, explore the visual studies made for the Arena.</p><Link className="prog-button" href="/arena/#arena-studies">Explore the Arena studies</Link></div></div>}</ReviewedGallery></section>;
  const urls: Record<string, string> = community[group].urls;
  const external = urls[slug];
  const direct = external && /^https:\/\//.test(external);
  return <section className="programme-wrap programme-section flow-desk">
    <header className="desk-heading"><h1>{routes[path][0]}</h1><p>{descriptions[path]}</p></header>
    {direct ? <a className="prog-button" href={external}>Continue to {routes[path][0].toLowerCase()}</a> :
      <CommunityFlow key={path} path={path} />}
  </section>;
}
