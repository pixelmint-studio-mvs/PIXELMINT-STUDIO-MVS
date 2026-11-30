'use client';

import Link from 'next/link';
import Image from 'next/image';
import Script from 'next/script';
import { useSearchParams } from 'next/navigation';
import { Aperture, Check, LockKeyhole, Pause, Play } from 'lucide-react';
import { Suspense, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { arenaThemes } from '@/config/arena';
import { society } from '@/config/society';
import './registration.css';

type Assignment = {theme: string; prompt: string};
type RegistrationProps = {
  accountEmail?:string;
  arena: boolean;
  items: {id: string; name: string; courseId?:string}[];
  loading: boolean;
  onRegister: (data: Record<string,string>, docFile?: File | null) => void;
  busy: boolean;
  enabled: boolean;
  error: string;
};

type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
type Errors = Record<string,string>;
function isField(node: EventTarget | null): node is Field {
  return node instanceof HTMLInputElement || node instanceof HTMLSelectElement || node instanceof HTMLTextAreaElement;
}
type Widget = {
  render: (element: HTMLElement, options: {sitekey: string; theme: 'light'; size: 'flexible'}) => string;
  remove: (id: string) => void;
  reset: (id: string) => void;
};
const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || '';
function turnstile() { return (window as Window & {turnstile?: Widget}).turnstile; }

function Verification({retry}: {retry: string}) {
  const host = useRef<HTMLDivElement>(null), widget = useRef<string | null>(null);
  const [ready,setReady] = useState(false), [failed,setFailed] = useState(false);
  useEffect(() => {
    const api = turnstile();
    if (!ready || !host.current || !api) return;
    widget.current = api.render(host.current, {sitekey: siteKey, theme: 'light', size: 'flexible'});
    return () => {
      if (widget.current !== null) api.remove(widget.current);
      widget.current = null;
    };
  }, [ready]);
  useEffect(() => {
    if (retry && widget.current !== null) turnstile()?.reset(widget.current);
  }, [retry]);
  return <>
    <Script id="programme-verification" src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
      onReady={() => setReady(true)} onError={() => setFailed(true)}/>
    <div ref={host} className="programme-verify-widget" aria-label="Registration verification"/>
    {failed && <p role="alert">Verification could not load. Reload this page to try again.</p>}
  </>;
}

function fieldError(field: Field) {
  const label = field.dataset.label || field.name;
  if (field instanceof HTMLInputElement && field.type === 'checkbox') return field.required && !field.checked ? label : '';
  const value = field.value.trim();
  if (!value) return field.required ? 'Enter ' + label.toLowerCase() + '.' : '';
  if (field.name === 'phone' && (!/^[+\d() .-]+$/.test(value) || !/^\d{7,15}$/.test(value.replace(/\D/g,'')))) return 'Enter a valid phone number with your country code.';
  if (field.name === 'email' && (field.validity.typeMismatch || !/^\S+@\S+\.\S+$/.test(value))) return 'Enter a valid email address.';
  if (field instanceof HTMLInputElement && field.type === 'url' && (!/^https?:\/\//i.test(value) || field.validity.typeMismatch)) return 'Use a full web address beginning with https:// or http://.';
  return '';
}

export function BriefReveal({assignment}: {assignment?: Assignment}) {
  const root = useRef<HTMLElement>(null);
  const [index,setIndex] = useState(0), [paused,setPaused] = useState(false);
  const [reduced,setReduced] = useState(true), [visible,setVisible] = useState(false);
  const [revealed,setRevealed] = useState(false);
  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const change = () => setReduced(media.matches);
    change();
    media.addEventListener('change',change);
    const node = root.current;
    let onScreen = true;
    const update = () => setVisible(onScreen && !document.hidden);
    const observer = new IntersectionObserver(([entry]) => {onScreen=entry.isIntersecting;update();});
    if (node) observer.observe(node);
    document.addEventListener('visibilitychange',update);
    return () => { media.removeEventListener('change',change); observer.disconnect(); document.removeEventListener('visibilitychange',update); };
  },[]);
  useEffect(() => {
    if (reduced || paused || !visible || revealed) return;
    const timer = window.setInterval(() => setIndex(i => (i + 1) % arenaThemes.length), assignment ? 130 : 1600);
    const end = assignment ? window.setTimeout(() => setRevealed(true),1300) : undefined;
    return () => {window.clearInterval(timer);window.clearTimeout(end);};
  },[reduced,paused,visible,revealed,assignment]);
  const landed = !!assignment && (reduced || revealed || paused);
  const title = landed ? assignment.theme : arenaThemes[index];
  return <aside ref={root} className="brief-machine" aria-label={assignment ? 'Your creative brief' : 'Challenge theme preview'}>
    <div className="brief-machine-top"><span><Aperture aria-hidden="true" size={19}/>{assignment ? 'Your creative brief' : 'The brief reveal'}</span>
      {!assignment && !reduced && <button type="button" aria-label={paused ? 'Play theme preview' : 'Pause theme preview'} aria-pressed={paused} onClick={() => setPaused(!paused)}>{paused ? <Play size={17}/> : <Pause size={17}/>}</button>}
    </div>
    <div className="brief-window" aria-hidden={!landed}>
      <span className="brief-registration-mark" aria-hidden="true">PMS ×</span>
      <strong key={title} className="brief-machine-title">{title}</strong>
      <span className="brief-fiducials" aria-hidden="true"/>
    </div>
    {assignment ? <div className="brief-machine-foot" aria-live="polite">{landed ? <p>{assignment.prompt}</p> : <button type="button" className="brief-skip" onClick={() => setRevealed(true)}>Skip reveal</button>}</div> :
      <div className="brief-machine-foot"><p>Register for an open challenge to reveal your assigned theme and creative brief.</p></div>}
  </aside>;
}

export function Registration(props:RegistrationProps) {
  return props.arena ? <RegistrationForm {...props}/> :
    <Suspense fallback={<RegistrationForm {...props}/>}><CourseRegistration {...props}/></Suspense>;
}

function CourseRegistration(props:RegistrationProps) {
  const courseId=useSearchParams().get('course');
  const course=society.courses.find(c=>c.id===courseId);
  return <RegistrationForm {...props} course={course}/>;
}

function RegistrationForm({accountEmail,arena,items,onRegister,busy,enabled,error,loading,course}:RegistrationProps & {course?:{id:string;name:string}}) {
  const id = useId();
  const [errors,setErrors] = useState<Errors>({}), [attempted,setAttempted] = useState(false);
  const [docFile, setDocFile] = useState<File | null>(null);
  const summary = useRef<HTMLDivElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const open = enabled && items.length > 0;
  const group = arena ? 'Arena' : 'Society';
  const chosen=course ? items.find(item=>item.courseId===course.id || item.id===course.id || item.name.toLowerCase()===course.name.toLowerCase()) : undefined;
  useEffect(() => { if (error) summary.current?.focus(); },[error]);
  const update = (field: Field) => {
    const message = fieldError(field);
    setErrors(old => {
      if ((old[field.name] || '') === message) return old;
      const next = {...old};
      if (message) next[field.name] = message; else delete next[field.name];
      return next;
    });
  };
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!open || busy) return;
    const element = event.currentTarget;
    const invalid: Errors = {};
    element.querySelectorAll<Field>('[data-label]').forEach(field => {
      const message = fieldError(field);
      if (message) invalid[field.name] = message;
    });
    const data = Object.fromEntries(new FormData(element).entries()) as Record<string,string>;
    if (siteKey && !data['cf-turnstile-response']) invalid.verification = 'Complete the verification to continue.';
    setAttempted(true); setErrors(invalid);
    if (Object.keys(invalid).length) {
      requestAnimationFrame(() => summary.current?.focus());
      return;
    }
    onRegister(data, docFile);
  }
  const nameId = (name: string) => id+'-'+name;
  const attributes = (name: string, label: string) => ({
    id: nameId(name), name, 'data-label':label,
    'aria-invalid': errors[name] ? true : undefined,
    'aria-describedby': errors[name] ? nameId(name+'-error') : undefined
  });
  const feedback = (name: string) => errors[name] && <span className="reg-feedback" id={nameId(name+'-error')}>{errors[name]}</span>;
  function field(name: string,label: string,type='text',required=true,autoComplete?: string) {
    return <div className="reg-field"><label htmlFor={nameId(name)}>{label}{!required && <span> (optional)</span>}</label>
      <input {...attributes(name,label)} type={type} required={required} autoComplete={autoComplete} maxLength={name==='phone'?35:name==='experience'?800:180}
        readOnly={name==='email' && !!accountEmail} defaultValue={name==='email' ? accountEmail : name==='phone' && open ? '+91 ' : undefined} placeholder={type==='url' ? 'https://' : undefined}/>
      {feedback(name)}
    </div>;
  }
  function confirmation(name: string,label: string,copy: ReactNode) {
    return <div className="reg-check"><input {...attributes(name,label)} type="checkbox" required/><label htmlFor={nameId(name)}>{copy}</label>{feedback(name)}</div>;
  }
  function select(name: string,label: string,options: readonly string[]) {
    return <div className="reg-field"><label htmlFor={nameId(name)}>{label}</label>
      <select {...attributes(name,label)} required defaultValue=""><option value="">Choose an option</option>
        {options.map(value=><option key={value} value={name==='computer' ? value.toLowerCase() : value}>{value}</option>)}</select>{feedback(name)}</div>;
  }
  return <div className={'programme-registration' + (arena?' reg-arena':' reg-society')}>
    <div className="reg-paper">
      <header className="reg-head"><h2>{arena ? 'Challenge entry' : 'Course application'}</h2>
        {course && <p className="reg-course-interest">Course of interest · {course.name}</p>}
        {loading ? <p role="status">Checking available {arena?'challenges':'intakes'}…</p> : open ? <p>{arena ? 'Enter the challenge and receive your creative brief.' : course && !chosen ? 'This course has no open intake. You can choose another available course below.' : 'Choose your track and register for the entrance test.'}</p> :
          <p className="reg-closed"><LockKeyhole size={17} aria-hidden="true"/><span>Registration is closed. {arena?'The next open challenge will appear here.':'The next Society intake will appear here.'}</span></p>}
      </header>
      <form noValidate ref={form} onSubmit={submit} onBlur={event => {const node=event.target;if (isField(node) && node.dataset.label) update(node);}}
        onChange={event => {const node=event.target;if (isField(node) && node.dataset.label && errors[node.name]) update(node);}}>
        {(error || attempted && Object.keys(errors).length>0) && <div role="alert" ref={summary} tabIndex={-1} className="reg-summary">
          <strong>{error || 'Review the highlighted fields.'}</strong>
          {attempted && <ul>{Object.entries(errors).map(([name,message])=><li key={name}><a href={'#'+nameId(name)} onClick={e=>{const target=form.current?.elements.namedItem(name);if(target instanceof HTMLElement){e.preventDefault();target.focus();}}}>{message}</a></li>)}</ul>}
        </div>}
        <fieldset disabled={!open || busy} className="reg-all"><legend className="reg-sr">{group} registration</legend>
          <div className="reg-group"><h3>Contact details</h3><p className="reg-notice">We use these details to manage your registration and send service updates. Under 18? Ask your guardian to contact the studio before sharing personal information. <Link href="/privacy/#data-rights">Privacy and requests</Link></p><div className="reg-fields">{field('name','Full name','text',true,'name')}{field('email','Email address','email',true,'email')}{field('phone','Phone number','tel',true,'tel')}{!arena && field('city','City','text',true,'address-level2')}</div></div>
          <div className="reg-group"><h3>{arena?'Entry details':'Academic details'}</h3><div className="reg-fields">
            {field('background',arena?'College or organisation':'College or institution')}
            {!arena && <>{field('department','Department or field of study')}{select('studyYear','Current year',['1st year','2nd year','3rd year','4th year','5th year','Graduate','Working professional','Other'])}
              {select('computer','Access to a laptop or desktop',['Yes','No'])}</>}
            <div className="reg-field"><label htmlFor={nameId('programme')}>{arena?'Challenge':'Course'}</label><select key={[course?.id,chosen?.id,items[0]?.id].join('|')} {...attributes('programme',arena?'Challenge':'Course')} required defaultValue={chosen?.id || (course?'':items[0]?.id) || ''}>
              {course && !chosen && items.length>0 && <option value="">Choose an available course</option>}
              {!items.length && <option value="">{arena?'No open challenge':'No open intake'}</option>}
              {items.map(item=><option value={item.id} key={item.id}>{item.name}</option>)}</select>{feedback('programme')}</div>
            {field('experience','Relevant experience','text',false)}
            {!arena && <div className="reg-field"><label htmlFor={nameId('document')}>Supporting portfolio or ID document <span>(optional · PDF or image, max 10 MB)</span></label>
              <input id={nameId('document')} type="file" accept="application/pdf,image/png,image/jpeg,image/webp" onChange={e => setDocFile(e.currentTarget.files?.[0] ?? null)} /></div>}
          </div></div>
          <div className="reg-group"><h3>Creative profiles</h3><div className="reg-fields">
            {arena ? <>{field('portfolio','Portfolio','url',false)}{field('instagram','Instagram profile','url',false)}</> : field('github','GitHub profile','url',false)}{field('linkedin','LinkedIn profile','url',false)}
          </div></div>
          <div className="reg-group"><h3>{arena?'Human-created declarations':'Entrance test and consent'}</h3>
            {arena ? <>{confirmation('consent','Confirm the competition rules and originality.',<>I agree to the <Link href="/arena/rules/">competition rules</Link>, <Link href="/terms/">terms</Link> and <Link href="/privacy/">privacy policy</Link>, and will submit my own original work.</>)}
              {confirmation('disclosureConsent','Confirm the 100% human-created pledge.','I confirm my entry will be 100% human-created with no generative AI artwork, and I will declare design software and any licensed assets.')}</> :
              <>{confirmation('testConsent','Confirm the entrance test requirements.','I understand the laptop or desktop requirement and will complete the timed entrance test independently in one attempt.')}
              {confirmation('consent','Confirm the Society participation terms.',<>My details are accurate. I agree to the Society <Link href="/society/terms/">terms</Link> and <Link href="/society/privacy/">privacy policy</Link>.</>)}</>}
          </div>
          <div className="reg-honey" aria-hidden="true"><label>Leave this field blank<input name="website" tabIndex={-1} autoComplete="off"/></label></div>
          {open && siteKey && <div id={nameId('verification')}><Verification retry={error}/></div>}
          <div className="reg-actions"><button className="reg-submit" type="submit" disabled={!open || busy}>
            {busy?'Registering…':!open?'Registration closed':arena?'Register & Get Challenge':'Submit application'}</button></div>
        </fieldset>
      </form>
      <Link className="reg-return" href={arena?'/arena/':'/society/'}>Back to {group}</Link>
    </div>
    {arena ? <div className="registration-companion"><Image className="reg-companion-photo" src="/programmes/arena/entry.webp" alt="A designer pins a lime-and-black print to a review wall." width={512} height={512}/><BriefReveal/></div> :
      <aside className="reg-exam-guide"><Image className="reg-companion-photo" src="/programmes/society/critique.webp" alt="Paper studies pinned to a design critique wall." width={512} height={512}/><Check aria-hidden="true" size={26}/><h3>Before the entrance test</h3>
      <p>Set aside 15 uninterrupted minutes for 30 questions. Keep your registration reference and private access key for your next visit.</p><Link href="/society/exam/">Entrance test instructions</Link></aside>}
  </div>;
}

