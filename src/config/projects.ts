export type Project = {
  slug: string;
  name: string;
  kind: string;
  categories: string[];
  description: string;
  context: string;
  url?: string;
  tech?: string[];
  media?: string;
  concept?: boolean;
};
export const projects: Project[] = [{
  slug: 'draughtsman-studio',
  name: 'Draughtsman Studio',
  kind: 'Studio project',
  categories: ['Business'],
  description: 'A digital presence for an architecture and engineering studio.',
  context: 'The project brings an architecture and engineering practice into a dedicated digital space.'
}, {
  slug: 'amjath-talks',
  name: 'Amjath Talks',
  kind: 'Creator project',
  categories: ['Portfolio'],
  description: 'A creator-oriented digital presence for Amjath Talks.',
  context: 'A focused portfolio entry from the studio’s work with creators.'
}, {
  slug: 'anas-portfolio',
  name: 'Anas Portfolio',
  kind: 'Founder project',
  categories: ['Portfolio'],
  description: 'A personal-brand portfolio for founder Mohammed Anas N.',
  context: 'The founder’s independent portfolio brings his work and contact points together.',
  url: 'https://anasbio.vercel.app/',
  tech: ['HTML', 'CSS', 'JavaScript', 'Vercel']
}, {
  slug: 'form-supply',
  name: 'Form Supply',
  kind: 'Concept',
  categories: ['E-commerce', 'UI/UX'],
  description: 'An independent storefront study in type, product hierarchy and space.',
  context: 'A self-initiated interface study exploring how a small product collection can be browsed.',
  concept: true
}, {
  slug: 'signal-session',
  name: 'Signal Session',
  kind: 'Concept',
  categories: ['Landing Pages'],
  description: 'A campaign page concept for a creative gathering.',
  context: 'A typographic exploration of programme information, scheduling and sign-up.',
  concept: true
}, {
  slug: 'fieldwork',
  name: 'Fieldwork',
  kind: 'Concept',
  categories: ['Applications', 'SaaS', 'UI/UX'],
  description: 'A product workspace concept for organising projects and tasks.',
  context: 'An independent study of how teams can see project status at a glance.',
  concept: true
}];
export const filters = ['All', 'Business', 'E-commerce', 'Portfolio', 'Landing Pages', 'UI/UX', 'Applications', 'SaaS', 'Concept Projects'];
export const upcoming = {
  name: 'ARCHI DRAFT',
  status: 'In development',
  description: 'An architectural drafting and studio-management platform for Draughtsman Studio. It brings CAD workflows and Student Academy together, with PIXMINT BOT 2.0 as its built-in AI assistant.'
};
