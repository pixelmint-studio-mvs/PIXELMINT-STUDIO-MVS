'use client';

import { StudioCopy } from './StudioCopy';
import { AppNames } from '@/components/AppIcons';
import { useState, useRef, useEffect, type FormEvent } from 'react';
import { 
  ArrowUpRight, 
  Plus, 
  X, 
  CheckCircle2, 
  Globe,
  Sparkles,
  ExternalLink
} from 'lucide-react';
import Script from 'next/script';
import { team, studio } from '@/config/site';
import { communityApi, isWorkerApiMode } from '@/components/programmes/client-api';
import { sealTalentApplication } from '@/lib/talent-crypto';
import './team-section.css';

interface TurnstileWidgetApi {
  render: (
    container: string | HTMLElement,
    options: {
      sitekey: string;
      theme?: 'dark' | 'light' | 'auto';
      callback?: (token: string) => void;
      'expired-callback'?: () => void;
      'error-callback'?: () => void;
    }
  ) => string;
  reset: (widgetId?: string) => void;
}

const talentTurnstileSiteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || '';
function getTurnstileApi(): TurnstileWidgetApi | undefined {
  return (window as Window & { turnstile?: TurnstileWidgetApi }).turnstile;
}

interface MemberIdentityMeta {
  index: string;
  monogram: string;
  discipline: string;
  specRef: string;
  focusArea: string;
}

const memberIdentityMap: Record<string, MemberIdentityMeta> = {
  'Mohammed Anas N': {
    index: '01',
    monogram: 'AN',
    discipline: 'CORE.LEADERSHIP',
    specRef: 'DIR-01 // ARCHITECTURE & SYSTEMS',
    focusArea: 'Creative Strategy · Brand Systems · Direction'
  },
  'Ashraf Bari': {
    index: '02',
    monogram: 'AS',
    discipline: 'CORE.GROWTH',
    specRef: 'SYS-02 // TRAJECTORY & CAMPAIGNS',
    focusArea: 'Market Acquisition · Search Systems · Funnels'
  },
  'Ajmal Basheer A': {
    index: '03',
    monogram: 'AB',
    discipline: 'CORE.DESIGN',
    specRef: 'SYS-03 // INTERFACE & SPATIAL UX',
    focusArea: 'Design Systems · Spatial Wireframes · Product Flow'
  },
  'P Mohammed Janis': {
    index: '04',
    monogram: 'MJ',
    discipline: 'CORE.ENGINEERING',
    specRef: 'SYS-04 // ARCHITECTURE & RUNTIME',
    focusArea: 'Full Stack Engines · Cloud Infrastructure · APIs'
  }
};

