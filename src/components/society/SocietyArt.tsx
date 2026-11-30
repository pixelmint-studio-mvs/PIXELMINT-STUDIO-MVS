'use client';

import { AppNames } from '@/components/AppIcons';
import Image from 'next/image';
import Link from 'next/link';
import { useId, useRef, useState, type KeyboardEvent } from 'react';
import type { society } from '@/config/society';
import { useIntakeStatus } from '../programmes/use-intake-status';
import './society-art.css';

const imageRoot = '/programmes/society';
type Course = (typeof society.courses)[number];

function SocietySeal({source}: {source: string}) {
  const circle = useId();
  return <span className="academy-seal">
    <Image src={source} alt="PixelMint Society seal" width={52} height={52}/>
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <defs><path id={circle} d="M50,50m-42,0a42,42 0 1,1 84,0a42,42 0 1,1 -84,0"/></defs>
      <text><textPath href={'#'+circle} textLength="263" lengthAdjust="spacing">{'LEARN • CREATE • EARN • '.repeat(2)}</textPath></text>
    </svg>
  </span>;
}

export function SocietyCover({seal,enrolling:publishedOpen,cohort,courseCount,lessonCount}: {
  seal?:string; enrolling:boolean; cohort:string; courseCount:number; lessonCount:number;
}) {
  const enrolling = useIntakeStatus('society',publishedOpen);
  return <header className="academy-cover">
    <div className="academy-hero-scene">
      <picture className="academy-hero-photo">
        <source media="(max-width: 680px)" srcSet={imageRoot+'/cover-small.webp'}/>
        <Image src={imageRoot+'/cover.webp'} alt="Modern creative design and AI laboratory with luminous digital interfaces, architectural prototypes, and botanical studio views." fill sizes="100vw" loading="eager" fetchPriority="high"/>
      </picture>
      <div className="academy-hero-copy">
        <div className="academy-intake"><span>{cohort}</span><span>{enrolling?'Applications open':'Applications closed'}</span></div>
        <h1><span>The PixelMint</span>Society<span className="academy-period" aria-hidden="true">.</span></h1>
        <p>Learn design and AI by making things. Build a portfolio through practical projects, work alongside other creators and earn a verified certificate.</p>
        <div className="academy-cover-actions">
          <Link href="/society/register/">Take the entrance test</Link>
          <Link href="/society/portal/login/">Student portal</Link>
        </div>
      </div>
    </div>
    <div className="academy-cover-foot">
      <div className="academy-lockup">
        <Image src="/brand/pms-logo-header.webp" alt="PixelMint Studio" width={33} height={33}/>
        {seal && <><span aria-hidden="true">×</span><SocietySeal source={seal}/></>}
      </div>
      <dl>
        <div><dt>Free courses</dt><dd>{String(courseCount).padStart(2,'0')}</dd></div>
        <div><dt>Practical lessons</dt><dd>{lessonCount}</dd></div>
        <div><dt>Certificate</dt><dd>Free</dd></div>
        <div><dt>Credentials</dt><dd>Verified</dd></div>
      </dl>
    </div>
  </header>;
}

export function SocietyCourses({courses}: {courses:readonly Course[]}) {
  return <section className="academy-curriculum" id="courses" aria-labelledby="society-courses-heading">
    <header className="academy-heading"><h2 id="society-courses-heading">The curriculum.</h2><p>Choose a discipline and explore the project you’ll build, from the first exercise to the final critique.</p></header>
    <div className="academy-course-grid">{courses.map(course =>
      <article className="academy-course" key={course.id}>
        <div className="academy-course-image"><Image src={imageRoot+'/'+(['canva','figma','antigravity','portfolio'].includes(course.id)?course.id:'critique')+'.webp'} alt={course.alt} fill sizes="(max-width: 700px) 90vw, 44vw"/></div>
        <div className="academy-course-body">
          <div className="academy-course-meta"><span>Free course</span><span>{course.topics.length} modules</span></div>
          <h3><AppNames text={course.name}/></h3>
          <p className="academy-course-task">{course.task}</p>
          <dl className="academy-course-timing">
            <div><dt>Self-paced</dt><dd>{course.selfWeeks} weeks</dd></div>
            <div><dt>Live classes</dt><dd>{course.liveWeeks} {course.liveWeeks===1?'week':'weeks'}</dd></div>
          </dl>
          <details className="academy-modules"><summary>Course outline</summary>
            <ol>{course.topics.map(topic=><li key={topic}>{topic}</li>)}</ol>
          </details>
          <Link className="academy-course-apply" aria-label={'Application details for '+course.name} href={'/society/register/?course='+encodeURIComponent(course.id)}>Application details</Link>
        </div>
      </article>
    )}</div>
  </section>;
}

