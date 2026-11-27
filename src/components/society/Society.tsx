import Link from 'next/link';
import Image from 'next/image';
import { getMedia } from '@/lib/catalog';
import { society } from '@/config/society';
import { studio } from '@/config/site';
import { SocietyCover, SocietyCourses, SocietyWorkshops } from './SocietyArt';
import { SocietyLiveNotices } from './SocietyLiveNotices';

export function Society() {
  const seal=getMedia({role:'society-logo',limit:1})[0]?.roundel;
  const {courses,journey,mentors,faq}=society;
  const roundel=seal?.['512'];
  const lessons=courses.reduce((sum,c)=>sum+c.topics.length,0);
  return <>
    <SocietyCover seal={seal?.['64']} enrolling={society.enrolling} cohort={society.cohort} courseCount={courses.length} lessonCount={lessons}/>
    <SocietyCourses courses={courses}/>
    <SocietyLiveNotices/>
    <section className="programme-band"><div className="programme-wrap programme-section programme-split"><div className="journey-title"><h2>Your path through<br/>the Society.</h2><Link className="programme-link" href="/society/register/">Application details</Link></div>
      <ol className="journey-list">{journey.map(([name,detail])=><li key={name}><h3>{name}</h3><p>{detail}</p></li>)}</ol></div></section>
    <SocietyWorkshops/>
    <section className="programme-wrap programme-section"><div className="programme-heading"><h2>Choose your path</h2><p>Learn independently or join a live class with a mentor.</p></div>
      <div className="path-grid"><article><h3>Free Learning</h3><strong>₹0</strong><p>All four courses, self-paced resources, practical assignments, capstone, verified certificate, community membership and resource vault.</p><Link className="programme-link" href="/society/register/">Apply for free learning</Link></article>
      <article><header><h3>PixelMint Live</h3><span>Recommended · Optional</span></header><strong>From ₹{Math.min(...courses.map(c=>c.livePrice))}</strong><p>Google Meet classes, direct mentor access, project feedback, priority review and class recordings.</p>
      <dl>{courses.map(c=><div key={c.id}><dt>{c.name}</dt><dd>₹{c.livePrice}</dd></div>)}</dl></article></div>
      <p className="payment-note">Payment is only for optional live classes. Courses, materials and certificates are always free. Live access activates after an admin verifies your UPI payment.</p>
    </section>
    <section className="certificate-section"><div className="programme-wrap programme-section programme-split"><div><h2>A credential<br/>you can verify.</h2><p>Each issued certificate has its own reference in the Society register.</p><Link className="prog-button" href="/society/verify/">Verify a certificate</Link></div>
      <figure className="sample-certificate">{roundel && <Image src={roundel} alt="" width={60} height={60}/>}<figcaption>Sample certificate</figcaption><span>PixelMint Society</span><h3>Certificate of completion</h3><p>Sample learner · Sample course</p><small>Sample ID · PMS-EXAMPLE-0001</small></figure></div></section>
    <section className="programme-wrap programme-section"><div className="programme-heading"><h2>Your mentors</h2></div><div className="mentor-list">{mentors.map(([name,role,detail])=><article key={name}><h3>{name}</h3><span>{role}</span><p>{detail}</p></article>)}</div></section>
    <section className="programme-band"><div className="programme-wrap programme-section programme-split"><div><h2>Entrance test<br/>& integrity.</h2><p>{society.questions} questions. {society.minutes} minutes. One attempt.</p><Link className="programme-link" href="/society/exam/">Open entrance test</Link></div><p className="integrity-copy">Questions are drawn in a random order for each candidate. The server records the deadline, saves answers and scores the attempt. The test uses no camera or microphone.</p></div></section>
    <section className="programme-wrap programme-section programme-split"><div><h2>Society questions</h2><p>For programme news and studio updates</p><div className="programme-actions"><a className="programme-link" href={society.whatsapp}>WhatsApp channel</a><a className="programme-link" href={studio.linkedin}>LinkedIn</a></div></div><div className="society-faq">{faq.map(([q,a])=><details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div></section>
    <script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(courses.map(c=>({'@context':'https://schema.org','@type':'Course',name:c.name,description:c.topics.join(', '),provider:{'@type':'Organization',name:'PixelMint Society',url:studio.origin+'/society/'},isAccessibleForFree:true}))).replace(/</g,'\\u003c')}}/>
  </>;
}
