import { AppNames } from '@/components/AppIcons';
import Link from 'next/link';
import Image from 'next/image';
import { community } from '@/config/community';
import { routes } from '@/config/routes';
import { Gallery } from './Explore';
import { CommunityFlow } from './CommunityFlow';
import { Arena } from './arena/Arena';
import { ReviewedGallery } from './arena/ReviewedGallery';
import { Society } from './society/Society';
export const arenaRules = [
  ['100% Human-Created Artwork', 'Every entry must be created directly by human effort (layout, typography, illustration, hand-built 3D, or photography). Generative AI images, AI-generated layouts, or automated restyling are not permitted in PixelMint Creative Arena.'],
  ['Eligibility', 'Open to students, independent designers, and studio creatives. Each challenge confirms its dates and deadline timezone before entry opens.'],
  ['Allowed Tools & Disclosures', 'Use human-authored tools such as Figma, Adobe Illustrator/Photoshop, Affinity, Procreate, manual Blender modelling, or photography. Declare all design software used and credit any licensed fonts or stock photographs.'],
  ['Submission & Drafts', 'Submit PNG, JPEG, or WebP artwork (up to 5 MB) with creative process notes. Drafts may be updated or replaced until the confirmed deadline or moderator approval.'],
  ['Human Jury & 100-Point Rubric', 'Entries are evaluated by human reviewers across Original Concept & Brief Fit (30 pts), Typography & Hierarchy (25 pts), Craft & Composition (25 pts), and Communication & Clarity (20 pts). Jury deliberation notes stay private while constructive rubric feedback is shared with entrants.'],
  ['Feedback & Appeals', 'If moderators request revisions or decline an entry, you can submit an appeal or process clarification directly from your Arena submission portal before final results lock.'],
  ['Gallery Consent & Intellectual Property', 'Creators retain ownership of their work. Public gallery exhibition and winner credits are published only after moderator approval and your explicit gallery opt-in permission.'],
  ['Privacy', 'Personal contact details remain private to administrators. Public exhibition shows only approved artwork and your chosen credit or Arena ID.']
];
const descriptions: Record<string, string> = {
  'society/register': 'Choose a course from the active intake and complete the application.',
  'society/exam': 'Take your entrance test here. You can return to the same attempt while the timer is running.',
  'society/status': 'Check whether you are admitted, where you left off, and your next step in PixelMint Society.',
  'society/portal/login': 'Sign in to access your authorised Society courses, assignments, and certificates.',
  'society/portal': 'Your learning workspace: modules, progress, deliverables, feedback, notifications, and certificates.',
  'society/verify': 'Look up a Society certificate reference in the official issuing registry.',
  'arena/register': 'Choose an open brief, confirm the 100% human-created rules, and receive your Arena ID and brief.',
  'arena/submit': 'Registered entrants upload original human-created work, declare software/assets, and track rubric feedback and appeals.'
};
export function CommunityPage({ path }: { path: string }) {
  if (path === 'arena') return <Arena />;
  if (path === 'society') return <Society />;
  const arena = path.startsWith('arena/'), group = arena ? 'arena' : 'society';
  const slug = path.split('/').pop()!;
  if (path === 'arena/rules') return <section className="programme-wrap programme-section">
    <header className="desk-heading"><h1>Competition rules</h1><p>Read the participation rules, then check the requirements in your assigned brief.</p></header>
    <ol className="journey-list rules-list">{arenaRules.map(([title, detail]) => <li key={title}><h2>{title}</h2><p><AppNames text={detail}/></p></li>)}</ol>
    <Link className="prog-button" href="/arena/register/">Registration details</Link></section>;
  if (path === 'arena/gallery') return <section className="programme-wrap programme-section"><header className="desk-heading"><h1>PixelMint Creative Arena · Gallery</h1><p>Human-created artwork shared only after moderation approval and entrant consent.</p></header>
    <ReviewedGallery>{community.arena.gallery.length ? <Gallery entries={community.arena.gallery} categories={[...new Set(community.arena.gallery.map(i => i.category))]} /> :
      <div className="gallery-wait arena-gallery-preview"><Image src="/programmes/arena/gallery.webp" width={512} height={512} alt="Framed concept prints in a softly lit exhibition space." />
        <div><h2>No approved entries published yet</h2><p>Explore the current brief and intake dates. Approved final entries appear here with the creator’s permission.</p><Link className="prog-button" href="/arena/register/">Enter active brief</Link></div></div>}</ReviewedGallery></section>;
  const urls: Record<string, string> = community[group].urls;
  const external = urls[slug];
  const direct = external && /^https:\/\//.test(external);
  return <section className="programme-wrap programme-section flow-desk">
    <header className="desk-heading"><h1>{routes[path][0]}</h1><p>{descriptions[path]}</p></header>
    {direct ? <a className="prog-button" href={external}>Continue to {routes[path][0].toLowerCase()}</a> :
      <CommunityFlow key={path} path={path} />}
  </section>;
}
