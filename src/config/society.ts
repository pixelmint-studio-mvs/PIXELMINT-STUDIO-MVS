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
    ['How do I check admission and what to do next?','Sign in on the Society status or portal page. The top card immediately tells you your admission status, Student ID (stu-xxxxx@pms), where you left off, and your single next step.'],
    ['How does selection and the entrance exam work?','Register for an open cohort and complete the server-timed 30-question exam (15 minutes, one attempt). Your answers save as you progress and closing/reloading resumes the same active deadline.'],
    ['What if I lose my Student Access Key (PMS-STU-)?','Sign in with your verified email and click Recover / Rotate lost key inside the Student Portal. Your prior key is immediately revoked and replaced—never sent over plain email.'],
    ['When does my certificate issue and how is it verified?','Your verifiable PDF/QR certificate is issued automatically once all published lessons are completed and all required deliverables are approved. Anyone can check a reference on /society/verify/ (revoked records hide holder details).'],
    ['How do live classes and payment work?','Core Society courses, materials, and certificates are completely free (₹0). Optional live sessions activate only after an administrator verifies your UPI payment reference.'],
    ['Who can see my documents and progress?','Each student account is strictly isolated by verified Firebase UID and server ownership checks; no other student can inspect your applications, keys, exam attempts, or files.']
  ]
} as const;

