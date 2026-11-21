'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
type AnswerSet = Record<string, string>;
type Catalog = {
  id: string;
  name: string;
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
type Session = {
  name: string;
  programme: string;
  status: string;
  modules: string[];
  progress: string[];
  announcements: string[];
  certificates: string[];
};
type Receipt = {
  reference: string;
  accessKey: string;
};
const api = process.env.NEXT_PUBLIC_COMMUNITY_API || '/api/community';
async function request<T>(route: string, data?: unknown): Promise<T> {
  const form = data instanceof FormData;
  const r = await fetch(api + route, {
    method: data === undefined ? 'GET' : 'POST',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: data === undefined || form ? {} : {
      'Content-Type': 'application/json'
    },
    body: data === undefined ? undefined : form ? data : JSON.stringify(data)
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(typeof j.error === 'string' ? j.error : 'The service is unavailable. Please try again.');
  return j as T;
}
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
  const arena = path.startsWith('arena'),
    slug = path.split('/').pop()!,
    group = arena ? 'arena' : 'society';
  const [items, setItems] = useState<Catalog[]>([]),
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
  useEffect(() => {
    let active = true;
    const work = async () => {
      try {
        if (slug === 'register') {
          const r = await request<Catalog[]>('/' + group + '/catalog');
          if (active) setItems(r);
        } else if (['exam', 'portal', 'status', 'submit'].includes(slug)) {
          const r = await request<Session>('/' + group + '/me');
          if (active) setSession(r);
        }
      } catch (e) {
        if (active) setError((e as Error).message);
      } finally {
        if (active) setLoaded(true);
      }
    };
    void work();
    return () => {
      active = false;
    };
  }, [slug, group]);
  useEffect(() => {
    if (!exam?.deadline || exam.complete) return;
    const tick = () => setClock(Math.max(0, Math.ceil((exam.deadline! - Date.now()) / 1000)));
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [exam?.deadline, exam?.complete]);
  async function action(task: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setNotice('');
    setError('');
    try {
      await task();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const login = <form className="flow-form" onSubmit={e => {
    e.preventDefault();
    const body = payload(e.currentTarget);
    void action(async () => {
      await request('/' + group + '/login', body);
      setSession(await request<Session>('/' + group + '/me'));
      setNotice('Signed in.');
    });
  }}>
    {field('email', 'Registered email', 'email')}
    {field('accessKey', 'Private access key', 'password')}
    <button className="button primary" disabled={busy}>Sign in</button>
  </form>;
  let body: React.ReactNode;
  if (!loaded) body = <p>Connecting to the service…</p>;else if (slug === 'register') body = receipt ? <>
    <h2>Registration received.</h2>
    <p>Keep this reference and private access key for your next visit. The key is shown once.</p>
    <dl className="review">
      <div>
        <dt>Reference</dt>
        <dd>{receipt.reference}</dd>
      </div>
      <div>
        <dt>Access key</dt>
        <dd>{receipt.accessKey}</dd>
      </div>
    </dl>
    <Link className="button primary" href={arena ? '/arena/submit' : '/society/status'}>{arena ? 'Open submissions' : 'Check status'}</Link>
  </> : !items.length ? <>
    <h2>Registration is closed.</h2>
    <p>Return when the next {arena ? 'challenge' : 'course intake'} opens.</p>
  </> : <form className="flow-form" onSubmit={e => {
    e.preventDefault();
    const data = payload(e.currentTarget);
    void action(async () => setReceipt(await request<Receipt>('/' + group + '/register', data)));
  }}>
    {field('name', 'Full name')}
    {field('email', 'Email', 'email')}
    {field('phone', 'Phone number', 'tel')}
    {field('background', arena ? 'Participant type' : 'Education details')}
    {field('experience', 'Relevant experience (optional)', 'text', false)}
    <label>
      {arena ? 'Challenge' : 'Course'}
      <select name="programme" required>{items.map(i => <option key={i.id} value={i.id}>{i.name}</option>)}</select>
    </label>
    <label className="consent"><input type="checkbox" name="consent" required />I agree to the published <Link className="line-link" href={arena ? '/arena/rules' : '/society/terms'}>participation terms</Link>.</label>
    <button className="button primary" disabled={busy}>{busy ? 'Registering…' : 'Register'}</button>
  </form>;else if (slug === 'verify') body = <>
    <form className="flow-form" onSubmit={e => {
      e.preventDefault();
      const data = payload(e.currentTarget);
      void action(async () => {
        setCert(null);
        setCert(await request<Record<string, string>>('/society/verify', data));
      });
    }}>
      {field('reference', 'Certificate reference')}
      <button className="button primary" disabled={busy}>Check certificate</button>
    </form>
    {cert && <dl className="review" aria-live="polite">{Object.entries(cert).map(([k, v]) => <div key={k}>
        <dt>{k}</dt>
        <dd>{v}</dd>
      </div>)}</dl>}
  </>;else if (!session) body = login;else if (slug === 'exam') body = exam?.complete ? <>
    <h2>Assessment complete.</h2>
    <p>Recorded score: {exam.score}%.</p>
  </> : exam ? <>
    <h2>{exam.title}</h2>
    <p>Question {q + 1} of {exam.questions.length}{exam.deadline ? ' · ' + clock + ' seconds remaining' : ''}</p>
    <fieldset className="flow-form" disabled={busy || !!exam.deadline && clock === 0}>
      <legend>{exam.questions[q].prompt}</legend>
      {exam.questions[q].choices.map((ans, i) => <label className="consent" key={ans}>
        <input type="radio" name="answer" checked={exam.answers[exam.questions[q].id] === String(i)} onChange={() => void action(async () => {
          const answers = {
            ...exam.answers,
            [exam.questions[q].id]: String(i)
          };
          await request('/society/exam/save', {
            answers
          });
          setExam({
            ...exam,
            answers
          });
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
    <p>Read each question and choose one answer. Answers save as you go. Starting opens your configured assessment and begins any applicable timer.</p>
    <button className="button primary" disabled={busy} onClick={() => void action(async () => setExam(await request<Exam>('/society/exam/start', {})))}>Start or resume exam</button>
  </>;else if (slug === 'submit') body = <form className="flow-form" onSubmit={e => {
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
      form.reset();
      setNotice('Submission received. Reference ' + result.reference);
    });
  }}>
    <h2>{session.programme}</h2>
    {field('title', 'Submission title')}
    <label>Description<textarea required name="description" maxLength={2500} /></label>
    {field('link', 'Reference URL (optional)', 'url', false)}
    {field('disclosure', 'AI assistance disclosure')}
    <label>Artwork · PNG, JPEG or WebP, up to 5 MB<input required name="artwork" type="file" accept="image/png,image/jpeg,image/webp" /></label>
    <label className="consent"><input required type="checkbox" name="original" />I confirm I created this work and hold the necessary rights.</label>
    <button className="button primary" disabled={busy}>Submit artwork</button>
  </form>;else body = <>
    <h2>{slug === 'status' ? 'Application status.' : 'Your learning record.'}</h2>
    <p>{session.name} · {session.programme} · {session.status}</p>
    {slug !== 'status' && [['Modules', session.modules], ['Completed modules', session.progress], ['Announcements', session.announcements], ['Certificates', session.certificates]].map(([k, v]) => <div key={String(k)}>
      <h3>{k}</h3>
      <p>{(v as string[]).join(' · ') || 'No published items.'}</p>
    </div>)}
    <div className="actions">
      <Link href="/society/exam" className="button secondary">Assessments</Link>
      <a href="mailto:pixelmintstudio01@gmail.com" className="button secondary">Student support</a>
    </div>
  </>;
  return <div>
    {body}
    {session && <button className="button secondary" style={{
      marginTop: 20
    }} disabled={busy} onClick={() => void action(async () => {
      await request('/' + group + '/logout', {});
      setSession(null);
      setExam(null);
      setNotice('Signed out.');
    })}>Sign out</button>}
    {error && <p className="error" role="alert">{error}</p>}
    <p role="status">{busy ? 'Working…' : notice}</p>
  </div>;
}
