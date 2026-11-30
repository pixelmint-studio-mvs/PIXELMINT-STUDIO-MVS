'use client';
import { AppNames } from '@/components/AppIcons';
import Link from 'next/link';
import Image from 'next/image';
import { useEffect,useState } from 'react';
import { isWorkerApiMode, workerRequest } from '../programmes/client-api';
import { society } from '@/config/society';
import { studio } from '@/config/site';
import { SocietyCover, SocietyCourses, SocietyWorkshops } from './SocietyArt';
import { SocietyLiveNotices, type Announcement } from './SocietyLiveNotices';

type CourseListing = {id:string;title:string;description:string;capstoneBrief:string;selfWeeks:number;liveWeeks:number;livePriceInr:number;modules:{title:string;lessons:unknown[]}[];cohorts:{name:string;status:string}[]};
export function SocietyEdition({seal,roundel}:{seal?:string;roundel?:string}) {
  const [catalog,setCatalog] = useState<{courses:CourseListing[];announcements:Announcement[]}|null>(null);
  useEffect(()=>{
    if(!isWorkerApiMode())return;
    let active=true;
    void workerRequest<{courses:CourseListing[];announcements:Announcement[]}>('/public/society/courses')
      .then(data=>{if(active)setCatalog(data)}).catch(()=>{});
    return ()=>{active=false};
  },[]);
  const {journey,mentors,faq}=society;
  const courses=catalog ? catalog.courses.map(c=>({
    id:c.id, name:c.title, selfWeeks:c.selfWeeks, liveWeeks:c.liveWeeks,livePrice:c.livePriceInr,
    task:c.capstoneBrief || c.description, topics:c.modules.map(m=>m.title),alt:society.courses.find(old=>old.id===c.id)?.alt ?? ''
  })) : society.courses;
  const cohort=catalog?.courses.flatMap(c=>c.cohorts).find(co=>co.status==='open');
  const lessons=catalog ? catalog.courses.reduce((sum,c)=>sum+c.modules.reduce((n,m)=>n+m.lessons.length,0),0) : courses.reduce((sum,c)=>sum+c.topics.length,0);
  return <>
    <SocietyCover seal={seal} enrolling={society.enrolling} cohort={cohort?.name ?? society.cohort} courseCount={courses.length} lessonCount={lessons}/>
    <SocietyCourses courses={courses}/>
    <SocietyLiveNotices announcements={catalog?.announcements ?? []}/>
    <section className="programme-band"><div className="programme-wrap programme-section programme-split"><div className="journey-title"><h2>Your path through<br/>the Society.</h2><Link className="programme-link" href="/society/register/">Application details</Link></div>
      <ol className="journey-list">{journey.map(([name,detail])=><li key={name}><h3>{name}</h3><p>{detail}</p></li>)}</ol></div></section>
    <SocietyWorkshops/>
    <section className="programme-wrap programme-section"><div className="programme-heading"><h2>Choose your path</h2><p>Learn independently or join a live class with a mentor.</p></div>
      <div className="path-grid"><article><h3>Free Learning</h3><strong>₹0</strong><p>Self-paced courses, self-paced resources, practical assignments, capstone, verified certificate, community membership and resource vault.</p><Link className="programme-link" href="/society/register/">Apply for free learning</Link></article>
      <article><header><h3>PixelMint Live</h3><span>Recommended · Optional</span></header><strong>{courses.length ? 'From ₹'+Math.min(...courses.map(c=>c.livePrice)) : 'New sessions to be announced'}</strong><p><AppNames text="Google Meet"/> classes, direct mentor access, project feedback, priority review and class recordings.</p>
      <dl>{courses.map(c=><div key={c.id}><dt><AppNames text={c.name}/></dt><dd>₹{c.livePrice}</dd></div>)}</dl></article></div>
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
