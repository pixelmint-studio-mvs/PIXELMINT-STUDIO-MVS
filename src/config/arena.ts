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
  {place:'Second',name:'Resource Pack',benefits:['Creative and AI resources','Runner-up certificate','PixelMint feature']},
  {place:'Third',name:'Toolkit',benefits:['PixelMint Creative Toolkit','Certificate of merit','PixelMint feature']}
] as const;
export const specialAwards=['Best AI Concept','Best Visual Design','Most Innovative Idea','Best Typography','Best Storytelling','People’s Choice'];
export const arenaSteps=[
  ['Register','Enter for free with your contact details and organisation.'],
  ['Receive your brief','Your assignment gives you a theme and a specific design problem.'],
  ['Create','Develop an original poster using AI and your own design decisions.'],
  ['Submit','Upload your artwork and describe the tools and process behind it.'],
  ['Judging','The jury considers creativity, visual design, concept and use of AI.'],
  ['Results','Look for the studio’s announcement after judging closes.'],
  ['Exhibition','Selected work appears in the Arena gallery with the creator’s permission.']
];
const active=community.arena.challenges.find(c=>c.status.toLowerCase()==='open') ?? community.arena.challenges.find(c=>c.status.toLowerCase()==='judging');
export const arenaStatus=active?.status.toLowerCase()==='open'?'Open':active?'Judging':'Closed';
export const arenaClosingDate=arenaStatus==='Open' && active?.ends && Number.isFinite(Date.parse(active.ends)) ? active.ends : null;
