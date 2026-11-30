export const studio = {
  name: 'PixelMint Studio MVS',
  email: 'pixelmintstudiomvs@gmail.com',
  whatsapp: 'https://wa.me/message/MXDTOQYESBIAF1',
  linkedin: 'https://www.linkedin.com/company/pixelmintstudiomvs/',
  instagram: 'https://www.instagram.com/_pixelmint_studio',
  instagramVerified: false,
  tagline: 'Media, visuals, and digital products—made to work together.',
  positioning: 'Pixelmint Studio helps creators, businesses, and startups build their presence through visual design and digital products—from posters and thumbnails to websites, apps, and SaaS solutions.',
  origin: process.env.NEXT_PUBLIC_SITE_URL || 'https://pixelmint-studio-delta.vercel.app'
};
export const nav = [['Home', '/'], ['Services', '/services'], ['Work', '/work'], ['Showcase', '/showcase'], ['About', '/about'], ['Society', '/society'], ['Arena', '/arena']] as const;
export const services = [{
  slug: 'visual-design',
  name: 'Visual & graphic design',
  short: 'Visual design',
  verb: 'Give your ideas a visual language.',
  body: 'From a single thumbnail to a full visual identity, we design for the place your audience will see you.',
  offers: ['Promotional posters', 'YouTube thumbnails', 'Social media creatives', 'Ad creatives', 'Banners and flyers', 'Logo design', 'Brand identity systems', 'Brochures'],
  for: 'Creators, campaigns and growing brands',
  out: 'Campaign artwork, identity assets and production-ready exports',
  category: 'UI/UX'
}, {
  slug: 'web-development',
  name: 'Website design & development',
  short: 'Websites',
  verb: 'Build a home for your brand.',
  body: 'We bring content, design and development together in responsive websites that are easy to navigate.',
  offers: ['Business websites', 'Corporate websites', 'Personal portfolios', 'Landing pages', 'E-commerce stores', 'Campaign websites', 'Website redesigns', 'Custom web experiences'],
  for: 'Businesses, creators and online retailers',
  out: 'Responsive pages, reusable components and a deployment handover',
  category: 'Business'
}, {
  slug: 'app-development',
  name: 'App design & development',
  short: 'Applications',
  verb: 'Make everyday tasks feel simpler.',
  body: 'We map the journey from the first tap to the final task, then design, build and test the experience.',
  offers: ['Android applications', 'Mobile UI/UX', 'Web applications', 'Admin dashboards', 'Customer portals', 'Business applications'],
  for: 'Teams building tools for customers or colleagues',
  out: 'User flows, interface designs and working application screens',
  category: 'Applications'
}, {
  slug: 'saas-products',
  name: 'SaaS & digital products',
  short: 'SaaS products',
  verb: 'Turn a product idea into a working release.',
  body: 'We help founders define an MVP, design the product and connect the systems that support it.',
  offers: ['SaaS development', 'MVP development', 'Product interfaces', 'Authentication systems', 'User dashboards', 'Subscription experiences', 'API integrations', 'Cloud architecture'],
  for: 'Founders, product teams and startups',
  out: 'A scoped MVP with connected accounts, workflows and product interfaces',
  category: 'SaaS'
}];
export const team = [{
  name: 'Mohammed Anas N',
  initials: 'MA',
  role: 'Founder & Creative Director',
  bio: 'Leads creative strategy, branding, client relationships and studio direction.',
  tags: ['Creative strategy', 'Brand design', 'Leadership'],
  url: 'https://www.linkedin.com/in/mohammed-anas-30110b35b',
  extra: [['Portfolio', 'https://anasbio.vercel.app/'], ['GitHub', 'https://github.com/ansuu27tech']]
}, {
  name: 'Ashraf Bari',
  initials: 'AB',
  role: 'Marketing & Growth Strategist',
  bio: 'Connects the studio’s work with audiences through search, campaigns and business development.',
  tags: ['SEO', 'Growth marketing', 'Lead generation'],
  url: 'https://www.linkedin.com/in/ashraf-bari007',
  extra: []
}, {
  name: 'Ajmal Basheer A',
  initials: 'AB',
  role: 'Senior UI/UX Designer',
  bio: 'Shapes user journeys, prototypes and design systems for digital interfaces.',
  tags: ['Figma', 'Design systems', 'Prototyping'],
  url: 'https://www.linkedin.com/in/ajmal-basheer-00a942340',
  extra: []
}, {
  name: 'P Mohammed Janis',
  initials: 'PJ',
  role: 'Lead Full Stack Developer',
  bio: 'Builds the digital products, cloud infrastructure and integrations behind the studio’s work.',
  tags: ['React / Next.js', 'Node.js', 'Cloud'],
  url: 'https://www.linkedin.com/in/pmdjanis07',
  extra: [['Portfolio', 'https://shadebio.vercel.app/']]
}];
export const steps = [['Discovery & consultation', 'We listen to the idea, the audience and the problem you want to solve.', 'Project brief'], ['Research & strategy', 'We review the landscape and agree on the project’s priorities.', 'Creative direction'], ['Wireframing', 'We map the content and the paths people will take.', 'Wireframes'], ['Visual & UI design', 'We turn the structure into a coherent look across screens and media.', 'Design system'], ['Development', 'We build the agreed features and connect the parts that need to work together.', 'Working build'], ['Testing & optimisation', 'We check real journeys, device layouts and the details that affect everyday use.', 'Tested release'], ['Launch', 'We prepare the approved work for its audience and hand over the essentials.', 'Launch handover'], ['Ongoing support', 'We agree on any maintenance, updates or follow-on work the project needs.', 'Support plan']];
export const faq = [
  ['Studio', 'What does MVS stand for?', 'Media and Visual Systems. It describes how we carry a brand’s ideas from visual communication into websites, apps and digital products.'],
  ['Studio', 'Who can work with PixelMint?', 'We work with creators, businesses, founders and growing brands. Share your scope through the project planner or email pixelmintstudiomvs@gmail.com directly.'],
  ['Services', 'Can I request just a poster or thumbnail?', 'Yes. The visual design service includes individual posters, thumbnails and campaign assets, as well as full brand identities.'],
  ['Services', 'Do you build websites, Android apps and SaaS products?', 'Yes. We scope the design, development and integrations around the product you need.'],
  ['Projects', 'How long does a project take?', 'The team reviews the brief, deliverables and dependencies before agreeing a timeline with you.'],
  ['Projects', 'How do revisions and maintenance work?', 'Revision rounds and post-launch support are agreed in writing per project proposal.'],
  ['Society', 'How does PixelMint Society admissions work?', 'Apply to an open cohort, complete the timed 30-question entrance exam, and check your Student Portal (/society/status/) to see whether you are admitted and your immediate next step.'],
  ['Society', 'What happens if I lose my Student Access Key or finish my course?', 'Sign in with your verified Firebase email in the Student Portal to rotate/recover a lost PMS-STU- key immediately. Live class links remain inside the portal. Once all lessons and required assessments are approved, your QR-verified PDF certificate issues automatically and supports Valid, Superseded, and Revoked verification states.'],
  ['Arena', 'How does PixelMint Creative Arena work?', 'PixelMint Creative Arena is 100% human-created and human-judged (no generative AI artwork). Register before the server closing deadline to get your Arena ID (arena-xxxxx@pms), brief, and confirmed deadline, keep drafts private until ready, then submit final artwork for rubric review and consent-gated gallery exhibition.']
];
export const reasons = [
  ['compass', 'Strategy before design', 'We define the audience and the job each piece needs to do.'],
  ['swatches', 'One visual identity', 'Colour, type and voice carry through from a poster to a product.'],
  ['phone', 'Mobile-first layouts', 'Screens are designed around the space and input people actually use.'],
  ['search', 'Search-friendly structure', 'Clear pages, meaningful headings and metadata help people find the work.'],
  ['conversation', 'Direct communication', 'The project brief keeps decisions and deliverables in view.'],
  ['support', 'Support after launch', 'We discuss the next release and any support your project will need.'],
] as const;
