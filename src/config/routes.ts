import { projects } from './projects';
export const routes: Record<string, [string, string]> = {
  'studio/review': ['Studio review desk', 'Private programme administration for PixelMint Studio.'],
  services: ['Services', 'Visual design, websites, app development and SaaS products from PixelMint Studio.'],
  work: ['Selected work', 'Explore studio projects, founder work and clearly labelled interface concepts.'],
  showcase: ['The design archive', 'Browse PixelMint’s archive of posters, identities and campaign artwork.'],
  about: ['About the studio', 'Meet the four people behind PixelMint Studio and explore its Media and Visual Systems approach.'],
  contact: ['Start a project', 'Build a project brief and share it with the PixelMint Studio team.'],
  privacy: ['Studio privacy', 'How enquiries and personal information are handled on the studio website.'],
  terms: ['Studio terms', 'Information about using the portfolio, contacting the studio and defining project scope.'],
  society: ['PixelMint Society', 'Explore the studio’s free creative and technical learning community.'],
  'society/register': ['Society registration', 'Find available courses and register for a confirmed Society intake.'],
  'society/exam': ['Entrance examination', 'Access instructions and the entrance test for your confirmed Society intake.'],
  'society/status': ['Application status', 'Check your own Society application through student access.'],
  'society/portal/login': ['Student sign-in', 'Sign in to access your authorised Society learning record.'],
  'society/portal': ['Student portal', 'Your Society courses, learning modules, assessments and certificates.'],
  'society/verify': ['Verify a certificate', 'Check a Society certificate against the issuing register.'],
  'society/privacy': ['Society privacy', 'How Society handles applications, student records and certificate lookups.'],
  'society/terms': ['Society terms', 'Participation and learning terms for PixelMint Society.'],
  arena: ['PixelMint Creative Arena', 'Explore creative briefs and the studio’s 100% human-created, human-judged design competition.'],
  'arena/register': ['Arena registration', 'Register for an open human-created design challenge and receive your brief.'],
  'arena/rules': ['Competition rules', 'Review challenge eligibility, 100% human creation policy, licensed assets, judging rubric and publication consent.'],
  'arena/submit': ['Submit your work', 'Upload original human-created artwork, declare design tools and track jury feedback.'],
  'arena/gallery': ['Arena gallery', 'Browse competition artwork approved for public display.'],
  'work/archi-draft': ['ARCHI DRAFT', 'An architectural workflow and CAD studio-management platform with PIXMINT AI Assistant.'],
  ...Object.fromEntries(projects.map(p => ['work/' + p.slug, [p.name, p.description] as [string, string]]))
};
export const privateRoute = (s: string) => s === 'studio/review' || /^society\/(portal|status|register|exam)|^arena\/(register|submit)/.test(s);
