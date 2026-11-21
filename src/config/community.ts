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
// Paths are reserved destinations, not claims about the filenames of the missing originals.
export const archiveSlots = [
  { file: 'showcase/piece-01.webp', title: '', category: 'Other Visuals', alt: '' },
  { file: 'showcase/piece-02.webp', title: '', category: 'Other Visuals', alt: '' },
  { file: 'showcase/piece-03.webp', title: '', category: 'Other Visuals', alt: '' },
  { file: 'showcase/piece-04.webp', title: '', category: 'Other Visuals', alt: '' },
  { file: 'showcase/piece-05.webp', title: '', category: 'Other Visuals', alt: '' },
  { file: 'showcase/piece-06.webp', title: '', category: 'Other Visuals', alt: '' },
  { file: 'showcase/piece-07.webp', title: '', category: 'Other Visuals', alt: '' },
  { file: 'showcase/piece-08.webp', title: '', category: 'Other Visuals', alt: '' },
  { file: 'showcase/piece-09.webp', title: '', category: 'Other Visuals', alt: '' },
  { file: 'showcase/piece-10.webp', title: '', category: 'Other Visuals', alt: '' },
  { file: 'showcase/piece-11.webp', title: '', category: 'Other Visuals', alt: '' },
  { file: 'showcase/piece-12.webp', title: '', category: 'Other Visuals', alt: '' },
  { file: 'showcase/piece-13.webp', title: '', category: 'Other Visuals', alt: '' },
  { file: 'showcase/piece-14.webp', title: '', category: 'Other Visuals', alt: '' },
  { file: 'showcase/piece-15.webp', title: '', category: 'Other Visuals', alt: '' },
  { file: 'showcase/piece-16.webp', title: '', category: 'Other Visuals', alt: '' },
  { file: 'showcase/piece-17.webp', title: '', category: 'Other Visuals', alt: '' },
  { file: 'showcase/piece-18.webp', title: '', category: 'Other Visuals', alt: '' },
  { file: 'showcase/piece-19.webp', title: '', category: 'Other Visuals', alt: '' },
  { file: 'showcase/piece-20.webp', title: '', category: 'Other Visuals', alt: '' },
  { file: 'showcase/piece-21.webp', title: '', category: 'Other Visuals', alt: '' },
  { file: 'showcase/piece-22.webp', title: '', category: 'Other Visuals', alt: '' },
  { file: 'showcase/piece-23.webp', title: '', category: 'Other Visuals', alt: '' },
  { file: 'showcase/piece-24.webp', title: '', category: 'Other Visuals', alt: '' }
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
