import courses from './society-courses.json';
export const society = {
  cohort:'Cohort Alpha-2026',
  enrolling:false,
  whatsapp:'https://whatsapp.com/channel/0029Vb8l9UT6WaKnhIO6Uc11',
  questions:30, minutes:15,
  courses,
  journey:[
    ['Apply','Register and take the 30-question entrance test in 15 minutes.'],
    ['Get selected','The Society team reviews applications and assessment results.'],
    ['Learn free','Study the four disciplines at your own pace.'],
    ['Build projects','Develop your work through practical assignments and a capstone.'],
    ['Earn your certificate','Complete the requirements for a free, verifiable credential.'],
    ['Join the community','Share work with peers, meet mentors and follow studio opportunities.']
  ],
  mentors:[['Mohammed Anas','Lead Mentor and Founder','Full-stack development, AI engineering and system architecture.'],['PixelMint Design Faculty','Design mentors','Canva, Figma, interface design and visual identity.'],['Industry Mentor','IT professional','Software engineering practice and career guidance.']],
  faq:[
    ['Who can join?','Students and aspiring creators can apply during an open intake. Selection follows the entrance assessment and team review.'],
    ['How does selection work?','Register, take the timed assessment and check your private application status for the team’s decision.'],
    ['What certificate will I receive?','Learners who complete the course requirements receive a free Society certificate with a registry reference.'],
    ['How do live classes and payment work?','Live classes are optional. The team activates access after verifying the UPI payment for your chosen course.'],
    ['What computer do I need?','Use a laptop or desktop with a current browser and a reliable internet connection for the test and practical work.'],
    ['How do I verify a certificate?','Enter its reference on the Society verification page to check the issuing record.']
  ]
} as const;