export function StudioTeam() {
  const [modalOpen, setModalOpen] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submitReference, setSubmitReference] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [applicantName, setApplicantName] = useState('');
  const [applicantEmail, setApplicantEmail] = useState('');
  const [applicantRole, setApplicantRole] = useState('UI/UX & Product Design');
  const [applicantPortfolio, setApplicantPortfolio] = useState('');
  const [applicantMessage, setApplicantMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [turnstileReady, setTurnstileReady] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileExpired, setTurnstileExpired] = useState(false);
  const turnstileWidgetRef = useRef<string | null>(null);
  const turnstileContainerRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  const resetTurnstileWidget = () => {
    setTurnstileToken('');
    if (turnstileWidgetRef.current) {
      getTurnstileApi()?.reset(turnstileWidgetRef.current);
    }
  };

  useEffect(() => {
    if (!modalOpen || submitted || !talentTurnstileSiteKey) return;
    const container = turnstileContainerRef.current;
    const api = getTurnstileApi();
    if (!container || !api) return;
    if (turnstileWidgetRef.current) return;

    container.innerHTML = '';
    turnstileWidgetRef.current = api.render(container, {
      sitekey: talentTurnstileSiteKey,
      theme: 'dark',
      callback: (token: string) => {
        setTurnstileToken(token);
        setTurnstileExpired(false);
        setSubmitError('');
      },
      'expired-callback': () => {
        setTurnstileToken('');
        setTurnstileExpired(true);
        setSubmitError('Verification expired — complete the challenge again to send. Your typed answers have been kept.');
      },
      'error-callback': () => {
        setTurnstileToken('');
        setSubmitError('Verification check could not complete. Please retry below — your typed answers have been kept.');
      },
    });
  }, [modalOpen, submitted, turnstileReady]);

  const closeModal = () => {
    setModalOpen(false);
    setSubmitted(false);
    setSubmitError('');
    setTurnstileExpired(false);
    turnstileWidgetRef.current = null;
    setTurnstileToken('');
  };

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (modalOpen) {
      if (!dialog.open) dialog.showModal();
      document.body.style.overflow = 'hidden';
    } else {
      if (dialog.open) dialog.close();
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [modalOpen]);

  const founder = team[0];
  const members = team.slice(1);
  const founderMeta = memberIdentityMap[founder.name] || {
    index: '01',
    monogram: 'AN',
    discipline: 'CORE.LEADERSHIP',
    specRef: 'DIR-01 // CREATIVE DIRECTION',
    focusArea: 'Creative Strategy · Brand Systems · Leadership'
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmitting(true);
    setSubmitError('');

    const formData = new FormData(e.currentTarget);
    const data = Object.fromEntries(formData.entries());
    const email = String(data.email || applicantEmail || '').trim();
    const name = String(data.name || applicantName || '').trim();
    const role = String(data.role || applicantRole).trim();
    const portfolio = String(data.portfolio || applicantPortfolio || '').trim();
    const message = String(data.message || applicantMessage || '').trim();
    const challengeToken = String(turnstileToken || data['cf-turnstile-response'] || '').trim();

    if (!name || !email || !portfolio) {
      setSubmitting(false);
      setSubmitError('Please fill in your full name, email address, and portfolio URL.');
      return;
    }

    if (talentTurnstileSiteKey && !challengeToken) {
      setSubmitting(false);
      setSubmitError(
        turnstileExpired
          ? 'Verification expired — complete the challenge below and submit again. Your typed answers remain intact.'
          : 'Complete the security verification below before submitting.'
      );
      return;
    }

    if (!isWorkerApiMode()) {
      setSubmitting(false);
      setSubmitError(
        `Private Worker API is offline in this preview. Send your application directly to ${studio.email}.`
      );
      return;
    }

    const clientRef = `TAL-${new Date().getFullYear()}-${
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().slice(0, 8).toUpperCase()
        : String(Date.now()).slice(-8)
    }`;

    try {
      const { envelope } = await sealTalentApplication(communityApi, {
        roleId: role.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
        roleTitle: role,
        name,
        email,
        portfolioUrl: portfolio,
        note: message || `Talent application for ${role}`,
        submittedAt: new Date().toISOString(),
      });

      const response = await fetch(`${communityApi}/public/talent`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          reference: clientRef,
          envelope,
          turnstileToken: challengeToken || undefined,
        }),
      });
      const result = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        reference?: string;
        error?: string | { message?: string };
      };
      if (!response.ok || !result.ok) {
        const msg =
          typeof result.error === 'string'
            ? result.error
            : result.error?.message || `Unable to deliver talent intake (${response.status}).`;
        throw new Error(msg);
      }

      setSubmitReference(result.reference || clientRef);
      setSubmitted(true);
      setTurnstileExpired(false);
      resetTurnstileWidget();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach PixelMint Studio intake.';
      setSubmitError(
        `${msg} Your answers are preserved below — please retry or email ${studio.email}.`
      );
      resetTurnstileWidget();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="studio-roster-section" id="team" aria-labelledby="studio-roster-heading">
      <div className="roster-ambient-glow" aria-hidden="true" />
      
      <div className="wrap">
        {/* Editorial Section Header */}
        <header className="roster-header">
          <div>
            <div className="roster-kicker">
              <span className="roster-kicker-dot" />
              <span>The Studio Roster — People Behind the Pixel</span>
            </div>
            <h2 id="studio-roster-heading">
              <StudioCopy slot="team">Meet the <em>studio.</em></StudioCopy>
            </h2>
          </div>
          <div className="roster-header-meta">
            <p>
              Four minds unite creative direction, full-stack software engineering, UI/UX systems, and audience growth into a single continuous discipline.
            </p>
            <span className="roster-directory-tag">Directory Ref · 2026.MVS.CORE</span>
          </div>
        </header>

        {/* Asymmetric Roster Composition */}
        <div className="roster-composition">
          
          {/* =================================================================
             A. FOUNDER — FEATURED EDITORIAL IDENTITY ANCHOR (01)
             ================================================================= */}
          <div className="founder-anchor">
            <article className="founder-identity-frame">
              {/* Technical Top Bar */}
              <div className="founder-top-meta">
                <div className="founder-index-badge">
                  <span>01</span> {'//'} CORE.LEADERSHIP
                </div>
                <span className="founder-status-indicator">
                  <span className="founder-status-dot" /> LEADERSHIP
                </span>
              </div>

              {/* Monogram Visual Identity Stage: Architectural & Botanical Composition */}
              <div className="monogram-stage founder-stage" aria-label="Mohammed Anas N Monogram Identity Mark">
                <div className="monogram-ambient-glow" aria-hidden="true" />
                <div className="monogram-grid-mesh" aria-hidden="true" />

                {/* Concentric Geometric Rings & Architectural Linework SVG */}
                <svg className="monogram-rings-svg" viewBox="0 0 400 400" aria-hidden="true">
                  {/* Isometric Coordinate Axes & Diagonal Guides */}
                  <line x1="200" y1="20" x2="200" y2="380" stroke="rgba(52, 55, 47, 0.45)" strokeWidth="1" strokeDasharray="3 3" />
                  <line x1="20" y1="200" x2="380" y2="200" stroke="rgba(52, 55, 47, 0.45)" strokeWidth="1" strokeDasharray="3 3" />
                  <line x1="72" y1="72" x2="328" y2="328" stroke="rgba(52, 55, 47, 0.3)" strokeWidth="1" strokeDasharray="2 4" />
                  <line x1="72" y1="328" x2="328" y2="72" stroke="rgba(52, 55, 47, 0.3)" strokeWidth="1" strokeDasharray="2 4" />

                  {/* Concentric Geometric Rings */}
                  <circle cx="200" cy="200" r="165" fill="none" stroke="rgba(23, 183, 109, 0.22)" strokeWidth="1" strokeDasharray="4 6" />
                  <circle cx="200" cy="200" r="125" fill="none" stroke="rgba(198, 244, 50, 0.2)" strokeWidth="1" />
                  <circle cx="200" cy="200" r="85" fill="none" stroke="rgba(23, 183, 109, 0.3)" strokeWidth="1" strokeDasharray="2 4" />

                  {/* Botanical Leaf Linework derived from PixelMint Brand Identity */}
                  <path d="M 200,45 C 285,115 285,285 200,355 C 115,285 115,115 200,45 Z" fill="none" stroke="rgba(23, 183, 109, 0.45)" strokeWidth="1.5" />
                  <path d="M 200,90 C 255,145 255,255 200,310 C 145,255 145,145 200,90 Z" fill="none" stroke="rgba(198, 244, 50, 0.25)" strokeWidth="1" strokeDasharray="3 3" />
                  <line x1="200" y1="45" x2="200" y2="355" stroke="rgba(23, 183, 109, 0.35)" strokeWidth="1" />

                  {/* Cardinal Compass Markers */}
                  <circle cx="200" cy="35" r="3" fill="#c6f432" />
                  <circle cx="365" cy="200" r="3" fill="#17b76d" />
                  <circle cx="200" cy="365" r="3" fill="#17b76d" />
                  <circle cx="35" cy="200" r="3" fill="#17b76d" />
                </svg>

                {/* Oversized Typographic Monogram */}
                <div className="founder-monogram-display" aria-hidden="true">
                  <span className="monogram-char">A</span>
                  <span className="monogram-char monogram-accent">N</span>
                </div>

                {/* Precision Calipers */}
                <span className="sculpture-corner-pin pin-tl" aria-hidden="true" />
                <span className="sculpture-corner-pin pin-tr" aria-hidden="true" />
                <span className="sculpture-corner-pin pin-bl" aria-hidden="true" />
                <span className="sculpture-corner-pin pin-br" aria-hidden="true" />

                <div className="founder-sculpture-badge">
                  <span>IDENTITY MARK</span> · DIR-01
                </div>
              </div>

              {/* Founder Editorial Typography & Details */}
              <div className="founder-label-badge">
                CORE.LEADERSHIP · FOUNDER &amp; CREATIVE DIRECTOR
              </div>

              <h3>{founder.name}</h3>
              <span className="founder-designation">Founder &amp; Creative Director</span>

              <p className="founder-thesis">
                &ldquo;Bridging visionary human craft, brand identity, and advanced visual systems into digital reality.&rdquo;
              </p>

              <p className="founder-description">
                {founder.bio}
              </p>

              {/* Expertise Tags */}
              <ul className="roster-tags-list" aria-label="Founder expertise">
                {founder.tags.map((tag) => (
                  <li key={tag} className="roster-tag-item">
                    <AppNames text={tag}/>
                  </li>
                ))}
              </ul>

              {/* Founder Social & Portfolio Navigation */}
              <div className="roster-links-row">
                <a
                  href={founder.url}
                  target="_blank"
                  rel="noreferrer"
                  className="roster-link"
                >
                  LinkedIn <ArrowUpRight size={14} />
                </a>
                {founder.extra.map(([label, href]) => (
                  <a
                    key={href}
                    href={href}
                    target="_blank"
                    rel="noreferrer"
                    className="roster-link"
                  >
                    {label === 'Portfolio' ? <Globe size={13} /> : null}
                    {label} <ArrowUpRight size={14} />
                  </a>
                ))}
              </div>
            </article>
          </div>

          {/* =================================================================
             B. CORE TEAM — EDITORIAL MEMBER DIRECTORY (02, 03, 04)
             ================================================================= */}
          <div className="roster-stack">
            {members.map((member) => {
              const meta = memberIdentityMap[member.name] || {
                index: '02',
                monogram: member.name.slice(0, 2).toUpperCase(),
                discipline: 'CORE.MEMBER',
                specRef: 'SYS // MVS SPEC',
                focusArea: 'Creative Systems · Digital Development'
              };

              return (
                <article key={member.name} className="roster-member-card">
                  {/* Upper Visual Area: Monogram Stage + Discipline Signature Visual */}
                  <div className="member-card-upper">
                    <div className="monogram-stage member-stage" aria-label={`${member.name} Monogram Identity Mark`}>
                      <div className="monogram-ambient-glow" aria-hidden="true" />
                      <div className="monogram-grid-mesh" aria-hidden="true" />

                      {/* Internal Monogram Stage Reticle & Geometry */}
                      <svg className="member-linework-svg" viewBox="0 0 200 200" aria-hidden="true">
                        <circle cx="100" cy="100" r="75" fill="none" stroke="rgba(23, 183, 109, 0.22)" strokeWidth="1" strokeDasharray="3 3" />
                        <circle cx="100" cy="100" r="50" fill="none" stroke="rgba(198, 244, 50, 0.18)" strokeWidth="1" />
                        <line x1="100" y1="15" x2="100" y2="185" stroke="rgba(52, 55, 47, 0.45)" strokeWidth="1" strokeDasharray="2 3" />
                        <line x1="15" y1="100" x2="185" y2="100" stroke="rgba(52, 55, 47, 0.45)" strokeWidth="1" strokeDasharray="2 3" />
                      </svg>

                      {/* Caliper Corner Pins */}
                      <span className="sculpture-corner-pin pin-tl" aria-hidden="true" />
                      <span className="sculpture-corner-pin pin-tr" aria-hidden="true" />
                      <span className="sculpture-corner-pin pin-bl" aria-hidden="true" />
                      <span className="sculpture-corner-pin pin-br" aria-hidden="true" />

                      {/* Center Monogram Typography */}
                      <div className="member-monogram-display" aria-hidden="true">
                        {meta.monogram}
                      </div>
                    </div>

                    {/* Member Upper Meta & Discipline Signature Visual Composition */}
                    <div className="member-upper-meta">
                      <div className="member-meta-top-row">
                        <div className="member-index-wrap">
                          <span className="roster-member-index">{meta.index}</span>
                          <span className="member-spec-ref">{meta.specRef}</span>
                        </div>
                        <span className="member-discipline-badge">
                          <span className="badge-pulse-dot" />
                          {meta.discipline}
                        </span>
                      </div>

                      {/* DISCIPLINE SIGNATURE VISUAL COMPOSITION */}
                      <div className="discipline-signature-canvas" aria-label={`${meta.discipline} Technical Composition`}>
                        {meta.index === '02' && (
                          /* MARKETING & GROWTH STRATEGIST — CORE.GROWTH */
                          <svg className="signature-svg growth-svg" viewBox="0 0 320 110" preserveAspectRatio="xMidYMid meet">
                            <defs>
                              <linearGradient id="growthFill" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor="#17b76d" stopOpacity="0.16" />
                                <stop offset="100%" stopColor="#17b76d" stopOpacity="0.0" />
                              </linearGradient>
                            </defs>
                            {/* Coordinate Grid Guides */}
                            <line x1="20" y1="92" x2="300" y2="92" stroke="rgba(52, 55, 47, 0.45)" strokeWidth="1" strokeDasharray="3 3" />
                            <line x1="20" y1="52" x2="300" y2="52" stroke="rgba(52, 55, 47, 0.25)" strokeWidth="1" strokeDasharray="2 4" />
                            <line x1="90" y1="15" x2="90" y2="92" stroke="rgba(52, 55, 47, 0.3)" strokeWidth="1" strokeDasharray="2 4" />
                            <line x1="175" y1="15" x2="175" y2="92" stroke="rgba(52, 55, 47, 0.3)" strokeWidth="1" strokeDasharray="2 4" />
                            <line x1="260" y1="15" x2="260" y2="92" stroke="rgba(52, 55, 47, 0.3)" strokeWidth="1" strokeDasharray="2 4" />
                            <text x="24" y="24" fill="#7fa189" fontSize="6.5" fontFamily="var(--mono)" letterSpacing="0.06em">MOMENTUM // +Δ</text>
                            <text x="24" y="90" fill="#7fa189" fontSize="6.5" fontFamily="var(--mono)" letterSpacing="0.06em">BASELINE</text>

                            {/* Ascending Gradient Surface */}
                            <path d="M 35,92 C 85,90 125,74 175,52 S 235,26 275,18 L 275,92 Z" fill="url(#growthFill)" />
                            
                            {/* Horizontal Benchmark Reference */}
                            <line x1="35" y1="52" x2="175" y2="52" stroke="rgba(23, 183, 109, 0.25)" strokeWidth="1" strokeDasharray="2 2" />

                            {/* Ascending Trajectory Vector */}
                            <path d="M 35,92 C 85,90 125,74 175,52 S 235,26 275,18" fill="none" stroke="#17b76d" strokeWidth="2" strokeLinecap="round" />
                            <line x1="275" y1="18" x2="305" y2="10" stroke="#c6f432" strokeWidth="1.2" strokeDasharray="3 3" />

                            {/* Growth Milestone Nodes */}
                            <circle cx="105" cy="78" r="3" fill="#17b76d" />
                            <circle cx="105" cy="78" r="6" fill="none" stroke="rgba(23, 183, 109, 0.4)" strokeWidth="1" />
                            <text x="105" y="70" textAnchor="middle" fill="#7fa189" fontSize="6" fontFamily="var(--mono)">MARKET FIT</text>

                            <circle cx="185" cy="48" r="3.5" fill="#14c575" />
                            <circle cx="185" cy="48" r="7.5" fill="none" stroke="rgba(20, 197, 117, 0.35)" strokeWidth="1" />
                            <text x="185" y="40" textAnchor="middle" fill="#7fa189" fontSize="6" fontFamily="var(--mono)">ACQUISITION</text>

                            <circle cx="275" cy="18" r="4.5" fill="#c6f432" />
                            <circle cx="275" cy="18" r="9" fill="none" stroke="rgba(198, 244, 50, 0.45)" strokeWidth="1" strokeDasharray="2 2" />
                            <text x="275" y="10" textAnchor="middle" fill="#c6f432" fontSize="6.5" fontWeight="600" fontFamily="var(--mono)">+Δ SCALE</text>

                            {/* Origin Crosshair Reticle */}
                            <line x1="31" y1="92" x2="39" y2="92" stroke="#17b76d" />
                            <line x1="35" y1="88" x2="35" y2="96" stroke="#17b76d" />
                            <text x="210" y="104" fill="rgba(127, 161, 137, 0.75)" fontSize="6" fontFamily="var(--mono)">VECTOR: AUDIENCE TRAJECTORY // 2026</text>
                          </svg>
                        )}

                        {meta.index === '03' && (
                          /* UI/UX DESIGNER — CORE.DESIGN */
                          <svg className="signature-svg design-svg" viewBox="0 0 320 110" preserveAspectRatio="xMidYMid meet">
                            {/* 16px Dot Matrix Background */}
                            <defs>
                              <pattern id="designGrid" width="16" height="16" patternUnits="userSpaceOnUse">
                                <circle cx="2" cy="2" r="0.75" fill="rgba(52, 55, 47, 0.45)" />
                              </pattern>
                            </defs>
                            <rect x="20" y="10" width="280" height="90" fill="url(#designGrid)" opacity="0.7" />

                            {/* Base Viewport Container Frame */}
                            <rect x="30" y="16" width="175" height="72" rx="4" fill="rgba(14, 28, 21, 0.6)" stroke="rgba(23, 183, 109, 0.35)" strokeWidth="1" strokeDasharray="3 3" />
                            <text x="40" y="27" fill="#7fa189" fontSize="6" fontFamily="var(--mono)">VIEWPORT // 1440 × 900 · 8PT GRID</text>
                            <line x1="88" y1="34" x2="88" y2="78" stroke="rgba(52, 55, 47, 0.45)" strokeWidth="1" strokeDasharray="2 2" />
                            <line x1="146" y1="34" x2="146" y2="78" stroke="rgba(52, 55, 47, 0.45)" strokeWidth="1" strokeDasharray="2 2" />

                            {/* Elevated Overlapping Interface Card Frame */}
                            <rect x="130" y="26" width="150" height="64" rx="6" fill="rgba(20, 36, 27, 0.88)" stroke="#17b76d" strokeWidth="1.2" />
                            <rect x="130" y="26" width="150" height="15" rx="4" fill="rgba(23, 183, 109, 0.16)" />
                            {/* Window Controls */}
                            <circle cx="142" cy="34" r="2" fill="#c6f432" />
                            <circle cx="149" cy="34" r="2" fill="#14c575" />
                            <circle cx="156" cy="34" r="2" fill="rgba(23, 183, 109, 0.5)" />
                            <text x="168" y="36" fill="#fdfef8" fontSize="6" fontFamily="var(--mono)">DESIGN SYSTEM // MODAL_03</text>

                            {/* Component Wireframe Structures */}
                            <rect x="142" y="48" width="65" height="5" rx="2" fill="rgba(23, 183, 109, 0.35)" />
                            <rect x="142" y="58" width="120" height="3" rx="1.5" fill="rgba(52, 55, 47, 0.6)" />
                            <rect x="142" y="66" width="95" height="3" rx="1.5" fill="rgba(52, 55, 47, 0.6)" />
                            <rect x="225" y="66" width="45" height="14" rx="3" fill="#c6f432" fillOpacity="0.22" stroke="#c6f432" strokeWidth="0.8" />
                            <text x="247" y="75" textAnchor="middle" fill="#c6f432" fontSize="5.5" fontWeight="600" fontFamily="var(--mono)">CTA_BTN</text>

                            {/* Measurement Caliper Rule */}
                            <line x1="130" y1="98" x2="280" y2="98" stroke="#7fa189" strokeWidth="0.8" />
                            <line x1="130" y1="95" x2="130" y2="101" stroke="#7fa189" strokeWidth="0.8" />
                            <line x1="280" y1="95" x2="280" y2="101" stroke="#7fa189" strokeWidth="0.8" />
                            <text x="205" y="104" textAnchor="middle" fill="#7fa189" fontSize="6" fontFamily="var(--mono)">150DP // AUTO-LAYOUT SPATIAL</text>

                            {/* Corner Crosshairs */}
                            <path d="M 28,16 L 32,16 M 30,14 L 30,18" stroke="#17b76d" strokeWidth="1" />
                            <path d="M 203,88 L 207,88 M 205,86 L 205,90" stroke="#c6f432" strokeWidth="1" />
                          </svg>
                        )}

                        {meta.index === '04' && (
                          /* FULL STACK DEVELOPER — CORE.ENGINEERING */
                          <svg className="signature-svg engineering-svg" viewBox="0 0 320 110" preserveAspectRatio="xMidYMid meet">
                            {/* Tier Horizon Rails */}
                            <line x1="25" y1="22" x2="295" y2="22" stroke="rgba(52, 55, 47, 0.45)" strokeWidth="1" strokeDasharray="3 3" />
                            <line x1="25" y1="55" x2="295" y2="55" stroke="rgba(23, 183, 109, 0.22)" strokeWidth="1" />
                            <line x1="25" y1="88" x2="295" y2="88" stroke="rgba(52, 55, 47, 0.45)" strokeWidth="1" strokeDasharray="3 3" />

                            {/* Labels */}
                            <text x="25" y="15" fill="#b3b6ad" fontSize="6" fontFamily="var(--mono)">TIER 01 // CLIENT EDGE</text>
                            <text x="25" y="102" fill="#b3b6ad" fontSize="6" fontFamily="var(--mono)">TIER 03 // WORKER &amp; D1</text>

                            {/* Circuit Traces with 90° bends */}
                            <path d="M 55,22 L 55,55 L 135,55" fill="none" stroke="#17b76d" strokeWidth="1.5" />
                            <path d="M 135,22 L 135,88" fill="none" stroke="#14c575" strokeWidth="1.5" />
                            <path d="M 215,22 L 215,88" fill="none" stroke="#17b76d" strokeWidth="1.5" />
                            <path d="M 275,88 L 275,55 L 215,55" fill="none" stroke="rgba(198, 244, 50, 0.6)" strokeWidth="1.2" strokeDasharray="3 2" />

                            {/* Circuit Nodes */}
                            <circle cx="55" cy="22" r="3.5" fill="#17b76d" />
                            <text x="55" y="32" textAnchor="middle" fill="#b3b6ad" fontSize="5.5" fontFamily="var(--mono)">EDGE</text>

                            <circle cx="135" cy="22" r="3.5" fill="#17b76d" />
                            <text x="135" y="32" textAnchor="middle" fill="#b3b6ad" fontSize="5.5" fontFamily="var(--mono)">API_GW</text>

                            <circle cx="215" cy="22" r="3.5" fill="#17b76d" />
                            <text x="215" y="32" textAnchor="middle" fill="#b3b6ad" fontSize="5.5" fontFamily="var(--mono)">CF_WORKER</text>

                            {/* Central Compute Node */}
                            <rect x="127" y="47" width="16" height="16" rx="3" fill="#0b0b0c" stroke="#c6f432" strokeWidth="1.5" />
                            <circle cx="135" cy="55" r="3" fill="#c6f432" />
                            <text x="135" y="43" textAnchor="middle" fill="#c6f432" fontSize="6.5" fontWeight="600" fontFamily="var(--mono)">CORE.COMPUTE</text>

                            <circle cx="215" cy="55" r="4" fill="#14c575" />
                            <text x="215" y="46" textAnchor="middle" fill="#14c575" fontSize="6" fontFamily="var(--mono)">AUTH_GATE</text>

                            <circle cx="135" cy="88" r="3.5" fill="#17b76d" />
                            <text x="135" y="99" textAnchor="middle" fill="#b3b6ad" fontSize="5.5" fontFamily="var(--mono)">D1_SQLITE</text>

                            <circle cx="215" cy="88" r="3.5" fill="#17b76d" />
                            <text x="215" y="99" textAnchor="middle" fill="#b3b6ad" fontSize="5.5" fontFamily="var(--mono)">KV_CACHE</text>

                            <circle cx="275" cy="88" r="3" fill="rgba(23, 183, 109, 0.7)" />
                            <text x="275" y="99" textAnchor="middle" fill="#b3b6ad" fontSize="5.5" fontFamily="var(--mono)">ASSETS</text>

                            <text x="205" y="103" fill="rgba(198, 244, 50, 0.75)" fontSize="6" fontFamily="var(--mono)">STACK // CI/CD SYNC · 100%</text>
                          </svg>
                        )}
                      </div>

                      {/* Technical Bottom Rule */}
                      <div className="member-meta-bottom-row">
                        <span className="member-focus-pill">{meta.focusArea}</span>
                        <span className="member-render-signature">VERIFIED // MVS.CORE</span>
                      </div>
                    </div>
                  </div>

                  {/* Member Name and Designation */}
                  <div className="member-card-body">
                    <h3>{member.name}</h3>
                    <span className="roster-member-title">{member.role}</span>

                    {/* Description */}
                    <p className="roster-member-desc">{member.bio}</p>

                    {/* Expertise Tags */}
                    <ul className="roster-tags-list" aria-label={`${member.name} expertise`}>
                      {member.tags.map((tag) => (
                        <li key={tag} className="roster-tag-item">
                          <AppNames text={tag}/>
                        </li>
                      ))}
                    </ul>

                    {/* Navigation Links */}
                    <div className="roster-links-row">
                      <a
                        href={member.url}
                        target="_blank"
                        rel="noreferrer"
                        className="roster-link"
                      >
                        LinkedIn <ArrowUpRight size={14} />
                      </a>
                      {member.extra.map(([label, href]) => (
                        <a
                          key={href}
                          href={href}
                          target="_blank"
                          rel="noreferrer"
                          className="roster-link"
                        >
                          {label === 'Portfolio' ? <Globe size={13} /> : null}
                          {label} <ArrowUpRight size={14} />
                        </a>
                      ))}
                    </div>
                  </div>
                </article>
              );
            })}

            {/* =================================================================
               C. OPEN SEAT — INTERACTIVE APPLICATION CARD (05)
               ================================================================= */}
            <article 
              className="roster-member-card roster-open-seat-card"
              onClick={() => setModalOpen(true)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setModalOpen(true); } }}
              aria-haspopup="dialog"
              aria-label="Open talent registration modal to join PixelMint Studio"
            >
              <div className="member-card-upper">
                <div className="monogram-stage member-stage open-seat-stage" aria-hidden="true">
                  <div className="monogram-ambient-glow" aria-hidden="true" />
                  <div className="monogram-grid-mesh" aria-hidden="true" />
                  
                  {/* Caliper Corner Pins */}
                  <span className="sculpture-corner-pin pin-tl" aria-hidden="true" />
                  <span className="sculpture-corner-pin pin-tr" aria-hidden="true" />
                  <span className="sculpture-corner-pin pin-bl" aria-hidden="true" />
                  <span className="sculpture-corner-pin pin-br" aria-hidden="true" />

                  <div className="open-seat-plus-icon">
                    <Plus size={36} strokeWidth={1.5} />
                  </div>
                </div>

                <div className="member-upper-meta">
                  <div className="member-meta-top-row">
                    <div className="member-index-wrap">
                      <span className="roster-member-index open-seat-index">05</span>
                      <span className="member-spec-ref">OPPORTUNITY // EXPANSION</span>
                    </div>
                    <span className="member-discipline-badge open-seat-badge">
                      <span className="badge-pulse-dot open-dot" />
                      TALENT ROSTER
                    </span>
                  </div>

                  {/* Open Seat Signature Visual: Collaborative Portal Network */}
                  <div className="discipline-signature-canvas" aria-label="Studio Expansion Talent Portal">
                    <svg className="signature-svg portal-svg" viewBox="0 0 320 110" preserveAspectRatio="xMidYMid meet">
                      {/* Concentric Portal Target Rings */}
                      <circle cx="160" cy="55" r="38" fill="none" stroke="rgba(23, 183, 109, 0.3)" strokeWidth="1" strokeDasharray="3 3" />
                      <circle cx="160" cy="55" r="24" fill="rgba(23, 183, 109, 0.08)" stroke="#17b76d" strokeWidth="1.2" />
                      <line x1="110" y1="55" x2="210" y2="55" stroke="rgba(52, 55, 47, 0.5)" strokeWidth="1" strokeDasharray="2 2" />
                      <line x1="160" y1="12" x2="160" y2="98" stroke="rgba(52, 55, 47, 0.5)" strokeWidth="1" strokeDasharray="2 2" />

                      {/* Central Open Reticle */}
                      <circle cx="160" cy="55" r="6" fill="#c6f432" fillOpacity="0.25" stroke="#c6f432" strokeWidth="1.5" />
                      <path d="M 158,55 L 162,55 M 160,53 L 160,57" stroke="#c6f432" strokeWidth="1.5" />

                      {/* Converging Rays from 4 Studio Members */}
                      <line x1="45" y1="30" x2="160" y2="55" stroke="rgba(23, 183, 109, 0.35)" strokeWidth="1" strokeDasharray="3 3" />
                      <circle cx="45" cy="30" r="3" fill="#17b76d" />
                      <text x="45" y="24" textAnchor="middle" fill="#7fa189" fontSize="5.5" fontFamily="var(--mono)">01 LEAD</text>

                      <line x1="45" y1="80" x2="160" y2="55" stroke="rgba(23, 183, 109, 0.35)" strokeWidth="1" strokeDasharray="3 3" />
                      <circle cx="45" cy="80" r="3" fill="#17b76d" />
                      <text x="45" y="90" textAnchor="middle" fill="#7fa189" fontSize="5.5" fontFamily="var(--mono)">02 GROWTH</text>

                      <line x1="275" y1="30" x2="160" y2="55" stroke="rgba(23, 183, 109, 0.35)" strokeWidth="1" strokeDasharray="3 3" />
                      <circle cx="275" cy="30" r="3" fill="#17b76d" />
                      <text x="275" y="24" textAnchor="middle" fill="#7fa189" fontSize="5.5" fontFamily="var(--mono)">03 DESIGN</text>

                      <line x1="275" y1="80" x2="160" y2="55" stroke="rgba(23, 183, 109, 0.35)" strokeWidth="1" strokeDasharray="3 3" />
                      <circle cx="275" cy="80" r="3" fill="#17b76d" />
                      <text x="275" y="90" textAnchor="middle" fill="#7fa189" fontSize="5.5" fontFamily="var(--mono)">04 DEV</text>

                      {/* Open Slot Target Notice */}
                      <text x="160" y="24" textAnchor="middle" fill="#c6f432" fontSize="6.5" fontWeight="600" fontFamily="var(--mono)">SLOT 05 // UNASSIGNED CREATIVE</text>
                      <text x="160" y="98" textAnchor="middle" fill="#7fa189" fontSize="6" fontFamily="var(--mono)">GLOBAL REVIEW // 3D · MOTION · CODE · UX</text>
                    </svg>
                  </div>

                  <div className="member-meta-bottom-row">
                    <span className="member-focus-pill open-focus">Open Applications · Direct Director Review</span>
                    <span className="member-render-signature">INVITATION // READY</span>
                  </div>
                </div>
              </div>

              <div className="member-card-body">
                <h3>Join the Studio</h3>
                <span className="roster-member-title open-seat-highlight">Open Creative &amp; Technical Positions</span>

                <p className="roster-member-desc">
                  We are always seeking exceptional 3D designers, motion artists, creative developers, and systems architects to build world-class digital realities.
                </p>

                <div className="open-seat-action-row">
                  <button 
                    type="button" 
                    className="open-seat-cta-button"
                    onClick={(e) => { e.stopPropagation(); setModalOpen(true); }}
                  >
                    <span>Apply for Studio Roster</span>
                    <ArrowUpRight size={15} />
                  </button>
                </div>
              </div>
            </article>

          </div>
        </div>
      </div>

      {/* =====================================================================
         TALENT REGISTRATION DIALOG / MODAL
         ===================================================================== */}
      <dialog
        ref={dialogRef}
        className="talent-modal-dialog"
        onCancel={closeModal}
        onClick={(e) => { if (e.target === dialogRef.current) closeModal(); }}
      >
        <div className="talent-modal-shell">
          <div className="talent-modal-bar">
            <div>
              <span className="talent-modal-kicker">PixelMint Studio MVS · Talent Network</span>
              <h4 className="talent-modal-title">Studio Roster Application</h4>
            </div>
            <button
              type="button"
              className="talent-modal-close"
              onClick={closeModal}
              aria-label="Close modal"
            >
              <X size={20} />
            </button>
          </div>

          {submitted ? (
            <div className="talent-success-view">
              <div className="talent-success-icon">
                <CheckCircle2 size={44} />
              </div>
              <h4>Application Logged in Studio Intake</h4>
              <p className="talent-success-lead">
                Thank you for applying. Your portfolio and candidate profile are recorded for review by the <strong>PixelMint Studio Team</strong>.
              </p>

              {/* Studio Intake Receipt */}
              <div className="talent-success-receipt" role="status" aria-live="polite">
                <div className="receipt-header">
                  <span className="receipt-dot" />
                  <span className="receipt-title">STUDIO PRIVATE INTAKE RECEIPT</span>
                  <span className="receipt-badge">SEALED</span>
                </div>
                <div className="receipt-body">
                  <div className="receipt-row">
                    <span className="receipt-label">Reference ID</span>
                    <span className="receipt-val receipt-link">{submitReference}</span>
                  </div>
                  <div className="receipt-row">
                    <span className="receipt-label">Studio Inbox</span>
                    <span className="receipt-val receipt-email">{studio.email}</span>
                  </div>
                  <div className="receipt-row">
                    <span className="receipt-label">Candidate</span>
                    <span className="receipt-val">{applicantName || 'Applicant'}</span>
                  </div>
                  <div className="receipt-row">
                    <span className="receipt-label">Discipline</span>
                    <span className="receipt-val">{applicantRole}</span>
                  </div>
                  <div className="receipt-row">
                    <span className="receipt-label">Status</span>
                    <span className="receipt-val receipt-status-ok">Encrypted Envelope · Console Staff Only</span>
                  </div>
                </div>
              </div>

              <p className="talent-review-note">
                Only PixelMint Console reviewers can see talent intake status. Follow up anytime with your reference ID at <code>{studio.email}</code>.
              </p>

              <div className="talent-success-actions">
                <button
                  type="button"
                  className="talent-modal-primary-btn"
                  onClick={closeModal}
                >
                  Close Receipt
                </button>
                <a
                  href={`mailto:${studio.email}?subject=${encodeURIComponent(`[PixelMint Talent ${submitReference}] ${applicantName || 'Candidate'} - ${applicantRole}`)}&body=${encodeURIComponent(`Reference: ${submitReference}\nDiscipline: ${applicantRole}\nPortfolio: ${applicantPortfolio}\nMessage: ${applicantMessage || 'None'}`)}`}
                  className="talent-modal-secondary-link"
                >
                  <span>Email Studio ({studio.email})</span>
                  <ExternalLink size={13} />
                </a>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="talent-modal-form">
              <p className="talent-modal-intro">
                Tell us about your craft, show us the best thing you have made, and let us know how you would like to collaborate with PixelMint.
              </p>

              <div className="talent-form-row">
                <div className="talent-form-field">
                  <label htmlFor="talent-name">Full Name *</label>
                  <input
                    id="talent-name"
                    name="name"
                    type="text"
                    required
                    placeholder="e.g. Alex Morgan"
                    value={applicantName}
                    onChange={(e) => setApplicantName(e.target.value)}
                  />
                </div>
                <div className="talent-form-field">
                  <label htmlFor="talent-email">Email Address *</label>
                  <input
                    id="talent-email"
                    name="email"
                    type="email"
                    required
                    placeholder="alex@domain.com"
                    value={applicantEmail}
                    onChange={(e) => setApplicantEmail(e.target.value)}
                  />
                </div>
              </div>

              <div className="talent-form-row">
                <div className="talent-form-field">
                  <label htmlFor="talent-role">Primary Discipline *</label>
                  <select
                    id="talent-role"
                    name="role"
                    value={applicantRole}
                    onChange={(e) => setApplicantRole(e.target.value)}
                  >
                    <option value="UI/UX & Product Design">UI/UX &amp; Product Design</option>
                    <option value="Creative Development (React / Three.js / WebGL)">Creative Development (React / WebGL)</option>
                    <option value="Brand Identity & Motion Design">Brand Identity &amp; Motion Design</option>
                    <option value="Full Stack Engineering">Full Stack Engineering</option>
                    <option value="Growth & Strategy">Growth &amp; Strategy</option>
                  </select>
                </div>
                <div className="talent-form-field">
                  <label htmlFor="talent-portfolio">Portfolio / GitHub / Work URL *</label>
                  <input
                    id="talent-portfolio"
                    name="portfolio"
                    type="url"
                    required
                    placeholder="https://yourportfolio.com"
                    value={applicantPortfolio}
                    onChange={(e) => setApplicantPortfolio(e.target.value)}
                  />
                </div>
              </div>

              <div className="talent-form-field">
                <label htmlFor="talent-message">Key Works / Message</label>
                <textarea
                  id="talent-message"
                  name="message"
                  rows={3}
                  placeholder="Share a short note about what you build best or links to your favorite projects..."
                  value={applicantMessage}
                  onChange={(e) => setApplicantMessage(e.target.value)}
                />
              </div>

              {submitError && (
                <div className="talent-form-error" role="alert">
                  <span>{submitError}</span>
                  <a
                    href={`mailto:${studio.email}?subject=${encodeURIComponent(`[PixelMint Talent] ${applicantName || 'Candidate'} - ${applicantRole}`)}&body=${encodeURIComponent(`Discipline: ${applicantRole}\nPortfolio: ${applicantPortfolio}\nMessage: ${applicantMessage || 'None'}`)}`}
                  >
                    Email {studio.email}
                  </a>
                </div>
              )}

              {talentTurnstileSiteKey ? (
                <div className="talent-turnstile-box">
                  <Script
                    id="talent-turnstile-script"
                    src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
                    strategy="afterInteractive"
                    onLoad={() => setTurnstileReady(true)}
                    onReady={() => setTurnstileReady(true)}
                  />
                  <div ref={turnstileContainerRef} className="talent-turnstile-widget" />
                  <small className="talent-form-note">
                    {turnstileExpired
                      ? 'Verification expired — complete the challenge again before retrying.'
                      : 'Security verification protects studio intake. Sensitive fields are end-to-end sealed in your browser.'}
                  </small>
                </div>
              ) : (
                <div className="talent-turnstile-box">
                  <small className="talent-form-note">
                    Sensitive fields (name, email, portfolio, note) are sealed client-side with RSA-OAEP-256 + AES-256-GCM before upload.
                  </small>
                </div>
              )}

              <div className="talent-form-footer">
                <span className="talent-form-note">
                  Encrypted envelope routed privately to PixelMint Studio ({studio.email}).
                </span>
                <button
                  type="submit"
                  disabled={submitting}
                  className="talent-modal-primary-btn"
                >
                  {submitting ? 'Sealing & Sending...' : 'Submit Application'}
                  <Sparkles size={16} />
                </button>
              </div>
            </form>
          )}
        </div>
      </dialog>
    </section>
  );
}

export default StudioTeam;
