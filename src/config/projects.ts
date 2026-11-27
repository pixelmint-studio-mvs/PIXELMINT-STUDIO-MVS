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
  gallery?: string;
  discipline?: string;
  galleryCaption?: string;
  concept?: boolean;
};
export const projects: Project[] = [{
  slug: 'ss-builders',
  name: 'SS Builders MVS',
  kind: 'Studio project',
  categories: ['Business'],
  discipline: 'Construction / Website',
  description: 'A construction website that helps future homeowners explore projects, compare materials, and plan their build.',
  context: 'The project gallery, kitchen collection, and materials library give visitors a way to explore the builder’s work before using the cost estimator or arranging a consultation.',
  url: 'https://ssbuildersmvs.com/',
  media: 'projects/ss-builders.webp',
  gallery: 'projects/ss-builders-gallery.webp',
  galleryCaption: 'The project gallery on the live SS Builders MVS website.'
}, {
  slug: 'draughtsman-studio',
  name: 'Draughtsman Studio',
  kind: 'Studio project',
  categories: ['Business'],
  discipline: 'Architecture / Website',
  description: 'An architectural portfolio bringing interiors, façades, and structural design into one browsable collection.',
  context: 'Visitors can filter selected work by discipline, explore the studio’s ARCHI DRAFT initiative, and book a consultation from the same website.',
  url: 'https://www.draughtsmanstudio.com/',
  media: 'projects/draughtsman-studio.webp',
  gallery: 'projects/draughtsman-studio-gallery.webp',
  galleryCaption: 'Selected Works on the live Draughtsman Studio website.'
}, {
  slug: 'archidraft',
  name: 'ARCHI DRAFT',
  kind: 'Studio project',
  categories: ['Applications', 'SaaS', 'Business'],
  discipline: 'Architecture CAD / SaaS Platform',
  description: 'An architectural workflow and CAD studio-management platform with stage verification and AI assistance.',
  context: 'Engineered for Draughtsman Studio featuring a 9-stage engineering workflow, role console, immutable CAD sheet revision history, and the integrated PIXMINT AI Assistant.',
  url: 'https://archidraft.draughtsmanstudio.com/',
  media: 'projects/archidraft.webp',
  gallery: 'projects/archidraft-gallery.webp',
  galleryCaption: 'Stage 07 Refine verification gate on the live ARCHI DRAFT platform.',
  tech: ['Next.js', 'React', 'CAD Layer Engine', 'PIXMINT AI Assistant']
}, {
  slug: 'anas-portfolio',
  name: 'Anas Portfolio',
  kind: 'Founder project',
  categories: ['Portfolio'],
  discipline: 'Creative Technology / Portfolio',
  description: 'A personal-brand portfolio for founder Mohammed Anas N showcasing design systems and digital craft.',
  context: 'The founder’s independent portfolio brings his creative work, 3D visual identities, and studio contact points together.',
  url: 'https://anasbio.vercel.app/',
  media: 'projects/anas-portfolio.webp',
  gallery: 'projects/anas-portfolio-gallery.webp',
  galleryCaption: 'Experience and studio practice overview on the live Anas Portfolio.',
  tech: ['HTML', 'CSS', 'JavaScript', 'Vercel']
}, {
  slug: 'digital-invitations',
  name: 'Digital Invitations',
  kind: 'Studio collection',
  categories: ['Digital Invitations'],
  description: 'Explore three coded Nikah and Walima invitations, from ribbon-tied opening gates to the reception card.',
  context: 'Wedding invitation websites designed and coded by PixelMint Studio.'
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
export const filters = ['All', 'Business', 'E-commerce', 'Portfolio', 'Digital Invitations', 'Landing Pages', 'UI/UX', 'Applications', 'SaaS', 'Concept Projects'];
export const upcoming = {
  name: 'ARCHI DRAFT',
  status: 'In development',
  description: 'An architectural drafting and studio-management platform for Draughtsman Studio. It brings CAD workflows and Student Academy together, with PIXMINT BOT 2.0 as its built-in AI assistant.'
};
