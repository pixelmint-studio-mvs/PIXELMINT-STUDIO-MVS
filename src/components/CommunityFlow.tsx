'use client';

import { useEffect, useRef, useState } from 'react';
import { Registration, BriefReveal } from './programmes/Registration';
import Link from 'next/link';
import {isWorkerApiMode, request} from './programmes/client-api';
import {WorkerCommunityFlow} from './WorkerCommunityFlow';
import {StudentRecord, type StudentSession} from './programmes/StudentRecord';
import './programmes/desk.css';
import { useRouter } from 'next/navigation';
import { PracticeAssessment } from './society/PracticeAssessment';
import { studio } from '@/config/site';
type AnswerSet = Record<string, string>;
type Catalog = {
  id: string;
  name: string;
  courseId?: string;
};
type Question = {
  id: string;
  prompt: string;
  choices: string[];
};
type Exam = {
  title: string;
  questions: Question[];
  answers: AnswerSet;
  deadline?: number;
  complete?: boolean;
  score?: number;
};
type Session = StudentSession;
type Receipt = {
  reference: string;
  accessKey: string;
  assignment?: {theme:string;prompt:string};
  emailed?: boolean;
  examReady?: boolean;
};
function field(name: string, label: string, type = 'text', required = true) {
  return <label>
    {label}
    <input name={name} type={type} required={required} maxLength={name === 'experience' ? 800 : 180} />
  </label>;
}
function payload(f: HTMLFormElement) {
  return Object.fromEntries(new FormData(f));
}
export function CommunityFlow({
  path
}: {
  path: string;
}) {
  if (isWorkerApiMode()) {
    return <WorkerCommunityFlow path={path} />;
  }
  return <LegacyCommunityFlow path={path} />;
}

