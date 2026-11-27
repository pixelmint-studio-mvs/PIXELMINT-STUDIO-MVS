'use client';

import {useEffect, useState, type FormEvent} from 'react';
import {communityApi, isWorkerApiMode, request} from './client-api';
import './desk.css';

type Entry = {id:string; group:'society'|'arena'; name:string; email:string; programme:string; status:string; score:number|null;
  entry?:string; submission?:{title:string;description:string;disclosure:string;permission:boolean;credit:string};
  published:boolean; coursework?:{link:string;note:string}; paymentReference?:string; paymentVerified:boolean; liveUrl:string; certificate?:string};

export function StudioDesk() {
  if (isWorkerApiMode() || process.env.NEXT_PUBLIC_CONSOLE_URL) {
    const consoleUrl = process.env.NEXT_PUBLIC_CONSOLE_URL || 'https://console.pixelmintstudiomvs.com';
    return (
      <section className="studio-desk">
        <header>
          <h1>PIXELMINT CONSOLE</h1>
          <p>Studio administration, student review, keys, certificates, and Arena moderation run on the isolated PIXELMINT CONSOLE application.</p>
        </header>
        <div className="record-panel">
          <p>For security isolation, admin authentication uses Firebase RBAC on the dedicated Console deployment.</p>
          <a className="button primary" href={consoleUrl} target="_blank" rel="noreferrer">Open PIXELMINT CONSOLE</a>
        </div>
      </section>
    );
  }
  return <LegacyStudioDesk />;
}

function LegacyStudioDesk() {
  const [rows,setRows]=useState<Entry[]|null>(null),[group,setGroup]=useState<'society'|'arena'>('society');
  const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
  useEffect(()=>{
    let active=true;
    request<Entry[]>('/staff/records').then(list=>{if(active)setRows(list);}).catch(error=>{if(active && error.status!==401)setMessage(error.message);}).finally(()=>{if(active)setLoading(false);});
    return ()=>{active=false;};
  },[]);
  async function change(route:string,data:unknown) {
    if(busy)return;
    setBusy(true);setMessage('');
    try {
      await request('/staff/'+route,data);
      if(route==='logout')setRows(null);
      else {setRows(await request<Entry[]>('/staff/records'));if(route==='review')setMessage('Review saved.');}
    } catch(error){if((error as {status?:number}).status===401)setRows(null);setMessage((error as Error).message);}
    finally{setBusy(false);}
  }
  function form(e:FormEvent<HTMLFormElement>){e.preventDefault();return Object.fromEntries(new FormData(e.currentTarget));}
  return <section className="studio-desk"><header><h1>Studio review desk</h1><p>Society admissions and Arena artwork reviews.</p></header>
    {loading?<p role="status">Opening the desk…</p>:rows===null?<form className="flow-form" onSubmit={e=>void change('login',form(e))}>
      <label>Studio access key<input type="password" name="key" autoComplete="current-password" required/></label><button className="button primary" disabled={busy}>Open review desk</button></form>:<>
      <div className="desk-tabs"><button aria-pressed={group==='society'} onClick={()=>setGroup('society')}>Society</button><button aria-pressed={group==='arena'} onClick={()=>setGroup('arena')}>Arena</button>
        <button disabled={busy} onClick={()=>void change('logout',{})}>Sign out</button></div>
      <h2>{group==='society'?'Society applications':'Arena entries'}</h2>
      {!rows.some(row=>row.group===group) && <p>No {group==='society'?'applications':'entries'} yet.</p>}
      {rows.filter(row=>row.group===group).map(row=>{
        const review=(action:string,extra={})=>void change('review',{id:row.id,action,...extra});
        return <details className="desk-card" key={row.id}><summary><strong>{row.name}</strong><span>{row.programme}</span><span>{row.status}</span></summary>
          <div className="desk-record"><p>{row.email}</p>
          {group==='society'?<>
            {row.score!==null && <p>Entrance assessment · {row.score}%</p>}
            {row.status==='Application submitted' && <button disabled={busy} onClick={()=>review('assign')}>Assign entrance exam</button>}
            {['Examination completed','Waitlisted'].includes(row.status) && <div className="desk-tabs"><button disabled={busy} onClick={()=>review('select')}>Select applicant</button>{row.status!=='Waitlisted' && <button disabled={busy} onClick={()=>review('decline')}>Place on waitlist</button>}</div>}
            {row.coursework && <><h3>Capstone submission</h3><a href={row.coursework.link} target="_blank" rel="noopener noreferrer">Open submitted project</a><p>{row.coursework.note}</p>
              {row.certificate?<p>Issued certificate · {row.certificate}</p>:<button disabled={busy} onClick={()=>review('issue')}>Issue completion certificate</button>}</>}
            {row.paymentReference && <><h3>Optional live class</h3><p>Payment reference · {row.paymentReference}</p>{row.paymentVerified?<p>Class access activated.</p>:
              <form className="flow-form" onSubmit={e=>review('live',form(e))}><label>Class link<input name="url" type="url" required placeholder="https://"/></label><button disabled={busy}>Confirm payment and release link</button></form>}</>}
          </>:row.submission?<><h3>{row.submission.title}</h3><p>{row.submission.description}</p><p>AI disclosure · {row.submission.disclosure}</p>
            <a href={communityApi+'/staff/art/'+row.entry} target="_blank" rel="noopener noreferrer">Inspect submitted artwork</a>
            <p>{row.submission.permission?'Gallery credit · '+row.submission.credit:'Private submission. The participant has not granted gallery permission.'}</p>
            <div className="desk-tabs">{row.status==='Artwork submitted' && <button disabled={busy} onClick={()=>review('reviewed')}>Mark reviewed</button>}
            {row.submission.permission && <button disabled={busy} onClick={()=>review(row.published?'unpublish':'publish')}>{row.published?'Remove from gallery':'Publish to gallery'}</button>}</div>
          </>:<p>Waiting for artwork.</p>}</div></details>;
      })}
    </>}
    <p role="status">{message}</p></section>;
}
