'use client';

import Link from 'next/link';
import type {FormEvent} from 'react';

export type StudentSession = {
  name:string; programme:string; status:string; examScore?:number|null;
  modules:string[]; lessons?:Record<string,string>; progress:string[]; announcements:string[]; certificates:string[];
  assignment?:{theme:string;prompt:string}; assignments?:string[]; capstone?:string; liveAccess?:string; paymentReference?:string;
  coursework?:{link:string;note:string}; submission?:{reference:string;title:string};
};
export function StudentRecord({session:s,statusOnly,busy,save}:{session:StudentSession;statusOnly:boolean;busy:boolean;save:(route:string,data:unknown)=>void}) {
  function submit(event:FormEvent<HTMLFormElement>,route:string){event.preventDefault();save(route,Object.fromEntries(new FormData(event.currentTarget)));}
  const selected=s.status==='Selected';
  return <div className="member-record"><h2>{s.name}</h2><p>{s.programme}</p><div className="record-panel"><h3>{s.status}</h3>
    {typeof s.examScore==='number' && <p>Entrance assessment · {s.examScore}%</p>}
    {s.status==='Examination pending' && <Link href="/society/exam/" className="prog-button">Open entrance exam</Link>}
    {s.status==='Application submitted' && <p>The studio will update your record when the entrance test is assigned.</p>}
    {s.status==='Examination completed' && <p>Your answers have reached the studio. Your selection decision will appear here after review.</p>}
    {s.status==='Waitlisted' && <p>Your application is on the studio’s waitlist.</p>}
    {selected && statusOnly && <Link href="/society/portal/" className="prog-button">Open your course</Link>}
    </div>
    {!statusOnly && selected && <>
      <h3>Course modules</h3><p>{s.progress.filter(m=>s.modules.includes(m)).length} of {s.modules.length} complete</p>
      <ol className="module-list">{s.modules.map(module=><li key={module}><details><summary>{module}</summary>
        {s.lessons?.[module] && <p>{s.lessons[module]}</p>}
        <label><input type="checkbox" checked={s.progress.includes(module)} disabled={busy} onChange={e=>save('progress',{module,done:e.target.checked})}/>Mark complete</label></details></li>)}</ol>
      {!!s.assignments?.length && <><h3>Assignments</h3><ol>{s.assignments.map(task=><li key={task}>{task}</li>)}</ol></>}
      <h3>Capstone</h3><p>{s.capstone || 'Share your final project with the studio for review.'}</p>
      <form className="flow-form" onSubmit={e=>submit(e,'coursework')}><label>Project link<input type="url" name="link" defaultValue={s.coursework?.link} required/></label>
        <label>Process and decisions<textarea name="note" defaultValue={s.coursework?.note} maxLength={2000} required/></label>
        <button className="button primary" disabled={busy}>{s.coursework?'Update capstone':'Submit capstone'}</button></form>
      <h3>Certificates</h3>{s.certificates.length?s.certificates.map(ref=><p key={ref}><Link href={'/society/verify/?reference='+encodeURIComponent(ref)}>{ref}</Link></p>):<p>The studio issues your certificate after reviewing your completed course and capstone.</p>}
      <details className="record-panel"><summary>Optional live classes</summary>
      {s.liveAccess && /^https:\/\//i.test(s.liveAccess)?<a href={s.liveAccess}>Join verified live class</a>:<><p>After making an agreed payment to the studio, enter the transaction reference for review. All self-paced lessons are free.</p>
        <form className="flow-form" onSubmit={e=>submit(e,'payment')}><label>Payment reference<input name="reference" defaultValue={s.paymentReference} maxLength={80} required/></label>
          <button className="button secondary" disabled={busy}>{s.paymentReference?'Update reference':'Send for verification'}</button></form></>}</details>
    </>}
    {!statusOnly && !!s.announcements.length && <><h3>Announcements</h3><ul>{s.announcements.map(a=><li key={a}>{a}</li>)}</ul></>}
  </div>;
}