function LegacyCommunityFlow({
  path
}: {
  path: string;
}) {
  const arena = path.startsWith('arena'),
    slug = path.split('/').pop()!,
    group = arena ? 'arena' : 'society';
  const router=useRouter();
  const [items, setItems] = useState<Catalog[]>([]),
    [offline,setOffline]=useState(false),
    [loaded, setLoaded] = useState(false),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [receipt, setReceipt] = useState<Receipt | null>(null),
    [session, setSession] = useState<Session | null>(null),
    [exam, setExam] = useState<Exam | null>(null),
    [notice, setNotice] = useState(''),
    [cert, setCert] = useState<Record<string, string> | null>(null),
    [q, setQ] = useState(0),
    [confirm, setConfirm] = useState(false),
    [clock, setClock] = useState(0);
  const pending=useRef(false);
  const [galleryPermission,setGalleryPermission]=useState(false);
  const [certificateRef,setCertificateRef]=useState('');
  useEffect(() => {
    let active = true;
    const work = async () => {
      try {
        if (slug === 'verify') {
          const ref=new URLSearchParams(window.location.search).get('reference');
          if(ref && active){setCertificateRef(ref);const record=await request<Record<string,string>>('/society/verify',{reference:ref});if(active)setCert(record);}
          else await request('/society/catalog');
        } else if (slug === 'register') {
          const r = await request<Catalog[]>('/' + group + '/catalog');
          if (active) setItems(r);
        } else if (['exam', 'portal', 'login', 'status', 'submit'].includes(slug)) {
          const r = await request<Session>('/' + group + '/me');
          if (active) {
            setSession(r);
            if(slug==='login')router.replace('/society/portal/');
          }
        } else {
          await request<Catalog[]>('/'+group+'/catalog');
        }
      } catch (e) {
        if (active) {
          const status=(e as {status?:number}).status;
          if(status===404 || status===503 || !status)setOffline(true);
          else if(status!==401)setError((e as Error).message);
        }
      } finally {
        if (active) setLoaded(true);
      }
    };
    void work();
    return () => {
      active = false;
    };
  }, [slug, group, router]);
  useEffect(() => {
    if (!exam?.deadline || exam.complete) return;
    let active = true;
    let finishing = false;
    let retryAfter = 0;
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((exam.deadline! - Date.now()) / 1000));
      setClock(remaining);
      if (remaining || finishing || pending.current || Date.now() < retryAfter) return;
      finishing = true;
      request<Exam>('/society/exam/finish', {})
        .then(result => {
          if (active) {
            setExam(result);
            setError('');
          }
        })
        .catch(() => {
          if (active) setError('Time is up. Reconnecting to retrieve your saved result.');
          retryAfter = Date.now() + 5000;
        })
        .finally(() => {
          finishing = false;
        });
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => {
      active = false;
      clearInterval(t);
    };
  }, [exam?.deadline, exam?.complete]);
  async function action(task: () => Promise<void>) {
    if (pending.current) return;
    pending.current=true;
    setBusy(true);
    setNotice('');
    setError('');
    try {
      await task();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      pending.current=false;
      setBusy(false);
    }
  }
  const login = <form className="flow-form" onSubmit={e => {
    e.preventDefault();
    const body = payload(e.currentTarget);
    void action(async () => {
      await request('/' + group + '/login', body);
      setSession(await request<Session>('/' + group + '/me'));
      if(slug==='login')router.replace('/society/portal/');
      setNotice('Signed in.');
    });
  }}>
    {field('email', 'Registered email', 'email')}
    {field('accessKey', 'Private access key', 'password')}
    <button className="button primary" disabled={busy}>Sign in</button>
  </form>;
  let body: React.ReactNode;
  if (slug === 'register') body = receipt ? <div className="programme-registration">
    <div className="reg-paper"><h2>Registration received.</h2><p>Save your reference and private access key now. You will need the key when you sign in.</p>
      <dl className="review"><div><dt>Reference</dt><dd>{receipt.reference}</dd></div><div><dt>Private access key</dt><dd className="receipt-code">{receipt.accessKey}</dd></div></dl>
      <p>{arena?'Your creative brief is ready. You can return to it when you submit your poster.':receipt.examReady?'Your entrance test is ready. The timer begins when you start the exam.':'Follow your application status for the studio’s assessment invitation.'}</p>
      {receipt.emailed && <p>A copy of the brief was sent to your email.</p>}
      <Link className="prog-button" href={arena?'/arena/submit/':receipt.examReady?'/society/exam/':'/society/status/'}>{arena?'Open my submission area':receipt.examReady?'Continue to entrance exam':'Check application status'}</Link></div>
    {arena && receipt.assignment && <BriefReveal assignment={receipt.assignment}/>}</div> :
    <Registration arena={arena} items={items} enabled={loaded && items.length>0} loading={!loaded} busy={busy} error={error}
      onRegister={data=>void action(async()=>setReceipt(await request<Receipt>('/'+group+'/register',{...data,formVersion:'2'})))}/>;
  else if(!loaded) body=<p role="status">Connecting to the service.</p>;
  else if(offline) body=<div className="flow-offline"><h2>{slug==='verify'?'Verification is offline.':slug==='exam'?'No active examination.':slug==='submit'?'Submissions are closed.':'Student access is offline.'}</h2><p>Contact the studio for help with an existing record.</p><a className="prog-button" href={'mailto:'+studio.email}>Contact the studio</a></div>;
  else if (slug === 'verify') body = <>
    <form className="flow-form" onSubmit={e => {
      e.preventDefault();
      const data = payload(e.currentTarget);
      void action(async () => {
        setCert(null);
        setCert(await request<Record<string, string>>('/society/verify', data));
      });
    }}>
      <label>Certificate reference<input name="reference" required value={certificateRef} onChange={e=>setCertificateRef(e.target.value)} maxLength={180}/></label>
      <button className="button primary" disabled={busy}>Check certificate</button>
    </form>
    {cert && <dl className="review" aria-live="polite">{Object.entries(cert).map(([k, v]) => <div key={k}>
        <dt>{k}</dt>
        <dd>{v}</dd>
      </div>)}</dl>}
  </>;else if (!session) body = <div className="record-panel"><h2>{arena?'Return to your entry':'Return to your application'}</h2>
    {login}<p>New to {arena?'the Arena':'the Society'}?</p><Link className="programme-link" href={'/'+group+'/register/'}>{arena?'Register for a creative brief':'Register for the entrance exam'}</Link></div>;else if (slug === 'exam') body = exam?.complete ? <>
    <h2>Assessment complete.</h2>
    <p>Recorded score · {exam.score}%</p><Link className="prog-button" href="/society/status/">View application status</Link>
  </> : exam ? <>
    <h2>{exam.title}</h2>
    <p>Question {q + 1} of {exam.questions.length} {exam.deadline && <time role="timer" aria-label="Time remaining" className={'exam-clock'+(clock<=120?' urgent':'')}>{Math.floor(clock/60)}:{String(clock%60).padStart(2,'0')}</time>}</p>
    <nav className="exam-dots" aria-label="Exam questions">{exam.questions.map((question,index)=><button type="button" key={question.id} aria-label={'Question '+(index+1)} aria-current={index===q} data-answered={exam.answers[question.id]!==undefined} disabled={busy} onClick={()=>setQ(index)}>{index+1}</button>)}</nav>
    <fieldset className="flow-form" disabled={busy || !!exam.deadline && clock === 0}>
      <legend>{exam.questions[q].prompt}</legend>
      {exam.questions[q].choices.map((ans, i) => <label className="consent" key={ans}>
        <input type="radio" name="answer" checked={exam.answers[exam.questions[q].id] === String(i)} onChange={() => void action(async () => {
          const answers = {
            ...exam.answers,
            [exam.questions[q].id]: String(i)
          };
          setExam({...exam,answers});
          try {
            await request('/society/exam/save',{answers});
          } catch (error) {
            setExam(exam);
            throw error;
          }
          setNotice('Answer saved.');
        })} />
        {ans}
      </label>)}
    </fieldset>
    <div className="actions">
      <button className="button secondary" disabled={busy || q === 0} onClick={() => setQ(q - 1)}>Previous</button>
      <button className="button secondary" disabled={busy || q === exam.questions.length - 1} onClick={() => setQ(q + 1)}>Next</button>
      <button className="button primary" disabled={busy} onClick={() => setConfirm(true)}>Finish exam</button>
    </div>
    {confirm && <>
      <p>Submit the answers saved for this attempt? This finishes the examination.</p>
      <button className="button primary" disabled={busy} onClick={() => void action(async () => setExam(await request<Exam>('/society/exam/finish', {})))}>Confirm submission</button>
      <button className="button secondary" onClick={() => setConfirm(false)}>Keep reviewing</button>
    </>}
  </> : <>
    <h2>Entrance examination.</h2>
    <p>Choose one answer per question. Your answers save as you go. Starting a new attempt starts the timer. Resuming returns to the same attempt.</p>
    <button className="button primary" disabled={busy} onClick={() => void action(async () => setExam(await request<Exam>('/society/exam/start', {})))}>Start or resume exam</button>
  </>;else if (slug === 'submit' && session.submission) body = <div className="record-panel"><h2>{session.submission.title}</h2><p>{session.status}</p><p className="receipt-code">Submission reference · {session.submission.reference}</p>
    {session.assignment && <><h3>{session.assignment.theme}</h3><p>{session.assignment.prompt}</p></>}<Link href="/arena/gallery/" className="prog-button">Visit gallery</Link></div>;
  else if (slug === 'submit') body = <form className="flow-form" onSubmit={e => {
    e.preventDefault();
    const form = e.currentTarget,
      data = new FormData(form),
      file = data.get('artwork');
    if (!(file instanceof File) || file.size > 5 * 1024 * 1024) {
      setError('Select a PNG, JPEG or WebP under 5 MB.');
      return;
    }
    void action(async () => {
      const result = await request<{
        reference: string;
      }>('/arena/submit', data);
      setSession(await request<Session>('/arena/me'));
      setNotice('Submission received. Reference ' + result.reference);
    });
  }}>
    <h2>{session.programme}</h2>
    {session.assignment && <div><h3>{session.assignment.theme}</h3><p>{session.assignment.prompt}</p></div>}
    {field('title', 'Submission title')}
    <label>Description<textarea required name="description" maxLength={2500} /></label>
    {field('link', 'Reference URL (optional)', 'url', false)}
    {field('disclosure', 'Design tools & licensed assets used (no generative AI)')}
    <label>Artwork · PNG, JPEG or WebP, up to 5 MB<input required name="artwork" type="file" accept="image/png,image/jpeg,image/webp" /></label>
    <label className="consent"><input required type="checkbox" name="original" />I confirm this entry is 100% human-created and I hold the necessary rights.</label>
    <label className="consent"><input name="permission" type="checkbox" checked={galleryPermission} onChange={e=>setGalleryPermission(e.target.checked)}/>The studio may exhibit this artwork in the Arena gallery with my chosen credit.</label>
    {galleryPermission && <label>Public display credit<input required maxLength={100} name="credit"/></label>}
    <button className="button primary" disabled={busy}>Submit artwork</button>
  </form>;else body = <StudentRecord session={session} statusOnly={slug==='status'} busy={busy} save={(route,data)=>void action(async()=>{
    await request('/society/'+route,data);setSession(await request<Session>('/society/me'));setNotice('Saved to your learning record.');
  })}/>;
  return <div className={slug==='exam' && exam && !exam.complete?'active-assessment':undefined}>
    {body}
    {slug==='exam' && loaded && !exam && !session && <PracticeAssessment/>}
    {session && <button className="button secondary" style={{
      marginTop: 20
    }} disabled={busy} onClick={() => void action(async () => {
      await request('/' + group + '/logout', {});
      setSession(null);
      setExam(null);
      setConfirm(false);setQ(0);setGalleryPermission(false);setNotice('Signed out.');
    })}>Sign out</button>}
    {error && slug!=='register' && <p className="error" role="alert">{error}</p>}
    <p role="status">{busy ? 'Working…' : notice}</p>
  </div>;
}
