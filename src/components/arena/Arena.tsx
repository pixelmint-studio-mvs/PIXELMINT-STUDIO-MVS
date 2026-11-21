import Link from 'next/link';
import { arenaStatus, arenaClosingDate, arenaPrizes, arenaSteps, specialAwards } from '@/config/arena';
import { community } from '@/config/community';
import { studio } from '@/config/site';
import { ArenaCover, ArenaPodium, ArenaStudies, ArenaThemes } from './ArenaArt';
import { Countdown } from './Countdown';

export function Arena() {
  const challenges=community.arena.challenges;
  const events=challenges.filter(c=>Number.isFinite(Date.parse(c.starts))).map(c=>({
    '@context':'https://schema.org','@type':'Event',name:c.title,description:c.description,startDate:c.starts,
    ...(Number.isFinite(Date.parse(c.ends))?{endDate:c.ends}:{}),url:studio.origin+'/arena/',
    eventAttendanceMode:'https://schema.org/OnlineEventAttendanceMode',location:{'@type':'VirtualLocation',url:studio.origin+'/arena/'},
    organizer:{'@type':'Organization',name:studio.name,url:studio.origin}
  }));
  return <>
    {events.length>0 && <script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(events).replace(/</g,'\\u003c')}}/>}
    <ArenaCover status={arenaStatus}>{arenaClosingDate && <Countdown date={arenaClosingDate}/>}</ArenaCover>
    <ArenaThemes/>
    {challenges.length>0 && <section className="programme-wrap programme-section"><h2>Challenge desk</h2>{challenges.map(challenge=>
      <article key={challenge.title}><h3>{challenge.title}</h3><p>{challenge.description}</p><p>{[challenge.status,challenge.starts,challenge.ends].filter(Boolean).join(' · ')}</p></article>)}</section>}
    <ArenaStudies/>
    <ArenaPodium prizes={arenaPrizes}/>
    <section className="programme-wrap award-section"><h2>Special awards</h2><ul className="award-list">{specialAwards.map(label=><li key={label}>{label}</li>)}</ul></section>
    <section className="programme-wrap programme-section programme-split"><div><h2>From entry<br/>to exhibition.</h2>
      <div className="arena-journey-links"><Link className="programme-link" href="/arena/rules/">Read the competition rules</Link>
      <Link className="programme-link" href="/arena/gallery/">Visit the competition gallery</Link></div></div>
      <ol className="journey-list">{arenaSteps.map(([name,detail])=><li key={name}><h3>{name}</h3><p>{detail}</p></li>)}</ol></section>
    <section className="programme-close"><div className="programme-wrap"><div><span>Free to enter</span><h2>Are you ready?</h2></div>
      <div className="arena-close-actions"><Link className="prog-button" href="/arena/register/">Enter the Arena</Link>
        <Link className="programme-link" href="/arena/submit/">Submit an existing entry</Link></div></div></section>
  </>;
}
