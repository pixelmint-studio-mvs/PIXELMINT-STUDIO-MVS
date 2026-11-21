export const islandChapters = [
  {
    id: 'studio', label: 'Island', kicker: 'PixelMint Studio MVS',
    image: 'mint-island', mobileImage: 'mint-island-mobile',
    alt: 'A floating moss island with a printing terrace and a glass pavilion connected by a stone path.',
    home: { x: .60, y: .50 }, exit: { x: .39, y: .49, zoom: 2.85 },
    title: 'Ideas take', accent: 'root.',
    body: 'We design visual identities, websites and apps. Follow the island path from a first impression to a working product.',
    links: [['Explore our work', '#selected-work'], ['Start a project', '/contact']]
  },
  {
    id: 'identity', label: 'Print terrace', kicker: 'Visual identity',
    image: 'island-terrace', mobileImage: 'island-terrace-small',
    alt: 'At the print terrace, an inked press and paper proofs sit beside the path up to the pavilion.',
    home: { x: .65, y: .53 }, exit: { x: .85, y: .32, zoom: 3.25 },
    title: 'A mark you', accent: 'can hold.',
    body: 'On the print table, a sketch becomes a mark. Pull a colour proof and see how a studio identity takes shape on paper.',
    links: [['Pull a colour proof', '#studio-studies'], ['Design archive', '/showcase']]
  },
  {
    id: 'digital', label: 'Inside the studio', kicker: 'Digital products',
    image: 'island-interior', mobileImage: 'island-interior-small',
    alt: 'Inside the glass pavilion, a designer’s desk looks out across the birches and moss on the island.',
    home: { x: .66, y: .49 }, exit: { x: .66, y: .49, zoom: 1 },
    title: 'From the desk', accent: 'to the screen.',
    body: 'Inside the studio, sketches become interfaces. See how we built a website for SS Builders to help homeowners plan their next project.',
    links: [['See the SS Builders project', '/work/ss-builders'], ['Website services', '/services#web-development']]
  }
] as const;
