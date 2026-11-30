'use client';
import {useEffect,useRef,useState} from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {ArrowDownRight,ArrowUpRight} from 'lucide-react';
import {usePublishedContent} from './programmes/published-content';
import {isWorkerApiMode,workerRequest} from './programmes/client-api';
import {BenefitWallet} from './anniversary/BenefitWallet';
import {CampaignTerms} from './anniversary/CampaignTerms';
import './studio-event.css';

import {announcementProgress,getAnniversaryClock} from './anniversary/campaign-clock';

function useCampaignClock(){
  const [now,setNow]=useState<number|null>(null);
  useEffect(()=>{
    let active=true,request=0;
    let base=Date.now(),measured=performance.now();
    const tick=()=>setNow(base+performance.now()-measured);
    async function sync(){
      const seq=++request,start=performance.now();
      if(isWorkerApiMode())try{
        const result=await workerRequest<{now:number}>('/offers/clock');
        if(!active||seq!==request)return;
        measured=performance.now();base=result.now+(measured-start)/2;tick();
      }catch{/* Keep ticking from the last available clock. */}
    }
    tick();void sync();
    const timer=window.setInterval(tick,1000);
    const resumed=()=>{if(!document.hidden){tick();void sync()}};
    document.addEventListener('visibilitychange',resumed);
    return ()=>{active=false;clearInterval(timer);document.removeEventListener('visibilitychange',resumed)};
  },[]);
  return now;
}
export function StudioEvent(){
  const now=useCampaignClock();
  const {phase,units}=getAnniversaryClock(now);
  const [show,setShow]=useState(false),[services,setServices]=useState(false);
  const wallet=useRef<HTMLDivElement>(null),details=useRef<HTMLDetailsElement>(null);
  const event=usePublishedContent()?.settings.seasonal_event;
  function reveal(target:'wallet'|'services'){
    if(target==='wallet')setShow(true);else setServices(true);
    requestAnimationFrame(()=>{const node=target==='wallet'?wallet.current:details.current;
      node?.focus({preventScroll:true});node?.scrollIntoView({block:'nearest',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})});
  }
  const eligible=['Website design and development','Custom web applications','Mobile application development','Other studio-approved major digital projects'];
  return <section id="studio-events" className="studio-events" aria-labelledby="anniversary-title">
    <div className="campaign-poster">
      <picture className="campaign-photo">
        <source media="(max-width: 640px)" srcSet="/brand/anniversary-tide-mobile.webp"/>
        <Image src="/brand/anniversary-tide.webp" alt="" width={1672} height={941} sizes="100vw"/>
      </picture>
      <div className="campaign-inner">
        <header className="campaign-mast"><span className="campaign-imprint"><Image src="/brand/pms-logo-header.webp" width={32} height={32} alt=""/>PixelMint Studio MVS</span>
          <span className="campaign-edition">First anniversary</span></header>
        <div className="campaign-story">
          <h2 id="anniversary-title">The anniversary<br/><em>edition.</em></h2>
          <div className="campaign-offer"><strong>50<span>%</span></strong><b>OFF</b></div>
          <p className="campaign-lede">Major website and app development projects, confirmed on <time dateTime="2026-12-05">5 December 2026</time>.</p>
        </div>
        <div className="campaign-ribbon">
          <div className="campaign-time">
            <p className="campaign-kicker">{phase==='open'?'Confirmation closes in':phase==='closed'?'Campaign completed':phase==='loading'?'Anniversary countdown':'Offer opens in'}</p>
            {phase==='before'||phase==='open'?<div className="campaign-clock" role="timer" aria-label="Anniversary countdown">
              {units.map((n,i)=><span key={i}><b>{String(n).padStart(2,'0')}</b><small>{['Days','Hours','Minutes','Seconds'][i]}</small></span>)}</div>:
              <p>{phase==='closed'?'Existing cards are available in your account.':'5 December 2026 · 00:00 IST'}</p>}
            <div className="campaign-track" aria-hidden="true"><i style={{transform:'scaleX('+announcementProgress(now)+')'}}/></div>
            <div className="campaign-dates"><time dateTime="2026-11-29">29 Nov 2026</time><time dateTime="2026-12-05T00:00:00+05:30">05 Dec · 00:00 IST</time></div>
          </div>
          <div className="campaign-actions">
            <button onClick={()=>reveal('wallet')} aria-expanded={show}>{phase==='open'?'Claim Your Anniversary Benefit':phase==='closed'?'Access Your Benefit Card':'Unlock Anniversary Offer'} <ArrowUpRight size={17}/></button>
            <button className="campaign-secondary" onClick={()=>reveal('services')}>Explore Eligible Services <ArrowDownRight size={16}/></button>
          </div>
        </div>
      </div>
    </div>
    <div className="wrap campaign-details">
    {show&&<div className="campaign-wallet" ref={wallet} tabIndex={-1}>
      {phase==='before'?<><p className="campaign-kicker">Opening 5 December</p><h3>Prepare your project.</h3><p>Bring your scope, target platform and launch plans. You can discuss them with the studio now. Return on the anniversary to place the qualifying order.</p><Link className="button secondary" href="/contact/">Prepare an enquiry <ArrowUpRight size={16}/></Link></>:<BenefitWallet phase={phase}/>}
    </div>}
    <div className="campaign-information"><details ref={details} tabIndex={-1} open={services} onToggle={e=>setServices(e.currentTarget.open)}>
      <summary>Eligible services</summary><ul>{eligible.map(text=><li key={text}>{text}</li>)}</ul><Link href="/services/">Explore studio services →</Link></details>
      <details><summary>Offer terms and validity</summary><CampaignTerms/></details><Link className="campaign-register-link" href="/anniversary/verify/">Verify a benefit card <ArrowUpRight size={15}/></Link></div>
    {event?.visible&&event.title&&<aside className="seasonal-event">{event.image&&/^\/[a-zA-Z0-9_/-]+(?:\.[a-zA-Z0-9]+)?$/.test(event.image)&&<Image src={event.image} alt="" width={640} height={360}/>}<div><h3>{event.title}</h3><p>{event.description}</p>{event.link&&/^\/(?!\/)[a-zA-Z0-9/_#?=&-]*$/.test(event.link)&&<Link href={event.link}>Event details →</Link>}</div></aside>}
  </div></section>;
}
