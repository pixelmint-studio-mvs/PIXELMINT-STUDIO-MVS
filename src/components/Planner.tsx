'use client';

import { Suspense, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Check, Copy, Mail, MessageCircle } from 'lucide-react';
import { studio } from '@/config/site';
import { budgetRanges } from '@/config/community';
const stages = ['About you', 'Services', 'Project details', 'Budget', 'Timeline', 'Review'];
const options = ['Visual design', 'Posters and thumbnails', 'Branding', 'Websites', 'Applications', 'UI/UX design', 'SaaS products', 'Custom digital product', 'Other'];
const times = ['As soon as possible', 'Within 2–4 weeks', 'Within 1–2 months', 'Flexible timeline'];
const initial = {
  name: '',
  email: '',
  phone: '',
  company: '',
  country: '',
  title: '',
  description: '',
  audience: '',
  links: '',
  website: '',
  budget: 'Prefer to discuss',
  timeline: 'Flexible timeline'
};
export function Planner() {
  return <Suspense fallback={<PlannerForm initialService={null} artwork={null}/>}><PlannerEntry /></Suspense>;
}
function PlannerEntry() {
  const params = useSearchParams();
  const service = params.get('service');
  const artwork = params.get('ref');
  return <PlannerForm key={JSON.stringify([service, artwork])} initialService={service} artwork={artwork}/>;
}
function PlannerForm({initialService,artwork}:{initialService:string|null;artwork:string|null}) {
  const [step, setStep] = useState(0),
    [form, setForm] = useState(() => {
      if (!artwork || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(artwork)) return initial;
      const origin = typeof window === 'undefined' ? studio.origin : window.location.origin;
      return {...initial, links: new URL('/showcase/?item=' + encodeURIComponent(artwork), origin).href};
    }),
    [needs, setNeeds] = useState<string[]>(() => {
      if (initialService === 'visual') return ['Visual design'];
      return initialService && options.includes(initialService) ? [initialService] : [];
    }),
    [error, setError] = useState(''),
    [notice, setNotice] = useState(''),
    [agreed, setAgreed] = useState(false),
    [busy, setBusy] = useState(false),
    [sent, setSent] = useState(false);
  const head = useRef<HTMLHeadingElement>(null);
  function go(n: number) {
    setStep(n);
    setError('');
    setNotice('');
    requestAnimationFrame(() => head.current?.focus({
      preventScroll: true
    }));
  }
  function field(key: keyof typeof form, label: string, type = 'text', optional = false) {
    const common = {
      id: 'p-' + key,
      name: key,
      value: form[key],
      required: !optional,
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm({
        ...form,
        [key]: e.target.value
      }),
      maxLength: key === 'description' ? 2500 : 300
    };
    return <label htmlFor={common.id} className={type === 'textarea' ? 'full' : ''}>{label}{optional ? ' (optional)' : ''}{type === 'textarea' ? <textarea {...common} rows={4} /> : <input {...common} type={type} autoComplete={({
        name: 'name',
        email: 'email',
        phone: 'tel',
        country: 'country-name',
        company: 'organization'
      } as Record<string, string>)[key]} />}</label>;
  }
  const lines = [['Name', form.name], ['Email', form.email], ['Phone', form.phone], ['Company', form.company], ['Country', form.country], ['Services', needs.join(', ')], ['Project', form.title], ['Brief', form.description], ['Audience', form.audience], ['References', form.links], ['Existing website', form.website], ['Budget', form.budget], ['Timeline', form.timeline]].filter(x => x[1]);
  const brief = lines.map(([k, v]) => k + ': ' + v).join('\n');
  async function copy() {
    try {
      await navigator.clipboard.writeText(brief);
      setNotice('Brief copied. You can paste it into your message.');
    } catch {
      setNotice('Select and copy your brief from the review above.');
    }
  }
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (step === 1 && !needs.length) {
      setError('Choose at least one service.');
      return;
    }
    if (step === 0 && form.phone.replace(/\D/g, '').length < 7) {
      setError('Enter a phone number with at least seven digits.');
      return;
    }
    if (step < 5) {
      go(step + 1);
      return;
    }
    if (!agreed || busy || sent) return;
    const apiBase = (process.env.NEXT_PUBLIC_COMMUNITY_API || '').replace(/\/$/, '');
    const workerContactEndpoint =
      apiBase && (apiBase.endsWith('/api/v1') || /^https?:\/\//i.test(apiBase))
        ? `${apiBase}/public/contact`
        : '';
    const endpoint = process.env.NEXT_PUBLIC_CONTACT_ENDPOINT || workerContactEndpoint;
    if (!endpoint) return;
    setBusy(true);
    setError('');
    try {
      const r = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          ...form,
          service: needs.join(', '),
          sourcePage: '/contact/',
          message: brief,
          services: needs,
          consent: true
        })
      });
      if (!r.ok) throw Error();
      setSent(true);
    } catch {
      setError('The enquiry could not be sent. You can retry or copy the brief and email the studio.');
    } finally {
      setBusy(false);
    }
  }
  return <div className="planner">
    <aside>
      <LabelText />
      <ol>{stages.map((s, i) => <li key={s} className={i === step ? 'current' : i < step ? 'done' : ''}>
          <button type="button" disabled={i >= step || sent} onClick={() => go(i)} aria-current={i === step ? 'step' : undefined}>
            <span>{i < step ? <Check size={14} /> : String(i + 1).padStart(2, '0')}</span>
            {s}
          </button>
        </li>)}</ol>
    </aside>
    <form onSubmit={submit}>
      <span className="mono">Step {step + 1} / {stages.length}</span>
      <h2 ref={head} tabIndex={-1}>{stages[step]}</h2>
      {step === 0 && <div className="fields">{field('name', 'Full name')}{field('email', 'Email address', 'email')}{field('phone', 'Phone number', 'tel')}{field('company', 'Company or brand', 'text', true)}{field('country', 'Country')}</div>}
      {step === 1 && <fieldset>
        <legend>What can we help you build? Select all that apply.</legend>
        <div className="choice-grid">{options.map(n => <label key={n}>
            <input type="checkbox" checked={needs.includes(n)} onChange={() => setNeeds(needs.includes(n) ? needs.filter(x => x !== n) : [...needs, n])} />
            {n}
          </label>)}</div>
      </fieldset>}
      {step === 2 && <div className="fields">{field('title', 'Project title')}{field('audience', 'Target audience')}{field('description', 'Tell us about the idea', 'textarea')}{field('links', 'Reference URL', 'url', true)}{field('website', 'Existing website', 'url', true)}</div>}
      {(step === 3 || step === 4) && <fieldset>
        <legend>{step === 3 ? 'Choose an approximate budget in INR.' : 'When would you like to launch?'}</legend>
        <div className="choice-grid">{(step === 3 ? budgetRanges : times).map(n => {
            const k = step === 3 ? 'budget' : 'timeline';
            return <label key={n}>
            <input type="radio" name={k} checked={form[k] === n} onChange={() => setForm({
                ...form,
                [k]: n
              })} />
            {n}
          </label>;
          })}</div>
      </fieldset>}
      {step === 5 && <>
        <dl className="review">{lines.map(([k, v]) => <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>)}</dl>
        {sent ? <p role="status">Your enquiry was received by the studio.</p> : <>
          <label className="consent"><input type="checkbox" checked={agreed} onChange={e => setAgreed(e.target.checked)} />I’m ready to share these details with PixelMint Studio.</label>
          <p>{(process.env.NEXT_PUBLIC_CONTACT_ENDPOINT || process.env.NEXT_PUBLIC_COMMUNITY_API) ? 'Send the reviewed enquiry to the studio.' : 'Open an email draft and send it from your email app, or copy the brief and paste it into WhatsApp.'}</p>
          <div className="actions">
            <button type="button" className="button secondary" onClick={copy}><Copy size={16} />Copy brief</button>
            {agreed && <>
              <a className="button primary" href={'mailto:' + studio.email + '?subject=' + encodeURIComponent('Project enquiry: ' + form.title) + '&body=' + encodeURIComponent(brief)}><Mail size={16} />Open email draft</a>
              <a href={studio.whatsapp} target="_blank" rel="noreferrer" className="button secondary"><MessageCircle size={16} />Open WhatsApp</a>
            </>}
          </div>
        </>}
      </>}
      {error && <p className="error" role="alert">{error}</p>}
      <p role="status">{notice}</p>
      <div className="form-nav">{step > 0 && !sent && <button type="button" className="button secondary" onClick={() => go(step - 1)}>Back</button>}{step < 5 ? <button className="button primary">Continue</button> : (process.env.NEXT_PUBLIC_CONTACT_ENDPOINT || process.env.NEXT_PUBLIC_COMMUNITY_API) && !sent && <button className="button primary" disabled={!agreed || busy}>{busy ? 'Sending…' : 'Send enquiry'}</button>}</div>
    </form>
  </div>;
}
function LabelText() {
  return <strong className="mono">Project planner</strong>;
}
