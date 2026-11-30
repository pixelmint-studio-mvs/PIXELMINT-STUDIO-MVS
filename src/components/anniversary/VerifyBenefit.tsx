'use client';
import {useEffect,useState,type FormEvent} from 'react';
import {workerRequest,isWorkerApiMode} from '../programmes/client-api';
const dateLabel=(date:string)=>new Intl.DateTimeFormat('en-IN',{timeZone:'Asia/Kolkata',day:'numeric',month:'long',year:'numeric'}).format(new Date(date));
type Result={discountPercent?:number;status:'valid'|'revoked'|'expired'|'redeemed'|'invalid';cardNumber?:string;category?:string;activatedAt?:string;validThrough?:string};
const labels={valid:'Verified · Valid',revoked:'Revoked',expired:'Expired',redeemed:'Verified · Already redeemed',invalid:'Invalid card'};
export function VerifyBenefit(){
  const [input,setInput]=useState(''),[lookup,setLookup]=useState<{ref:string}|null>(null);
  const [result,setResult]=useState<Result|null>(null),[error,setError]=useState('');
  useEffect(()=>{
    const read=()=>{const ref=window.location.hash.slice(1)||new URLSearchParams(window.location.search).get('ref');
      if(ref){setInput(ref);setLookup({ref});setResult(null);setError('')}};
    read();window.addEventListener('hashchange',read);return ()=>window.removeEventListener('hashchange',read);
  },[]);
  useEffect(()=>{
    if(!lookup)return;
    let active=true;
    const request=isWorkerApiMode()?workerRequest<Result>('/offers/verify?ref='+encodeURIComponent(lookup.ref)):Promise.reject(Error());
    void request.then(data=>{if(active)setResult(data)}).catch(()=>{if(active)setError('The register could not be reached. Please retry.')});
    return ()=>{active=false};
  },[lookup]);
  function submit(e:FormEvent){e.preventDefault();setResult(null);setError('');setLookup({ref:input.trim()})}
  return <section className="section paper"><div className="wrap campaign-verify"><p className="campaign-kicker">PixelMint Studio MVS · First anniversary</p><h1>Verify a benefit card.</h1>
    <p>Scan the QR on a card or enter its complete PM1 reference to check the studio register.</p>
    <form onSubmit={submit} className="campaign-order-form"><label>Anniversary card ID<input required value={input} maxLength={80} autoComplete="off" spellCheck={false} onChange={e=>setInput(e.target.value)}/></label><button>Check card</button></form>
    <div aria-live="polite">{error?<p>{error}</p>:lookup&&!result?<p>Checking the register…</p>:result&&<article className="campaign-verify-result"><h2>{labels[result.status]}</h2>
    {result.cardNumber?<><p>{result.cardNumber}</p><p>{result.discountPercent}% off · {result.category}</p><p>{result.activatedAt && <>Activated {dateLabel(result.activatedAt)}</>} · {result.validThrough && <>Valid through {dateLabel(result.validThrough+'T12:00:00+05:30')} IST</>}</p></>:<p>No issued card matches this reference.</p>}</article>}</div></div></section>;
}
