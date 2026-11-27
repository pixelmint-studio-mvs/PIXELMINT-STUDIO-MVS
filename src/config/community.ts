// Set service URLs only after the studio has connected and approved the corresponding provider.
export const community = {
  society: {
    courses: [] as {
      name: string;
      description: string;
      syllabus: string[];
      outcomes: string[];
      duration: string;
      mode: string;
    }[],
    urls: {
      register: '',
      exam: '',
      status: '',
      login: '',
      portal: '',
      verify: ''
    }
  },
  arena: {
    challenges: [] as {
      title: string;
      description: string;
      status: string;
      starts: string;
      ends: string;
    }[],
    urls: {
      register: '',
      submit: ''
    },
    gallery: [] as {
      title: string;
      category: string;
      image: string;
      credit?: string;
    }[]
  }
};
export const archiveCategories = ['Posters', 'Thumbnails', 'Social Media', 'Branding', 'Logos', 'Marketing Creatives', 'Other Visuals'];
export const archiveSlots = [
  {
    file: 'media/brand/pixelmint-society-logo/800.webp',
    title: 'PixelMint Society emblem',
    category: 'Branding',
    alt: 'Circular PixelMint Society mark with a mint leaf, three pixels and the academy wordmark.'
  },
  {
    file: 'media/logos/draughtsmanstudio-logo/791.webp',
    title: 'Draughtsman Studio · Monogram',
    category: 'Logos',
    alt: 'A geometric black monogram over architectural construction lines.'
  },
  {
    file: 'media/logos/archidraft-app-logo/800.webp',
    title: 'ArchiDraft app logo',
    category: 'Logos',
    alt: 'A white interlocking monogram and fine construction lines on black.'
  },
  {
    file: 'media/logos/braight-construction-logo/800.webp',
    title: 'Bright Constructions · Gold monogram',
    category: 'Logos',
    alt: 'A polished gold B formed from high-rise silhouettes on black.'
  },
  {
    file: 'media/logos/barakah-hampers-logo/800.webp',
    title: 'Barakah Hampers identity',
    category: 'Branding',
    alt: 'A pink envelope and floral wreath frame a gold Barakah Hampers wordmark.'
  },
  {
    file: 'media/logos/fs-travels-logo/800.webp',
    title: 'FS Travels logo',
    category: 'Logos',
    alt: 'A gold car silhouette flows into the FS Travels lettering.'
  },
  {
    file: 'media/logos/sg-gravy-logo/800.webp',
    title: 'Spicy Gravy monogram',
    category: 'Logos',
    alt: 'A chef’s hat and red chillies frame the Spicy Gravy monogram.'
  },
  {
    file: 'media/logos/vxt-logo/800.webp',
    title: 'VXT sports crest',
    category: 'Logos',
    alt: 'A gold VXT sports crest on green turf, flanked by a batter and a football.'
  },
  {
    file: 'media/posters/archidraft-launch-poster/800.webp',
    title: 'Archi Draft · Launch poster',
    category: 'Posters',
    alt: 'An architectural model rises from a drafting board beneath the Archi Draft wordmark.'
  },
  {
    file: 'media/posters/draughtsman-studio-poster/800.webp',
    title: 'Draughtsman Studio poster',
    category: 'Posters',
    alt: 'A drafting-services list laid out like an architectural drawing.'
  },
  {
    file: 'media/posters/perfume-poster/800.webp',
    title: 'Botanical fragrance poster',
    category: 'Posters',
    alt: 'A teal perfume bottle surrounded by looping cyan ribbons.'
  },
  {
    file: 'media/posters/big-bites-poster/800.webp',
    title: 'Big Bites campaign poster',
    category: 'Posters',
    alt: 'A stacked burger fills a dark, warmly lit Big Bites poster.'
  },
  {
    file: 'media/posters/vxt-poster1/800.webp',
    title: 'Visharam Xpress Premier League',
    category: 'Posters',
    alt: 'Emerald auction-day artwork featuring a gold gavel on a floodlit pitch.'
  },
  {
    file: 'media/posters/watches-poster/800.webp',
    title: 'Chronograph podium visual',
    category: 'Posters',
    alt: 'A gold and silver watch collection displayed on a black podium.'
  },
  {
    file: 'media/posters/nirray-poster/800.webp',
    title: 'Nirray architectural poster',
    category: 'Posters',
    alt: 'A modern house at dusk beside a cream architectural services column.'
  },
  {
    file: 'media/posters/shewarma-corner-poster/800.webp',
    title: 'Shawarma Corner · Ramadan edition',
    category: 'Posters',
    alt: 'A steaming bowl of chicken haleem with gold type on black.'
  },
  {
    file: 'media/posters/100k-celebration-poster/800.webp',
    title: '100K celebration poster',
    category: 'Marketing Creatives',
    alt: 'Portrait framed by a gold 100K and an emerald ribbon.'
  },
  {
    file: 'media/posters/chennai-keys-banner/800.webp',
    title: 'Chennai Keys showcase banner',
    category: 'Marketing Creatives',
    alt: 'A red car and key fob on a charcoal banner above a row of vehicle emblems.'
  },
  {
    file: 'media/posters/as-overses-education/800.webp',
    title: 'AS Overseas Education · Study abroad',
    category: 'Social Media',
    alt: 'Blue and white overseas medical education poster with a group of students.'
  },
  {
    file: 'media/posters/zan-cafe-poster/800.webp',
    title: 'Zan Café franchise creative',
    category: 'Social Media',
    alt: 'Zan Café franchise poster in hot pink and green with pizza and burgers.'
  },
  {
    file: 'media/thumbnails/youtube-thumbnails-2/800.webp',
    title: 'Start your own bakery',
    category: 'Thumbnails',
    alt: 'A chef between a wood-fired oven and modern bakery equipment.'
  },
  {
    file: 'media/thumbnails/instgram-thumbnails-2/800.webp',
    title: 'Ranipet · Festival feature',
    category: 'Thumbnails',
    alt: 'A festive presenter portrait against fireworks over Ranipet.'
  },
  {
    file: 'media/cards/as-supplies-visting-card-front/800.webp',
    title: 'AS Supplies · Visiting card',
    category: 'Other Visuals',
    alt: 'AS Supplies card with blue waves and a row of disposable products.'
  },
  {
    file: 'media/cards/shewarma-corner-visting-card-front/800.webp',
    title: 'Shawarma Corner · Visiting card',
    category: 'Other Visuals',
    alt: 'Black and orange card with the Shawarma Corner emblem beside a grilled wrap.'
  }
];
export const pricing = {
  verified: false,
  price: null,
  currency: 'INR',
  deliverables: [],
  revisions: null,
  delivery: null,
  extras: [],
  available: false
};
export const budgetRanges = ['Prefer to discuss', 'Under ₹50,000', '₹50,000–₹1 lakh', '₹1–3 lakh', 'Over ₹3 lakh'];
export const stats: {
  name: string;
  value: string;
  verified: boolean;
}[] = [];
export const testimonials = ['Rajesh Menon', 'Fatima Al Hassan', 'Arjun Krishnamurthy', 'Priya Chandran', 'Mohammed Al Rashid'].map(name => ({
  name,
  quote: '',
  verified: false
}));
