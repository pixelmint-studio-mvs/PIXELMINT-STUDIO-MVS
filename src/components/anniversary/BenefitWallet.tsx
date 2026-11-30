'use client';
import {useEffect,useState,type FormEvent} from 'react';
import Link from 'next/link';
import type {User} from 'firebase/auth';
import {subscribeFirebaseAuth} from '@/lib/firebase-client';
import {MemberAuthPanel} from '../programmes/MemberAuthPanel';
import {isWorkerApiMode,workerDownloadBlob,workerRequest} from '../programmes/client-api';

type Card={cardNumber:string;category:string;status:string;validThrough:string};
type Order={id:string;customerName:string;service:string;placedAt:string;projectReference:string|null;card:Card|null};
import type {CampaignPhase as Phase} from './campaign-clock';

export function BenefitWallet({phase}:{phase:Phase}) {
  const [user,setUser]=useState<User|null|undefined>(undefined);
  useEffect(()=>subscribeFirebaseAuth(setUser),[]);
  if(!isWorkerApiMode())return <p>The anniversary service is unavailable. Please try again later.</p>;
  if(user===undefined)return <p role="status">Checking your account…</p>;
  if(!user || !user.emailVerified)return <MemberAuthPanel user={user} title="Your anniversary benefit" subtitle="Sign in with a verified email to place an order or view your card."/>;
  return <AccountOrder key={user.uid} user={user} phase={phase}/>;
}

function AccountOrder({user,phase}:{user:User;phase:Phase}) {
  const [order,setOrder]=useState<Order|null>(null);
  const [loading,setLoading]=useState(true),[failed,setFailed]=useState(false),[attempt,setAttempt]=useState(0);
  const [busy,setBusy]=useState(false),[message,setMessage]=useState('');
  const [image,setImage]=useState(''),[view,setView]=useState(false);
  useEffect(()=>{
    let active=true;
    void user.getIdToken().then(token=>workerRequest<{order:Order|null}>('/offers/mine',{token}))
      .then(result=>{if(active){setOrder(result.order);setFailed(false);setMessage('')}})
      .catch(()=>{if(active){setFailed(true);setMessage('Your order could not be loaded. Please retry.')}})
      .finally(()=>{if(active)setLoading(false)});
    return ()=>{active=false};
  },[user,attempt]);
  useEffect(()=>()=>{if(image)URL.revokeObjectURL(image)},[image]);
  function refresh(){setLoading(true);setAttempt(n=>n+1)}
  async function place(e:FormEvent<HTMLFormElement>){
    e.preventDefault();const fields=new FormData(e.currentTarget);
    setBusy(true);setMessage('');
    try{
      const token=await user.getIdToken();
      const result=await workerRequest<{order:Order}>('/offers/orders',{method:'POST',token,body:{
        service:fields.get('service'),customerName:fields.get('name'),brief:fields.get('brief'),acceptedTerms:fields.has('terms')
      }});
      setOrder(result.order);
    }catch(e){setMessage(e instanceof Error?e.message:'Submission failed. Please retry.')}
    finally{setBusy(false)}
  }
  async function showCard(download:boolean){
    setBusy(true);setMessage('');
    let url='';
    try{
      const token=await user.getIdToken();
      const {blob}=await workerDownloadBlob('/offers/card',token);
      url=URL.createObjectURL(blob);
      if(!download){setImage(url);setView(true);url='';return}
      const bitmap=new window.Image();bitmap.src=url;await bitmap.decode();
      const canvas=document.createElement('canvas');canvas.width=2400;canvas.height=1440;
      const ctx=canvas.getContext('2d');if(!ctx)throw Error('Could not prepare the download.');
      ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
      const png=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('Could not create the PNG.')),'image/png'));
      const file=URL.createObjectURL(png);const link=document.createElement('a');link.href=file;link.download=order!.card!.cardNumber+'.png';
      document.body.append(link);link.click();link.remove();window.setTimeout(()=>URL.revokeObjectURL(file),30000);
    }catch{setMessage('The card could not be prepared. Please try again.')}
    finally{if(url)URL.revokeObjectURL(url);setBusy(false)}
  }
  if(loading)return <p role="status">Loading your anniversary order…</p>;
  return <div className="campaign-account">
    {failed?<button className="button secondary" onClick={refresh}>Retry order lookup</button>:order?<><p className="campaign-kicker">Your project</p>
      <h3>{order.card?'First anniversary benefit card':phase==='closed'?'Confirmation window ended':'Awaiting studio confirmation'}</h3>
      <p>{order.customerName} · {order.projectReference || order.id}</p>
      {order.card?<><p>{order.card.category} · <strong>{order.card.status.toUpperCase()}</strong> · Valid through 5 December 2027 IST</p>
        <div className="campaign-actions"><button disabled={busy} onClick={()=>void showCard(false)}>View Benefit Card</button>
        <button disabled={busy} onClick={()=>void showCard(true)}>Download Card <small>PNG</small></button>
        <Link href={'/anniversary/verify/#'+order.card.cardNumber}>Verify card</Link></div>
        {view&&image&&<figure className="campaign-card-image"><img src={image} alt={'First anniversary benefit card for '+order.customerName+', '+order.card.cardNumber}/></figure>}</>:
        <><p>{phase==='closed'?'This order did not receive confirmation during the campaign.':'The studio must approve the scope and confirm this order on 5 December before your card is issued.'}</p><button onClick={refresh}>Refresh status</button></>}
      </>:phase==='open'?<form onSubmit={place} className="campaign-order-form"><h3>Place your anniversary order</h3>
      <label>Customer name on card<input required name="name" maxLength={80} autoComplete="name" defaultValue={user.displayName??''}/></label>
      <label>Service<select required name="service" defaultValue=""><option value="" disabled>Select a service</option><option value="website">Website design and development</option><option value="web-app">Custom web application</option><option value="mobile-app">Mobile application</option><option value="major-digital">Other major digital development</option></select></label>
      <label>Project scope<textarea required name="brief" maxLength={1800} rows={4} placeholder="What should we build, and who will use it?"/></label>
      <label className="campaign-consent"><input required type="checkbox" name="terms"/>I accept the anniversary terms. The studio must confirm my eligible order today.</label>
      <button disabled={busy}>{busy?'Submitting…':'Submit project for confirmation'}</button></form>:
      <p>{phase==='closed'?'No confirmed anniversary card is linked to this account.':'Order placement opens on 5 December 2026, India time.'}</p>}
    {message&&<p role="alert">{message}</p>}
  </div>;
}
