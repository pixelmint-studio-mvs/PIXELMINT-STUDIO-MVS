'use client';
import {useEffect,useState} from 'react';
import {isWorkerApiMode,workerRequest} from '../programmes/client-api';
import { AppNames } from '@/components/AppIcons';
import Link from 'next/link';
import { arenaStatus, arenaClosingDate, arenaPrizes, arenaSteps, specialAwards, arenaRubric, arenaAllowedTools, arenaFaq } from '@/config/arena';
import { community } from '@/config/community';
import { studio } from '@/config/site';
import { ArenaCover, ArenaPodium, ArenaStudies, ArenaThemes } from './ArenaArt';
import { Countdown } from './Countdown';

export function Arena() {
  const [published,setPublished]=useState<typeof community.arena.challenges | null>(null);
  useEffect(()=>{
    if(!isWorkerApiMode())return;
    let active=true;
    void workerRequest<{challenges:{title:string;description:string;status:string;startsAt:string|null;endsAt:string|null}[]}>('/public/arena/challenges')
      .then(({challenges})=>{if(active)setPublished(challenges.map(c=>({title:c.title,description:c.description,status:c.status,starts:c.startsAt??'',ends:c.endsAt??''})))})
      .catch(()=>{});
    return ()=>{active=false};
  },[]);
  const challenges=published ?? community.arena.challenges;
  const open=challenges.find(c=>c.status.toLowerCase()==='open');
  const status=published ? open?'Open':challenges.some(c=>c.status==='judging')?'Judging':'Closed' : arenaStatus;
  const closing=published ? open?.ends : arenaClosingDate;
  const events=challenges.filter(c=>Number.isFinite(Date.parse(c.starts))).map(c=>({
    '@context':'https://schema.org','@type':'Event',name:c.title,description:c.description,startDate:c.starts,
    ...(Number.isFinite(Date.parse(c.ends))?{endDate:c.ends}:{}),url:studio.origin+'/arena/',
    eventAttendanceMode:'https://schema.org/OnlineEventAttendanceMode',location:{'@type':'VirtualLocation',url:studio.origin+'/arena/'},
    organizer:{'@type':'Organization',name:studio.name,url:studio.origin}
  }));
  return <>
    {events.length>0 && <script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(events).replace(/</g,'\\u003c')}}/>}
    <ArenaCover status={status}>{closing && Number.isFinite(Date.parse(closing)) && <Countdown date={closing}/>}</ArenaCover>
    <ArenaThemes/>
    <section className="programme-wrap programme-section" aria-labelledby="arena-rubric-heading">
      <div className="desk-heading">
        <span className="receipt-code">100% HUMAN-CREATED · HUMAN-JUDGED</span>
        <h2 id="arena-rubric-heading">Judging rubric &amp; creative standards</h2>
        <p>Every entry is crafted directly by human creators using design, illustration, photography, or 3D tools—never generative AI imagery—and evaluated on a published 100-point rubric.</p>
      </div>
      <div className="gallery-wall" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(220px, 100%), 1fr))' }}>
        {arenaRubric.map((item) => (
          <article key={item.id} className="record-panel">
            <span className="receipt-code">{item.weight}</span>
            <h3 style={{ marginTop: 8 }}>{item.label}</h3>
            <p>{item.detail}</p>
          </article>
        ))}
      </div>
      <div className="record-panel">
        <h3>Allowed Tools &amp; Deliverables</h3>
        <p>Permitted workflows: <AppNames text={arenaAllowedTools.join(' · ')}/>. Entrants upload PNG, JPEG, or WebP artwork (max 5 MB), process notes, and explicit tool/licensed-asset disclosures.</p>
      </div>
    </section>
    {challenges.length>0 && <section className="programme-wrap programme-section"><h2>Challenge desk</h2>{challenges.map(challenge=>
      <article key={challenge.title}><h3>{challenge.title}</h3><p>{challenge.description}</p><p>{[challenge.status,challenge.starts,challenge.ends].filter(Boolean).join(' · ')}</p></article>)}</section>}
    <ArenaStudies/>
    <ArenaPodium prizes={arenaPrizes}/>
    <section className="programme-wrap award-section"><h2>Special awards</h2><ul className="award-list">{specialAwards.map(label=><li key={label}>{label}</li>)}</ul></section>
    <section className="programme-wrap programme-section programme-split"><div><h2>From entry<br/>to exhibition.</h2>
      <div className="arena-journey-links"><Link className="programme-link" href="/arena/rules/">Read the competition rules</Link>
      <Link className="programme-link" href="/arena/gallery/">Visit the competition gallery</Link></div></div>
      <ol className="journey-list">{arenaSteps.map(([name,detail])=><li key={name}><h3>{name}</h3><p>{detail}</p></li>)}</ol></section>
    <section className="programme-wrap programme-section programme-split">
      <div><h2>Arena questions</h2><p>Every rule matches what the platform enforces—100% human-created, moderated, and consent-gated.</p><Link className="programme-link" href="/arena/rules/">Full competition rules</Link></div>
      <div className="society-faq">{arenaFaq.map(([q,a])=><details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div>
    </section>
    <section className="programme-close"><div className="programme-wrap"><div><span>Free to enter</span><h2>Are you ready?</h2></div>
      <div className="arena-close-actions"><Link className="prog-button" href="/arena/register/">Enter the Arena</Link>
        <Link className="programme-link" href="/arena/submit/">Submit an existing entry</Link></div></div></section>
  </>;
}
