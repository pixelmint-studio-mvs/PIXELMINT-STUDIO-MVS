import { community } from './community';

export const arenaThemeCards = [
  {
    title:'Education', image:'education',
    exercise:'Explain a single optical effect to a curious ten-year-old using colour, shape and one short line.'
  },
  {
    title:'Future Cities', image:'future-cities',
    exercise:'Imagine a new metro stop for your neighbourhood. Make its most useful feature clear from across a platform.'
  },
  {
    title:'Technology', image:'technology',
    exercise:'Turn an invisible signal into a visual sequence. Show where it begins, how it travels and where it lands.'
  },
  {
    title:'Environment', image:'environment',
    exercise:'Build a conservation poster around a single mangrove seedling. Let scale show what a small plant protects.'
  },
  {
    title:'Business', image:'business',
    exercise:'Give a neighbourhood maker a launch poster. Let the material of the product tell the story.'
  },
  {
    title:'Travel', image:'travel',
    exercise:'Introduce a rail journey with one landscape, one route line and a clear sense of movement.'
  },
  {
    title:'Culture', image:'culture',
    exercise:'Trace a traditional craft from hand tool to finished pattern. Give the maker’s gesture the strongest emphasis.'
  },
  {
    title:'Sports', image:'sports',
    exercise:'Frame the instant before a race begins. Use direction and negative space to build anticipation.'
  },
  {
    title:'Future of Work', image:'future-of-work',
    exercise:'Picture a workbench shared by a person and a machine. Show one task each contributes to the same result.'
  },
  {
    title:'Social Impact', image:'social-impact',
    exercise:'Communicate a local community need through one everyday action. Give the viewer a practical next step.'
  }
] as const;
export const arenaThemes = arenaThemeCards.map(theme=>theme.title);

export const arenaStudies = [
  {
    title:'Split spectrum',image:'prism',focus:'Light and hierarchy',
    alt:'Blue optical prism catching a shaft of light.',
    note:'Follow the light from the bright edge of the prism into its shadow. A single high-contrast edge gives the eye somewhere to start.'
  },
  {
    title:'Folded district',image:'paper-city',focus:'Scale and composition',
    alt:'A miniature urban landscape of folded paper towers and stairways.',
    note:'The repeated towers establish a rhythm. The gaps between them read as streets and give a small model the scale of a city.'
  },
  {
    title:'Paper tide',image:'paper-tide',focus:'Material and metaphor',
    alt:'Curved green paper strips form a wave around a smooth stone.',
    note:'Curled paper suggests moving water while the stone holds the composition still. Pair materials with contrasting qualities to make an idea visible.'
  },
  {
    title:'Velocity',image:'velocity',focus:'Colour and direction',
    alt:'A bright red racing helmet against saturated blue.',
    note:'The warm helmet separates from the cool background. A single directional accent suggests speed without crowding the silhouette.'
  },
  {
    title:'Under the lens',image:'weave',focus:'Texture and detail',
    alt:'Golden woven fibres seen through a magnifying lens.',
    note:'Magnification changes the scale of an ordinary textile. Use one close detail to make the construction of a material part of the story.'
  },
  {
    title:'Shared grip',image:'shared-grip',focus:'Form and function',
    alt:'A sculptural assistive grip fitted to a ceramic cup.',
    note:'The point where the grip meets the cup explains how the object works. Show that connection clearly before introducing a second idea.'
  }
] as const;

export const arenaPrizes = [
  {place:'First',name:'Canva Pro',benefits:['One year of Canva Pro','Winner certificate and badge','PixelMint feature and social recognition']},
  {place:'Second',name:'Resource Pack',benefits:['Creative and studio design resources','Runner-up certificate','PixelMint feature']},
  {place:'Third',name:'Toolkit',benefits:['PixelMint Creative Toolkit','Certificate of merit','PixelMint feature']}
] as const;
export const specialAwards=['Best Concept','Best Visual Design','Most Innovative Idea','Best Typography','Best Storytelling','People’s Choice'];
export const arenaRubric = [
  { id: 'concept', label: 'Original Concept & Brief Fit', weight: '30 pts', detail: 'How inventively the composition answers your assigned creative brief without clichés.' },
  { id: 'typography', label: 'Typography & Hierarchy', weight: '25 pts', detail: 'Legibility, visual order, contrast, and typographic craft across viewing distances.' },
  { id: 'craft', label: 'Visual Craft & Composition', weight: '25 pts', detail: 'Balance, grid discipline, custom illustration or photo direction, and finish.' },
  { id: 'clarity', label: 'Communication & Clarity', weight: '20 pts', detail: 'How immediately the poster communicates its core idea and emotion to a viewer.' },
] as const;
export const arenaAllowedTools = [
  'Figma',
  'Adobe Illustrator & Photoshop',
  'Affinity Designer / Photo',
  'Procreate / Digital Painting',
  'Blender (manual geometry)',
  'Photography & Hand Illustration',
] as const;
export const arenaSteps=[
  ['Register','Enter for free with your details and accept the 100% human-created rules.'],
  ['Receive your brief','Get your unique Arena ID (`arena-xxxxx@pms`) and assigned design problem.'],
  ['Craft by hand','Develop original work using manual design tools — generative AI artwork is not permitted.'],
  ['Save & submit','Upload your PNG/JPEG/WebP artwork, list design tools & any licensed fonts/photos, and submit.'],
  ['Human jury review','A human jury scores entries across the published 100-point rubric and shares direct feedback.'],
  ['Feedback & appeals','Respond to change requests or clarify work notes before final judging closes.'],
  ['Results & gallery','Winners are announced publicly; artwork enters the gallery only with moderation approval and your consent.']
];
export const arenaFaq = [
  ['Why is PixelMint Creative Arena 100% human-created?', 'Every Arena challenge celebrates human typography, visual storytelling, composition, illustration, and manual craft. Generative AI images, AI layouts, and automated final artwork are not eligible.'],
  ['Which tools and third-party assets are allowed?', 'Use human-authored tools such as Figma, Illustrator, Photoshop, Affinity, Procreate, manual Blender modelling, ink/illustration, or original photography. Any licensed fonts or stock photography must be disclosed when submitting.'],
  ['How does the 100-point human judging rubric work?', 'Reviewers score entries out of 100 points: Original Concept & Brief Fit (30), Typography & Hierarchy (25), Visual Craft & Composition (25), and Communication & Clarity (20). Private jury deliberations remain confidential while constructive rubric feedback is shared with you.'],
  ['Can I save drafts, revise work, or appeal a decision?', 'Yes. Save drafts anytime while the challenge is open, resubmit updated artwork before approval/deadline, or submit a written appeal note from your Arena portal if moderators request changes or decline an entry.'],
  ['When does my artwork appear in the public gallery?', 'Artwork is displayed publicly only when BOTH conditions are met: moderator approval and your explicit gallery opt-in consent, showing your chosen display credit or arena-xxxxx@pms handle.'],
] as const;
const active=community.arena.challenges.find(c=>c.status.toLowerCase()==='open') ?? community.arena.challenges.find(c=>c.status.toLowerCase()==='judging');
export const arenaStatus=active?.status.toLowerCase()==='open'?'Open':active?'Judging':'Closed';
export const arenaClosingDate=arenaStatus==='Open' && active?.ends && Number.isFinite(Date.parse(active.ends)) ? active.ends : null;