const workshops = [
  {key:'identity',label:'Identity',name:'A mark for a plant exchange',prompt:'Turn the folded silhouette of a fern into a single-colour mark for a neighbourhood plant exchange.',
    image:'A raised green fern emblem pressed into textured cream paper.',tool:'Figma or Canva',deliverable:'A vector mark and a one-colour application.',review:'Check the silhouette at 24 pixels and on a small printed label.'},
  {key:'poster',label:'Posters',name:'One shape, two inks',prompt:'Build a screenprint-inspired event poster from a circle, a limited palette and a clear reading order.',
    image:'A cobalt and vermilion geometric poster photographed on a workshop wall.',tool:'Canva or Figma',deliverable:'An A3 poster and a square social crop.',review:'Keep the main shape readable from across a room and in the smaller crop.'},
  {key:'cover-design',label:'Cover design',name:'A split second on the track',prompt:'Frame a cycling story in a single still. Use the curve of the track to lead the eye to the rider.',
    image:'A cycling cover study with a rider leaning into the curve of a green track.',tool:'Figma or a photo editor',deliverable:'A 16:9 cover and a portrait adaptation.',review:'The subject and direction of motion should survive both crops.'},
  {key:'print',label:'Print',name:'A tactile calling card',prompt:'Design a two-sided calling card around a single embossed mark, using paper and negative space to establish hierarchy.',
    image:'A fan of mint and dark green cards with a raised mark.',tool:'A layout tool with PDF export',deliverable:'A front, reverse and print-ready PDF.',review:'Check trim, bleed, type size and the alignment of both sides.'},
  {key:'motion',label:'Motion',name:'An arc in six frames',prompt:'Translate a ball’s bounce into six storyboard frames. Change the spacing between positions to suggest weight.',
    image:'Storyboard frames of a yellow ball tracing an arc across a dark design table.',tool:'Figma or an animation editor',deliverable:'A six-frame storyboard and a short looping study.',review:'Look for a clear apex, a convincing landing and a smooth loop.'}
] as const;

export function SocietyWorkshops() {
  const [active,setActive] = useState(0);
  const tabs = useRef<HTMLDivElement>(null);
  const id = useId();

  function navigate(event: KeyboardEvent<HTMLButtonElement>,index:number) {
    const count=workshops.length;
    const next=({Home:0,End:count-1,ArrowLeft:(index+count-1)%count,ArrowRight:(index+1)%count} as Record<string,number>)[event.key];
    if(next===undefined)return;
    event.preventDefault();
    setActive(next);
    tabs.current?.querySelectorAll('button')[next]?.focus();
  }
  return <section className="academy-workshops" id="society-work" aria-labelledby="society-workshop-heading">
    <header className="academy-heading"><h2 id="society-workshop-heading">The practice room.</h2><p>Try a Society workshop brief. Each exercise pairs a visual reference with a deliverable and a way to review it.</p></header>
    <div className="academy-tabs" ref={tabs} role="tablist" aria-label="Workshop discipline">
      {workshops.map((work,index)=><button type="button" role="tab" key={work.key} id={id+'-tab-'+index} aria-controls={id+'-panel-'+index}
        aria-selected={active===index} tabIndex={active===index?0:-1} onClick={()=>setActive(index)} onKeyDown={event=>navigate(event,index)}>{work.label}</button>)}
    </div>
    {workshops.map((work,index)=><div key={work.key} id={id+'-panel-'+index} role="tabpanel" tabIndex={0} aria-labelledby={id+'-tab-'+index} hidden={active!==index}>
      {active===index && <article className="academy-exercise"><div className="academy-exercise-picture"><Image src={imageRoot+'/'+work.key+'.webp'} alt={work.image} fill sizes="(max-width: 700px) 91vw, 43vw"/></div>
        <div className="academy-exercise-copy"><h3>{work.name}</h3><p>{work.prompt}</p>
          <dl><div><dt>Tools</dt><dd><AppNames text={work.tool}/></dd></div><div><dt>Deliverable</dt><dd>{work.deliverable}</dd></div><div><dt>Review</dt><dd>{work.review}</dd></div></dl>
        </div></article>}
    </div>)}
  </section>;
}
