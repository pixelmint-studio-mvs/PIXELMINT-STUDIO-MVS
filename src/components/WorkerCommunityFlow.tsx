'use client';

import { AppNames } from '@/components/AppIcons';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import { Award, Bell, Copy, Download, KeyRound } from 'lucide-react';
import { subscribeFirebaseAuth } from '@/lib/firebase-client';
import { BriefReveal, Registration } from './programmes/Registration';
import { MemberAuthPanel } from './programmes/MemberAuthPanel';
import { communityApi, workerDownloadBlob, workerRequest } from './programmes/client-api';
import { PracticeAssessment } from './society/PracticeAssessment';
import './programmes/desk.css';

interface PublicCoursesPayload {
  courses: Array<{
    id: string;
    slug: string;
    title: string;
    cohorts: Array<{ id: string; name: string; status: string; examRequired: boolean }>;
  }>;
}

interface PublicArenaPayload {
  challenges: Array<{ id: string; slug: string; title: string; status: string }>;
}

interface NextActionSummary {
  admitted: boolean;
  stateLabel: string;
  admissionHeadline: string;
  whereYouLeftOff: string;
  nextStepTitle: string;
  nextHref: string;
  ctaLabel: string;
  deadlineIso?: string | null;
  examStatus?: string | null;
}

interface SocietyMePayload {
  user: { id: string; email: string; emailVerified: boolean; fullName: string };
  summary?: NextActionSummary;
  enrollments: Array<{
    id: string;
    reference_code: string;
    student_handle: string | null;
    course_id: string;
    cohort_id: string;
    status: string;
    admitted?: boolean;
    waitlist_state?: string;
    course_title: string;
    cohort_name: string;
    live_meet_url: string | null;
    accessKey: { id: string; maskedKey: string; issuedAt: string; legacy: boolean } | null;
    progressSummary?: {
      lessonsCompleted: number;
      totalLessons: number;
      nextModuleTitle?: string | null;
      nextLessonId: string | null;
      nextLessonTitle: string | null;
      lastModuleTitle?: string | null;
      lastLessonTitle?: string | null;
      lastSavedAt?: string | null;
      assessmentsTotal: number;
      assessmentsApproved: number;
    };
    nextAction?: NextActionSummary;
  }>;
  examAttempts: Array<{
    id: string;
    enrollment_id: string;
    attempt_no: number;
    deadline_ms?: number | null;
    submitted_at_ms: number | null;
    score_pct: number | null;
    passed: number | null;
  }>;
  certificates: Array<{
    id: string;
    certificate_number: string;
    enrollment_id: string;
    course_title: string;
    status: string;
    issued_at: string;
  }>;
  notifications: Array<{
    id: string;
    title: string;
    body: string;
    link_path: string | null;
    read_at: string | null;
    email_status?: string;
    created_at: string;
  }>;
}

interface PortalPayload {
  enrollment: {
    id: string;
    referenceCode: string;
    studentHandle: string | null;
    courseTitle: string;
    cohortName: string;
    status: string;
    liveMeetUrl: string | null;
  };
  modules: Array<{ id: string; position: number; title: string; summary: string | null }>;
  lessons: Array<{ id: string; module_id: string; position: number; title: string; content_md: string }>;
  progress: Array<{ lesson_id: string; completed: number }>;
  assessments: Array<{ id: string; title: string; kind: string; brief: string; required: number }>;
  assessmentSubmissions: Array<{
    id: string;
    assessment_id: string;
    project_url: string | null;
    notes: string;
    review_status: string;
    feedback: string | null;
    submitted_at?: string | null;
    reviewed_at?: string | null;
  }>;
  certificate: { id: string; certificate_number: string; status: string; issued_at: string } | null;
  announcements: Array<{ id: string; title: string; body: string; created_at: string }>;
}

interface ExamState {
  attemptId: string;
  examTitle: string;
  instructions: string;
  startedAtMs: number;
  deadlineMs: number | null;
  submittedAtMs: number | null;
  scorePct?: number | null;
  passed?: boolean;
  questions: Array<{ id: string; prompt: string; choices: string[]; selectedIndex: number | null }>;
}

interface ArenaMePayload {
  registrations: Array<{
    id: string;
    reference_code: string;
    arena_handle: string | null;
    challenge_id: string;
    challenge_title: string;
    challenge_ends_at?: string | null;
    challenge_timezone?: string | null;
    allowed_tools_json?: string | null;
    deliverables_json?: string | null;
    judging_criteria_json?: string | null;
    assigned_theme: string | null;
    assigned_prompt: string | null;
    policy_version?: string | null;
    human_only_accepted?: number;
    status: string;
  }>;
  submissions: Array<{
    id: string;
    registration_id: string;
    title: string;
    description?: string;
    tools_used?: string | null;
    licensed_assets_disclosure?: string | null;
    human_created_confirmed?: number;
    submission_state?: string | null;
    submission_version?: number | null;
    moderation_status: string;
    appeal_note?: string | null;
    appeal_status?: string | null;
    appeal_response?: string | null;
    public_gallery_slug: string | null;
    submitted_at?: string;
  }>;
  reviews: Array<{
    id: string;
    submission_id: string;
    decision: string;
    notes: string | null;
    rubric_json?: string | null;
    scores_json?: string | null;
    created_at: string;
  }>;
  results: Array<{ id: string; placement_label: string; award_category: string | null; jury_citation?: string | null }>;
  notifications?: Array<{ id: string; category: string; title: string; body: string; link_path: string | null; email_status: string; created_at: string }>;
}

export function WorkerCommunityFlow({ path }: { path: string }) {
  const [fbUser, setFbUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  useEffect(() => {
    const unsub = subscribeFirebaseAuth((u) => {
      setFbUser(u);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  return <MemberJourney key={path + ':' + (fbUser?.uid ?? 'guest')} path={path} fbUser={fbUser} authReady={authReady}/>;
}

function MemberJourney({path,fbUser,authReady}:{path:string;fbUser:User|null;authReady:boolean}) {
  const arena = path.startsWith('arena');
  const slug = path.split('/').pop()!;
  const router = useRouter();

  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Public catalog / verification states
  const [catalogItems, setCatalogItems] = useState<Array<{ id: string; name: string; courseId?: string }>>([]);
  const [certRef, setCertRef] = useState('');
  const [certResult, setCertResult] = useState<Record<string, unknown> | null>(null);

  // Student Society state
  const [societyMe, setSocietyMe] = useState<SocietyMePayload | null>(null);
  const [selectedEnrollmentId, setSelectedEnrollmentId] = useState('');
  const [portalData, setPortalData] = useState<PortalPayload | null>(null);
  const [exam, setExam] = useState<ExamState | null>(null);
  const [qIndex, setQIndex] = useState(0);
  const [clockSec, setClockSec] = useState(0);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [accessKeyInput, setAccessKeyInput] = useState('');
  const [recoveredRawKey, setRecoveredRawKey] = useState('');
  const [appSubmittedId, setAppSubmittedId] = useState('');
  const [appReceipt, setAppReceipt] = useState<{
    id: string;
    referenceCode: string;
    studentHandle: string | null;
  } | null>(null);

  // Arena state
  const [arenaMe, setArenaMe] = useState<ArenaMePayload | null>(null);
  const [arenaReceipt, setArenaReceipt] = useState<{
    referenceCode: string;
    arenaHandle?: string | null;
    assignedTheme: string | null;
    assignedPrompt: string | null;
  } | null>(null);
  const [galleryPermission, setGalleryPermission] = useState(false);
  const [arenaDraftTitle, setArenaDraftTitle] = useState('');
  const [arenaDraftTools, setArenaDraftTools] = useState('');
  const [arenaDraftCredit, setArenaDraftCredit] = useState('');
  const [arenaPreviewUrl, setArenaPreviewUrl] = useState('');
  const [arenaPreviewSource, setArenaPreviewSource] = useState('');
  const [arenaPreviewName, setArenaPreviewName] = useState('');
  const [arenaSubmissionReceipt, setArenaSubmissionReceipt] = useState<{
    id: string;
    version: number;
    state: string;
    submittedAt: string;
    title: string;
  } | null>(null);
  const pendingRef = useRef(false);
  const portalSeqRef = useRef(0);

  useEffect(() => {
    const activeReg = arenaMe?.registrations[0];
    const activeSub = arenaMe?.submissions.find((s) => s.registration_id === activeReg?.id);
    if (!arena || slug !== 'submit' || !fbUser || !activeSub || arenaPreviewSource === 'local') return;
    let active = true;
    let objUrl = '';
    void (async () => {
      try {
        const token = await fbUser.getIdToken();
        const res = await fetch(`${communityApi}/arena/submissions/${encodeURIComponent(activeSub.id)}/file`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok || !active) return;
        const blob = await res.blob();
        if (!active) return;
        objUrl = URL.createObjectURL(blob);
        setArenaPreviewUrl(objUrl);
        setArenaPreviewSource('server');
      } catch {
        // Non-blocking: entrant can still upload or replace file cleanly
      }
    })();
    return () => {
      active = false;
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, [arena, slug, fbUser, arenaMe, arenaPreviewSource]);

  const refreshMemberData = useCallback(async (user: User | null) => {
    if (!user) {
      setSocietyMe(null);
      setArenaMe(null);
      return;
    }
    const token = await user.getIdToken();
    if (arena) {
      const data = await workerRequest<ArenaMePayload>('/arena/me', { token });
      setArenaMe(data);
    } else {
      const data = await workerRequest<SocietyMePayload>('/society/me', { token });
      setSocietyMe(data);
      const firstId = data.enrollments[0]?.id ?? '';
      setSelectedEnrollmentId((prev) => (prev && data.enrollments.some((e) => e.id === prev) ? prev : firstId));
    }
  }, [arena]);

  // Initial public catalog & verification lookup + authenticated hydration
  useEffect(() => {
    let active = true;

    async function run() {
      try {
        if (slug === 'verify') {
          const params = new URLSearchParams(window.location.search);
          const ref = (params.get('ref') ?? params.get('reference') ?? '').trim();
          if (ref) {
            const verifyRes = await workerRequest<Record<string, unknown>>(
              `/public/society/verify?ref=${encodeURIComponent(ref)}`
            );
            if (active) {
              setCertRef(ref);
              setCertResult(verifyRes);
            }
          }
        } else if (slug === 'register') {
          if (arena) {
            const payload = await workerRequest<PublicArenaPayload>('/public/arena/challenges');
            if (active) {
              setCatalogItems(
                payload.challenges
                  .filter((ch) => ch.status === 'open')
                  .map((ch) => ({ id: ch.id, name: ch.title }))
              );
            }
          } else {
            const payload = await workerRequest<PublicCoursesPayload>('/public/society/courses');
            const openCohorts: Array<{ id: string; name: string; courseId?: string }> = [];
            for (const c of payload.courses) {
              for (const ch of c.cohorts) {
                if (ch.status === 'open') {
                  openCohorts.push({ id: ch.id, name: `${c.title} (${ch.name})`, courseId: c.id });
                }
              }
            }
            if (active) setCatalogItems(openCohorts);
          }
        }
        if (authReady && fbUser) {
          await refreshMemberData(fbUser);
          if (active && slug === 'login') {
            router.replace('/society/portal/');
          }
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Service temporarily unreachable.');
      } finally {
        if (active) setLoaded(true);
      }
    }

    if (authReady) {
      void run();
    }
    return () => {
      active = false;
    };
  }, [arena, authReady, fbUser, refreshMemberData, router, slug]);

  const selectedEnrollmentStatus =
    societyMe?.enrollments.find((e) => e.id === selectedEnrollmentId)?.status ?? '';

  // Load unlocked learning portal details when enrollment is selected or status changes
  useEffect(() => {
    if (arena || !fbUser || !selectedEnrollmentId || (slug !== 'portal' && slug !== 'status')) {
      return;
    }
    if (!['Enrolled', 'Completed', 'Certificate Issued'].includes(selectedEnrollmentStatus)) {
      return;
    }
    let active = true;
    const seq = ++portalSeqRef.current;
    void fbUser
      .getIdToken()
      .then((token) => workerRequest<PortalPayload>(`/society/portal/${encodeURIComponent(selectedEnrollmentId)}`, { token }))
      .then((res) => {
        if (active && seq === portalSeqRef.current) setPortalData(res);
      })
      .catch(() => {
        // Locked/pending status keeps portal section closed.
      });
    return () => {
      active = false;
    };
  }, [arena, fbUser, selectedEnrollmentId, selectedEnrollmentStatus, slug]);

  // Auto-resume active timed exam attempt if student refreshes /society/exam/ mid-test
  useEffect(() => {
    if (arena || slug !== 'exam' || !fbUser || exam) return;
    const activeEnr =
      societyMe?.enrollments.find((e) => e.id === selectedEnrollmentId) ?? societyMe?.enrollments[0];
    if (!activeEnr) return;
    const openAttempt = societyMe?.examAttempts.find(
      (a) => a.enrollment_id === activeEnr.id && a.submitted_at_ms === null
    );
    if (!openAttempt) return;

    let active = true;
    void fbUser
      .getIdToken()
      .then((token) =>
        workerRequest<ExamState>('/society/exam/start', {
          token,
          body: { enrollmentId: activeEnr.id },
        })
      )
      .then((started) => {
        if (active) setExam(started);
      })
      .catch(() => {
        // Student can still manually click Resume below if transient error occurs.
      });
    return () => {
      active = false;
    };
  }, [arena, exam, fbUser, selectedEnrollmentId, slug, societyMe?.enrollments, societyMe?.examAttempts]);

  // Synchronized exam countdown with automatic server finish
  useEffect(() => {
    if (!exam?.deadlineMs || exam.submittedAtMs !== null || !fbUser) return;
    let active = true;
    let finishing = false;
    const deadlineMs = exam.deadlineMs;
    const attemptId = exam.attemptId;

    const tick = () => {
      const rem = Math.max(0, Math.ceil((deadlineMs - Date.now()) / 1000));
      setClockSec(rem);
      if (rem === 0 && !finishing) {
        finishing = true;
        void fbUser
          .getIdToken()
          .then((token) =>
            workerRequest<{ attemptId: string; submittedAtMs: number; scorePct: number; passed: boolean }>(
              '/society/exam/finish',
              { token, body: { attemptId } }
            )
          )
          .then((res) => {
            if (!active) return;
            setExam((prev) =>
              prev ? { ...prev, submittedAtMs: res.submittedAtMs, scorePct: res.scorePct, passed: res.passed } : prev
            );
            void refreshMemberData(fbUser);
          })
          .catch(() => {
            if (active) setError('Exam deadline elapsed. Refresh to view graded attempt.');
          });
      }
    };

    void Promise.resolve().then(() => {
      if (active) tick();
    });
    const timer = window.setInterval(tick, 1000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [exam?.attemptId, exam?.deadlineMs, exam?.submittedAtMs, fbUser, refreshMemberData]);

  async function runAction(fn: () => Promise<void>) {
    if (pendingRef.current) return;
    pendingRef.current = true;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await fn();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Request failed.');
    } finally {
      pendingRef.current = false;
      setBusy(false);
    }
  }

  async function handleSocietyApply(data: Record<string, string>, docFile?: File | null) {
    if (!fbUser) return;
    const token = await fbUser.getIdToken();
    const res = await workerRequest<{
      enrollment: { id: string; reference_code: string; student_handle?: string | null; status: string };
    }>('/society/applications', {
      token,
      body: {
        cohortId: data.programme,
        fullName: data.name,
        phone: data.phone,
        city: data.city,
        institution: data.background,
        department: data.department,
        studyYear: data.studyYear,
        computerAccess: data.computer,
        experienceNote: data.experience,
        consentAccepted: Boolean(data.consent),
        honestyAccepted: Boolean(data.testConsent),
        turnstileToken: data['cf-turnstile-response'],
      },
    });
    setAppSubmittedId(res.enrollment.id);
    setAppReceipt({
      id: res.enrollment.id,
      referenceCode: res.enrollment.reference_code,
      studentHandle: res.enrollment.student_handle ?? null,
    });
    if (docFile) {
      const fd = new FormData();
      fd.set('file', docFile);
      try { await workerRequest(`/society/applications/${encodeURIComponent(res.enrollment.id)}/documents`, {
        token,
        body: fd,
      }); } catch { setNotice("Application saved. Your supporting document did not upload. Contact the studio with your application reference."); await refreshMemberData(fbUser); return; }
    }
    setNotice('Application submitted to PixelMint Society.');
    await refreshMemberData(fbUser);
  }

  async function handleArenaRegister(data: Record<string, string>) {
    if (!fbUser) return;
    const token = await fbUser.getIdToken();
    const res = await workerRequest<{
      registration: {
        referenceCode: string;
        arenaHandle?: string | null;
        assignedTheme: string | null;
        assignedPrompt: string | null;
      };
    }>('/arena/register', {
      token,
      body: {
        challengeId: data.programme,
        fullName: data.name,
        participantType: data.background || 'Creator',
        organisation: data.background,
        experienceNote: data.experience,
        rulesAccepted: Boolean(data.consent),
        humanOnlyAccepted: Boolean(data.disclosureConsent),
        disclosureAccepted: Boolean(data.disclosureConsent),
        turnstileToken: data['cf-turnstile-response'],
      },
    });
    setArenaReceipt(res.registration);
    setNotice('Arena registration confirmed and brief assigned.');
    await refreshMemberData(fbUser);
  }

  function copyCredential(label: string, value: string) {
    void navigator.clipboard?.writeText(value);
    setNotice(`${label} (${value}) copied.`);
  }

  // ==================== CERTIFICATE PUBLIC LOOKUP ====================
  if (slug === 'verify') {
    return (
      <div>
        <form
          className="flow-form"
          onSubmit={(e: FormEvent<HTMLFormElement>) => {
            e.preventDefault();
            void runAction(async () => {
              const res = await workerRequest<Record<string, unknown>>(
                `/public/society/verify?ref=${encodeURIComponent(certRef)}`
              );
              setCertResult(res);
            });
          }}
        >
          <label>
            Certificate reference number
            <input
              name="ref"
              required
              placeholder="PMS-2026-XXXXXXXX"
              value={certRef}
              onChange={(e) => setCertRef(e.target.value)}
            />
          </label>
          <button className="button primary" disabled={busy}>
            {busy ? 'Checking…' : 'Check certificate'}
          </button>
        </form>
        {certResult && (
          <div className="record-panel" aria-live="polite" data-testid="cert-verify-result">
            <h3>
              Verification Status ·{' '}
              <span
                className="receipt-code"
                style={{
                  color:
                    certResult.status === 'Valid'
                      ? '#17b76d'
                      : certResult.status === 'Revoked'
                        ? '#ff765c'
                        : certResult.status === 'Superseded'
                          ? '#d49b28'
                          : 'inherit',
                }}
              >
                {String(certResult.status ?? 'Unknown')}
              </span>
            </h3>
            <dl className="review">
              <div>
                <dt>Certificate Reference</dt>
                <dd><code className="receipt-code">{String(certResult.certificateNumber ?? certRef)}</code></dd>
              </div>
              {certResult.status === 'Valid' && (
                <>
                  <div><dt>Holder</dt><dd><strong>{String(certResult.holderName ?? '—')}</strong></dd></div>
                  <div><dt>Programme</dt><dd>{String(certResult.courseTitle ?? '—')}</dd></div>
                  <div><dt>Issuer</dt><dd>{String(certResult.issuerName ?? 'PixelMint Society')}</dd></div>
                  <div><dt>Issued Date</dt><dd>{String(certResult.issuedAt ?? '').slice(0, 10) || '—'}</dd></div>
                  {Number(certResult.reissueCount ?? 0) > 0 && (
                    <div><dt>Reissues Logged</dt><dd>{String(certResult.reissueCount)}</dd></div>
                  )}
                </>
              )}
              {certResult.status === 'Superseded' && (
                <>
                  <div><dt>Superseded Date</dt><dd>{String(certResult.supersededAt ?? '').slice(0, 10) || '—'}</dd></div>
                  {Boolean(certResult.replacedByCertificateNumber) && (
                    <div>
                      <dt>Current Active Certificate</dt>
                      <dd>
                        <Link
                          className="line-link"
                          href={`/society/verify/?ref=${encodeURIComponent(String(certResult.replacedByCertificateNumber))}`}
                        >
                          <code className="receipt-code">{String(certResult.replacedByCertificateNumber)}</code>
                        </Link>
                      </dd>
                    </div>
                  )}
                  <div><dt>Notice</dt><dd>This certificate number was replaced cleanly by a rotated reissue. Scan or check the replacement reference above.</dd></div>
                </>
              )}
              {certResult.status === 'Revoked' && (
                <>
                  <div><dt>Revoked Date</dt><dd>{String(certResult.revokedAt ?? '').slice(0, 10) || '—'}</dd></div>
                  <div><dt>Reason</dt><dd>{String(certResult.revokeReason ?? 'Revoked by PixelMint Society administration.')}</dd></div>
                </>
              )}
              {certResult.status === 'Not found' && (
                <div><dt>Notice</dt><dd>No matching certificate was found in the PixelMint Society registry.</dd></div>
              )}
            </dl>
            <p className="pm-policy-microcopy">
              Registry visibility policy: Public lookup verifies whether a PMS- certificate is Valid, Superseded, or Revoked. Revoked certificates omit holder personal details.
            </p>
          </div>
        )}
        {error && <p className="error" role="alert">{error}</p>}
      </div>
    );
  }

  if (!loaded || !authReady) {
    return <p role="status">Connecting to PixelMint platform…</p>;
  }

  if (!fbUser) {
    return (
      <div className={slug === 'register' ? 'programme-registration registration-entry' : undefined}>
        <MemberAuthPanel
          user={null}
          title={arena ? 'Sign in to enter PixelMint Creative Arena' : 'Sign in to PixelMint Society'}
          subtitle="Sign in with Email/Password or Google to access applications, entrance exams, keys, certificates, or Arena briefs."
          onAuthChange={() => void refreshMemberData(null)}
        />
        {slug === 'register' && <aside className="registration-guide">
          <h2>{arena ? 'Before you enter' : 'Before you apply'}</h2>
          <ol>{(arena ? [
            'Verify the email you want to use for this entry.',
            'Choose an open challenge and read its human-created work rules.',
            'Save your entrant pass. Your assigned brief and submission deadline appear in your portal.'
          ] : [
            'Verify the email you want to use for classes.',
            'Choose your course and tell us about your experience and computer access.',
            'Save your application reference. Open your student portal for the entrance test and the next decision.'
          ]).map(step => <li key={step}>{step}</li>)}</ol>
          <Link href={arena ? '/arena/rules/' : '/society/terms/'}>{arena ? 'Read competition rules' : 'Read Society participation terms'}</Link>
        </aside>}
        {slug === 'exam' && <PracticeAssessment />}
      </div>
    );
  }

  // ==================== REGISTRATION FLOW ====================
  if (slug === 'register') {
    if (arena && arenaReceipt) {
      return (
        <div className="programme-registration">
          <div className="reg-paper">
            <h2>Arena entrant pass issued.</h2>
            <dl className="review">
              {arenaReceipt.arenaHandle && (
                <div>
                  <dt>Arena ID</dt>
                  <dd>
                    <code className="receipt-code">{arenaReceipt.arenaHandle}</code>
                    <button
                      type="button"
                      className="button secondary"
                      style={{ marginLeft: 8, padding: '0.25rem 0.6rem', minHeight: 30 }}
                      onClick={() => copyCredential('Arena ID', arenaReceipt.arenaHandle!)}
                    >
                      <Copy size={13} /> Copy
                    </button>
                  </dd>
                </div>
              )}
              <div><dt>Entry Reference</dt><dd><code className="receipt-code">{arenaReceipt.referenceCode}</code></dd></div>
            </dl>
            <Link className="prog-button" href="/arena/submit/">Open my submission area</Link>
          </div>
          {arenaReceipt.assignedTheme && arenaReceipt.assignedPrompt && (
            <BriefReveal assignment={{ theme: arenaReceipt.assignedTheme, prompt: arenaReceipt.assignedPrompt }} />
          )}
        </div>
      );
    }

    if (!arena && appSubmittedId) {
      return (
        <div className="programme-registration">
          <div className="reg-paper">
            <h2>Student pass & application recorded.</h2>
            <p>Your PixelMint Society application is saved on your verified student account.</p>
            <dl className="review">
              {appReceipt?.studentHandle && (
                <div>
                  <dt>Student ID</dt>
                  <dd>
                    <code className="receipt-code">{appReceipt.studentHandle}</code>
                    <button
                      type="button"
                      className="button secondary"
                      style={{ marginLeft: 8, padding: '0.25rem 0.6rem', minHeight: 30 }}
                      onClick={() => copyCredential('Student ID', appReceipt.studentHandle!)}
                    >
                      <Copy size={13} /> Copy
                    </button>
                  </dd>
                </div>
              )}
              {appReceipt?.referenceCode && (
                <div><dt>Application Reference</dt><dd><code className="receipt-code">{appReceipt.referenceCode}</code></dd></div>
              )}
            </dl>
            <div className="actions">
              <Link className="prog-button" href="/society/exam/">Proceed to entrance exam</Link>
              <Link className="button secondary" href="/society/status/">View student pass & status</Link>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div>
        <MemberAuthPanel user={fbUser} />
        <Registration
          accountEmail={fbUser.email ?? undefined}
          arena={arena}
          items={catalogItems}
          enabled={catalogItems.length > 0}
          loading={!loaded}
          busy={busy}
          error={error}
          onRegister={(data, docFile) =>
            void runAction(async () => {
              if (arena) await handleArenaRegister(data);
              else await handleSocietyApply(data, docFile);
            })
          }
        />
      </div>
    );
  }

  // ==================== ARENA SUBMISSION FLOW ====================
  if (arena && slug === 'submit') {
    const activeReg = arenaMe?.registrations[0];
    const activeSub = arenaMe?.submissions.find((s) => s.registration_id === activeReg?.id);
    const activeReview = arenaMe?.reviews.find((r) => r.submission_id === activeSub?.id);
    const activeResult = arenaMe?.results[0];
    let parsedRubric: Record<string, number> | null = null;
    if (activeReview?.rubric_json) {
      try {
        parsedRubric = JSON.parse(activeReview.rubric_json) as Record<string, number>;
      } catch {
        parsedRubric = null;
      }
    }
    const deadlineText = activeReg?.challenge_ends_at
      ? `${activeReg.challenge_ends_at} (${activeReg.challenge_timezone ?? 'Asia/Kolkata'})`
      : `Confirmed deadline posted in ${activeReg?.challenge_timezone ?? 'Asia/Kolkata'}`;

    return (
      <div>
        <MemberAuthPanel user={fbUser} />
        {!activeReg ? (
          <div className="record-panel">
            <h2>No Arena challenge registration found.</h2>
            <p>Register for an open human-created challenge first to receive your Arena ID and assigned brief.</p>
            <Link className="prog-button" href="/arena/register/">Register for Arena</Link>
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 18 }}>
            <div className="record-panel" data-testid="arena-entrant-pass">
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 }}>
                <span className="receipt-code">100% HUMAN-CREATED · HUMAN-JUDGED</span>
                <span className="receipt-code">
                  Step {activeResult ? '4/4 Results' : activeSub ? (activeSub.submission_state === 'draft' ? '2/4 Draft Saved' : '3/4 Jury Review') : '1/4 Brief Ready'}
                </span>
              </div>
              <h3 style={{ marginTop: 10 }}>Arena Entrant Pass · {activeReg.challenge_title}</h3>
              <dl className="review">
                <div>
                  <dt>Arena ID</dt>
                  <dd>
                    <code className="receipt-code">{activeReg.arena_handle ?? 'Assigned on confirm'}</code>
                    {activeReg.arena_handle && (
                      <button
                        type="button"
                        className="button secondary"
                        style={{ marginLeft: 8, padding: '0.25rem 0.6rem', minHeight: 30 }}
                        onClick={() => copyCredential('Arena ID', activeReg.arena_handle!)}
                      >
                        <Copy size={13} /> Copy
                      </button>
                    )}
                  </dd>
                </div>
                <div><dt>Entry Reference</dt><dd><code className="receipt-code">{activeReg.reference_code}</code></dd></div>
                <div><dt>Submission Deadline</dt><dd>{deadlineText}</dd></div>
                <div>
                  <dt>Entry Status</dt>
                  <dd>
                    <strong>
                      {activeSub
                        ? `${activeSub.moderation_status} (${activeSub.submission_state ?? 'submitted'} v${activeSub.submission_version ?? 1})`
                        : activeReg.status}
                    </strong>
                  </dd>
                </div>
                {activeResult && (
                  <div>
                    <dt>Published Award</dt>
                    <dd>
                      <strong>{activeResult.placement_label}</strong>
                      {activeResult.award_category ? ` · ${activeResult.award_category}` : ''}
                      {activeResult.jury_citation ? (
                        <blockquote className="jury-citation">Jury citation: &ldquo;{activeResult.jury_citation}&rdquo;</blockquote>
                      ) : null}
                    </dd>
                  </div>
                )}
              </dl>
            </div>

            {arenaSubmissionReceipt && (
              <div className="record-panel" data-testid="arena-submission-receipt" role="status">
                <div className="desk-meta">
                  <span className="receipt-code">
                    {arenaSubmissionReceipt.state === 'draft' ? 'PRIVATE DRAFT SAVED' : 'FINAL SUBMISSION RECEIPT'}
                  </span>
                  <span className="receipt-code">v{arenaSubmissionReceipt.version}</span>
                </div>
                <h3 style={{ marginTop: 8 }}>{arenaSubmissionReceipt.title}</h3>
                <dl className="review">
                  <div><dt>Entry Reference</dt><dd><code className="receipt-code">{arenaSubmissionReceipt.id}</code></dd></div>
                  <div><dt>State</dt><dd><strong>{arenaSubmissionReceipt.state === 'draft' ? 'Private draft (not submitted to jury)' : 'Final submission (in moderation queue)'}</strong></dd></div>
                  <div><dt>Timestamp</dt><dd>{new Date(arenaSubmissionReceipt.submittedAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })} ({arenaSubmissionReceipt.submittedAt})</dd></div>
                </dl>
              </div>
            )}

            {activeReg.assigned_theme && (
              <div className="record-panel">
                <h3>Assigned Creative Brief · {activeReg.assigned_theme}</h3>
                <p>{activeReg.assigned_prompt}</p>
                <p className="receipt-code" style={{ marginTop: 8 }}>
                  No generative AI imagery or automated layouts allowed. Include manual design software and any licensed assets on submit.
                </p>
              </div>
            )}

            {activeSub && (
              <div className="record-panel" data-testid="arena-submission-status">
                <h3>Current Submission · {activeSub.title}</h3>
                <p>
                  Moderation status: <strong>{activeSub.moderation_status}</strong> · State: <strong>{activeSub.submission_state ?? 'submitted'}</strong>
                </p>
                {activeSub.tools_used && <p><strong>Tools &amp; process:</strong> {activeSub.tools_used}</p>}
                {activeSub.licensed_assets_disclosure && (
                  <p><strong>Licensed assets:</strong> {activeSub.licensed_assets_disclosure}</p>
                )}
                {activeReview?.notes && <p><strong>Jury feedback:</strong> {activeReview.notes}</p>}
                {parsedRubric && (
                  <p className="receipt-code">
                    Rubric scores — Concept: {parsedRubric.concept ?? '—'}/30 · Typography: {parsedRubric.typography ?? '—'}/25 · Craft: {parsedRubric.craft ?? '—'}/25 · Clarity: {parsedRubric.clarity ?? '—'}/20
                  </p>
                )}
                {activeSub.appeal_status && activeSub.appeal_status !== 'none' && (
                  <p>
                    <strong>Appeal status ({activeSub.appeal_status}):</strong> {activeSub.appeal_response ?? activeSub.appeal_note}
                  </p>
                )}
                {activeSub.moderation_status === 'approved' && (
                  <Link href="/arena/gallery/" className="prog-button">View Arena gallery</Link>
                )}
                {['changes_requested', 'rejected'].includes(activeSub.moderation_status) && (
                  <form
                    className="flow-form"
                    style={{ marginTop: 12 }}
                    onSubmit={(e: FormEvent<HTMLFormElement>) => {
                      e.preventDefault();
                      const fd = new FormData(e.currentTarget);
                      void runAction(async () => {
                        const token = await fbUser.getIdToken();
                        await workerRequest(`/arena/submissions/${encodeURIComponent(activeSub.id)}/appeal`, {
                          token,
                          body: { appealNote: String(fd.get('appealNote') ?? '') },
                        });
                        setNotice('Clarification / appeal sent to Arena moderators.');
                        await refreshMemberData(fbUser);
                      });
                    }}
                  >
                    <label>
                      Submit appeal or clarification to human jury
                      <textarea name="appealNote" required maxLength={1200} defaultValue={activeSub.appeal_note ?? ''} />
                    </label>
                    <button className="button secondary" disabled={busy}>Send appeal note</button>
                  </form>
                )}
              </div>
            )}

            {(!activeSub || activeSub.moderation_status !== 'approved') && (
              <form
                className="flow-form"
                onSubmit={(e: FormEvent<HTMLFormElement>) => {
                  e.preventDefault();
                  const formEl = e.currentTarget;
                  const submitter = (e.nativeEvent as SubmitEvent | undefined)?.submitter as HTMLButtonElement | undefined;
                  const saveMode = submitter?.value === 'draft' ? 'draft' : 'submitted';
                  const fd = new FormData(formEl);
                  const artwork = fd.get('file');
                  if (!activeSub && (!(artwork instanceof File) || artwork.size === 0 || artwork.size > 5 * 1024 * 1024)) {
                    setError('Select a PNG, JPEG, or WebP image under 5 MB.');
                    return;
                  }
                  if (artwork instanceof File && artwork.size > 5 * 1024 * 1024) {
                    setError('Artwork image must be 5 MB or less.');
                    return;
                  }
                  fd.set('registrationId', activeReg.id);
                  fd.set('submissionState', saveMode);
                  fd.set('originalityConfirmed', String(fd.has('rightsPledge')));
                  fd.set('humanCreatedConfirmed', String(fd.has('rightsPledge')));
                  fd.set('galleryPermission', galleryPermission ? 'true' : 'false');
                  void runAction(async () => {
                    const token = await fbUser.getIdToken();
                    const res = await workerRequest<{
                      submissionId: string;
                      submissionState: string;
                      submissionVersion: number;
                    }>('/arena/submit', { token, body: fd });
                    const submittedAt = new Date().toISOString();
                    setArenaSubmissionReceipt({
                      id: res.submissionId,
                      version: res.submissionVersion,
                      state: res.submissionState,
                      submittedAt,
                      title: String(fd.get('title') ?? ''),
                    });
                    setNotice(
                      saveMode === 'draft'
                        ? `Private draft v${res.submissionVersion} saved (${res.submissionId}). Review and submit when ready.`
                        : `Final submission receipt issued: ${res.submissionId} (v${res.submissionVersion}) at ${submittedAt}.`
                    );
                    await refreshMemberData(fbUser);
                  });
                }}
              >
                <label>
                  Submission title
                  <input
                    name="title"
                    required
                    maxLength={160}
                    defaultValue={activeSub?.title ?? ''}
                    onChange={(e) => setArenaDraftTitle(e.target.value)}
                  />
                </label>
                <label>Description &amp; creative process<textarea name="description" required maxLength={2500} defaultValue={activeSub?.description ?? ''} /></label>
                <label>
                  Design tools used (e.g. <AppNames text="Figma, Illustrator, Affinity"/>, hand ink)
                  <input
                    name="toolsUsed"
                    required
                    maxLength={1500}
                    defaultValue={activeSub?.tools_used ?? ''}
                    onChange={(e) => setArenaDraftTools(e.target.value)}
                  />
                </label>
                <label>Licensed third-party assets used (fonts, stock photos, or “None”)<input name="licensedAssetsDisclosure" maxLength={1200} defaultValue={activeSub?.licensed_assets_disclosure ?? ''} /></label>
                <label>Process or portfolio URL (optional)<input name="referenceUrl" type="url" maxLength={400} /></label>
                <label>
                  Artwork · PNG, JPEG, WebP up to 5 MB {activeSub ? '(optional when updating existing draft metadata)' : ''}
                  <input
                    name="file"
                    type="file"
                    required={!activeSub}
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => {
                      const nextFile = e.target.files?.[0];
                      if (!nextFile) return;
                      if (arenaPreviewUrl && arenaPreviewSource === 'local') {
                        URL.revokeObjectURL(arenaPreviewUrl);
                      }
                      setArenaPreviewUrl(URL.createObjectURL(nextFile));
                      setArenaPreviewSource('local');
                      setArenaPreviewName(nextFile.name);
                    }}
                  />
                </label>
                <label className="consent">
                  <input type="checkbox" name="rightsPledge" required />I confirm this work is 100% human-created without generative AI imagery, and I hold the rights to submit it.
                </label>
                <div>
                  <label className="consent">
                    <input type="checkbox" checked={galleryPermission} onChange={(e) => setGalleryPermission(e.target.checked)} />
                    Allow exhibition in the public Arena gallery if approved by moderators.
                  </label>
                  <p className="pm-policy-microcopy">
                    Gallery consent policy: Opting in only unlocks exhibition AFTER you submit a final entry and moderators approve it. Private drafts never become public.
                  </p>
                </div>
                {galleryPermission && (
                  <label>
                    Public display credit (name or {activeReg.arena_handle ?? 'Arena ID'})
                    <input
                      name="displayCredit"
                      required
                      maxLength={100}
                      defaultValue={fbUser.displayName ?? activeReg.arena_handle ?? ''}
                      onChange={(e) => setArenaDraftCredit(e.target.value)}
                    />
                  </label>
                )}

                <aside className="arena-proof-panel" data-testid="arena-submission-proof" aria-label="Pre-Submit Submission Proof">
                  <div className="desk-meta" style={{ justifyContent: 'space-between' }}>
                    <span className="receipt-code">PRE-SUBMIT SUBMISSION PROOF</span>
                    <span className="receipt-code">
                      Mode: Private draft (creator only) vs Final submission (jury queue)
                    </span>
                  </div>
                  {arenaPreviewUrl ? (
                    <img
                      className="arena-proof-preview"
                      src={arenaPreviewUrl}
                      alt={`Artwork proof preview${arenaPreviewName ? ` (${arenaPreviewName})` : ''}`}
                    />
                  ) : (
                    <p className="pm-policy-microcopy">Select a PNG, JPEG, or WebP file above to inspect your artwork aspect ratio before submitting.</p>
                  )}
                  <dl className="review">
                    <div><dt>Title</dt><dd><strong>{arenaDraftTitle || activeSub?.title || 'Untitled entry'}</strong></dd></div>
                    <div><dt>Challenge &amp; Brief</dt><dd>{activeReg.challenge_title}{activeReg.assigned_theme ? ` · ${activeReg.assigned_theme}` : ''}</dd></div>
                    <div><dt>Credit Line</dt><dd>{galleryPermission ? (arenaDraftCredit || fbUser.displayName || activeReg.arena_handle || 'Entrant') : 'Private only (not exhibited in gallery)'}</dd></div>
                    <div><dt>Gallery Consent</dt><dd>{galleryPermission ? 'Enabled (publishes only after final submit + approval)' : 'Private (judged in jury review only)'}</dd></div>
                    {(arenaDraftTools || activeSub?.tools_used) && (
                      <div><dt>Human Tools</dt><dd>{arenaDraftTools || activeSub?.tools_used}</dd></div>
                    )}
                  </dl>
                </aside>

                <div className="actions">
                  <button className="button primary" type="submit" value="submitted" disabled={busy}>
                    {busy ? 'Uploading…' : activeSub ? 'Submit / Update final entry' : 'Submit final entry'}
                  </button>
                  <button className="button secondary" type="submit" value="draft" disabled={busy}>
                    Save as draft
                  </button>
                </div>
                <p className="pm-policy-microcopy">
                  Replacement &amp; deadline rules: Drafts remain strictly private and editable. Final entries receive a versioned receipt and may be replaced until {deadlineText}, or until approved by moderators.
                </p>
              </form>
            )}

            {arenaMe?.notifications && arenaMe.notifications.length > 0 && (
              <div className="record-panel" data-testid="arena-notifications">
                <h3><Bell size={16} /> Notifications &amp; Email Status</h3>
                {arenaMe.notifications.map((n) => (
                  <div key={n.id} style={{ padding: '8px 0', borderBottom: '1px solid rgba(137,151,149,0.25)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
                      <strong>{n.title}</strong>
                      <span className="receipt-code">Email: {n.email_status}</span>
                    </div>
                    <p style={{ margin: '4px 0' }}>{n.body}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
        {error && <p className="error" role="alert">{error}</p>}
        {notice && <p role="status">{notice}</p>}
      </div>
    );
  }

  // ==================== SOCIETY EXAM FLOW ====================
  if (slug === 'exam') {
    const activeEnrollment = societyMe?.enrollments.find((e) => e.id === selectedEnrollmentId) ?? societyMe?.enrollments[0];
    const currentQuestion = exam?.questions[qIndex];

    return (
      <div className={exam && exam.submittedAtMs === null ? 'active-assessment' : undefined}>
        <MemberAuthPanel user={fbUser} />

        {!activeEnrollment ? (
          <div className="record-panel">
            <h2>No active application found.</h2>
            <Link className="prog-button" href="/society/register/">Apply for a course cohort</Link>
          </div>
        ) : exam?.submittedAtMs !== null && exam?.submittedAtMs !== undefined ? (
          <div className="record-panel">
            <h2>Assessment complete.</h2>
            <p>Recorded score · {exam.scorePct}% ({exam.passed ? 'Passed threshold' : 'Under review'})</p>
            <Link className="prog-button" href="/society/status/">View application status</Link>
          </div>
        ) : exam && currentQuestion ? (
          <div>
            <h2>{exam.examTitle}</h2>
            <p>
              Question {qIndex + 1} of {exam.questions.length}{' '}
              {exam.deadlineMs && (
                <time role="timer" aria-label="Time remaining" className={`exam-clock${clockSec <= 120 ? ' urgent' : ''}`}>
                  {Math.floor(clockSec / 60)}:{String(clockSec % 60).padStart(2, '0')}
                </time>
              )}
            </p>
            <nav className="exam-dots" aria-label="Exam questions">
              {exam.questions.map((qn, idx) => (
                <button
                  key={qn.id}
                  type="button"
                  aria-current={idx === qIndex}
                  data-answered={qn.selectedIndex !== null}
                  onClick={() => setQIndex(idx)}
                >
                  {idx + 1}
                </button>
              ))}
            </nav>
            <fieldset className="flow-form" disabled={Boolean(exam.deadlineMs) && clockSec === 0}>
              <legend>{currentQuestion.prompt}</legend>
              {currentQuestion.choices.map((choice, cIdx) => (
                <label className="consent" key={`${currentQuestion.id}-${cIdx}`}>
                  <input
                    type="radio"
                    name={`q-${currentQuestion.id}`}
                    checked={currentQuestion.selectedIndex === cIdx}
                    onChange={() => {
                      const prevIndex = currentQuestion.selectedIndex;
                      const targetQuestionId = currentQuestion.id;
                      setExam((prev) =>
                        prev
                          ? {
                              ...prev,
                              questions: prev.questions.map((it) =>
                                it.id === targetQuestionId ? { ...it, selectedIndex: cIdx } : it
                              ),
                            }
                          : prev
                      );
                      void runAction(async () => {
                        try {
                          const token = await fbUser.getIdToken();
                          await workerRequest('/society/exam/save', {
                            token,
                            body: { attemptId: exam.attemptId, questionId: targetQuestionId, selectedIndex: cIdx },
                          });
                          setNotice('Answer saved.');
                        } catch (err) {
                          setExam((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  questions: prev.questions.map((it) =>
                                    it.id === targetQuestionId ? { ...it, selectedIndex: prevIndex } : it
                                  ),
                                }
                              : prev
                          );
                          throw err;
                        }
                      });
                    }}
                  />
                  {choice}
                </label>
              ))}
            </fieldset>
            <div className="actions">
              <button type="button" className="button secondary" disabled={busy || qIndex === 0} onClick={() => setQIndex(qIndex - 1)}>
                Previous
              </button>
              <button type="button" className="button secondary" disabled={busy || qIndex === exam.questions.length - 1} onClick={() => setQIndex(qIndex + 1)}>
                Next
              </button>
              <button type="button" className="button primary" disabled={busy} onClick={() => setConfirmSubmit(true)}>
                Finish exam
              </button>
            </div>
            {confirmSubmit && (
              <div className="record-panel">
                <p>Submit saved answers? Attempts cannot be reopened after submission.</p>
                <button
                  type="button"
                  className="button primary"
                  disabled={busy}
                  onClick={() =>
                    void runAction(async () => {
                      const token = await fbUser.getIdToken();
                      const res = await workerRequest<{ submittedAtMs: number; scorePct: number; passed: boolean }>(
                        '/society/exam/finish',
                        { token, body: { attemptId: exam.attemptId } }
                      );
                      setExam((prev) =>
                        prev ? { ...prev, submittedAtMs: res.submittedAtMs, scorePct: res.scorePct, passed: res.passed } : prev
                      );
                      await refreshMemberData(fbUser);
                    })
                  }
                >
                  Confirm submission
                </button>
                <button type="button" className="button secondary" onClick={() => setConfirmSubmit(false)}>
                  Keep reviewing
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="record-panel">
            <h2>Entrance examination · {activeEnrollment.course_title}</h2>
            <p className="receipt-code">
              {activeEnrollment.student_handle ? `${activeEnrollment.student_handle} · ` : ''}
              {activeEnrollment.reference_code}
            </p>
            <p>Server-timed 30-question evaluation. Answers save automatically as you progress.</p>
            <button
              type="button"
              className="button primary"
              disabled={busy}
              onClick={() =>
                void runAction(async () => {
                  const token = await fbUser.getIdToken();
                  const started = await workerRequest<ExamState>('/society/exam/start', {
                    token,
                    body: { enrollmentId: activeEnrollment.id },
                  });
                  setExam(started);
                })
              }
            >
              Start or resume exam
            </button>
          </div>
        )}
        {error && <p className="error" role="alert">{error}</p>}
        {notice && <p role="status">{notice}</p>}
      </div>
    );
  }

  // ==================== SOCIETY STATUS, KEYS, PORTAL & CERTIFICATES ====================
  const activeEnrollment = societyMe?.enrollments.find((e) => e.id === selectedEnrollmentId) ?? societyMe?.enrollments[0];
  const latestExam = societyMe?.examAttempts.find((a) => a.enrollment_id === activeEnrollment?.id);
  const activeCert = societyMe?.certificates.find((c) => c.enrollment_id === activeEnrollment?.id);
  const activeNextAction = activeEnrollment?.nextAction ?? societyMe?.summary;
  const activeProgress = activeEnrollment?.progressSummary;

  const downloadPdfCertificate = async (certId: string, certNumber: string) => {
    const token = await fbUser.getIdToken();
    const { blob, filename } = await workerDownloadBlob(
      `/society/certificates/${encodeURIComponent(certId)}/pdf`,
      token
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename ?? `${certNumber}.pdf`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="member-record">
      <MemberAuthPanel user={fbUser} />

      {!activeEnrollment ? (
        <div className="record-panel" data-testid="society-next-action-card">
          <h2>{activeNextAction?.admissionHeadline ?? 'No PixelMint Society enrollments found yet.'}</h2>
          <p>{activeNextAction?.whereYouLeftOff ?? 'Apply to an open course cohort to get started.'}</p>
          <p><strong>What to do next:</strong> {activeNextAction?.nextStepTitle ?? 'Choose a course track and complete your application.'}</p>
          <Link className="prog-button" href={activeNextAction?.nextHref ?? '/society/register/'}>
            {activeNextAction?.ctaLabel ?? 'Apply for a course'}
          </Link>
        </div>
      ) : (
        <div style={{ display: 'grid', gap: 18 }}>
          {societyMe && societyMe.enrollments.length > 1 && (
            <div className="desk-tabs" aria-label="Select course enrollment">
              {societyMe.enrollments.map((enr) => (
                <button
                  key={enr.id}
                  type="button"
                  aria-pressed={enr.id === activeEnrollment.id}
                  onClick={() => setSelectedEnrollmentId(enr.id)}
                >
                  {enr.course_title}
                </button>
              ))}
            </div>
          )}

          {/* FIRST SCREEN: IMMEDIATE ANSWER FOR ADMISSION, WHERE YOU LEFT OFF, NEXT ACTION */}
          {activeNextAction && (
            <section
              className="record-panel"
              data-testid="society-next-action-card"
              style={{
                borderWidth: 2,
                borderColor: activeNextAction.admitted ? '#17b76d' : '#c6f432',
              }}
            >
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 10, alignItems: 'center' }}>
                <span className="receipt-code">
                  {activeEnrollment.student_handle ?? activeEnrollment.reference_code} · {activeNextAction.stateLabel}
                </span>
                <span className="receipt-code">
                  Admission: {activeNextAction.admitted ? 'Admitted' : 'Not yet admitted'}
                </span>
              </div>
              <h2 style={{ marginTop: 10, marginBottom: 8 }}>{activeNextAction.admissionHeadline}</h2>
              {activeNextAction.deadlineIso && (
                <p className="receipt-code" style={{ margin: '0 0 8px' }} data-testid="society-server-deadline">
                  Exam Deadline: {new Date(activeNextAction.deadlineIso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })} ({activeNextAction.deadlineIso})
                </p>
              )}
              <div className="pm-studio-resume" data-testid="society-continue-panel">
                <p style={{ margin: '0 0 6px' }}>
                  <strong>Continue where you left off:</strong> {activeNextAction.whereYouLeftOff}
                </p>
                {activeProgress && activeProgress.totalLessons > 0 && (
                  <>
                    <div className="desk-meta">
                      <span><strong>Course:</strong> {activeEnrollment.course_title}</span>
                      {(activeProgress.nextModuleTitle || activeProgress.lastModuleTitle) && (
                        <span><strong>Module:</strong> {activeProgress.nextModuleTitle ?? activeProgress.lastModuleTitle}</span>
                      )}
                      {(activeProgress.nextLessonTitle || activeProgress.lastLessonTitle) && (
                        <span><strong>Lesson:</strong> {activeProgress.nextLessonTitle ?? activeProgress.lastLessonTitle}</span>
                      )}
                      {activeProgress.lastSavedAt && (
                        <span><strong>Last saved:</strong> {new Date(activeProgress.lastSavedAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</span>
                      )}
                    </div>
                    <div className="pm-progress-track" aria-label="Course progress">
                      <div
                        className="pm-progress-fill"
                        style={{
                          width: `${Math.min(100, Math.round((activeProgress.lessonsCompleted / Math.max(1, activeProgress.totalLessons)) * 100))}%`,
                        }}
                      />
                    </div>
                    <p className="receipt-code" style={{ margin: '4px 0 0' }}>
                      Lessons: {activeProgress.lessonsCompleted}/{activeProgress.totalLessons} · Deliverables approved: {activeProgress.assessmentsApproved}/{activeProgress.assessmentsTotal}
                    </p>
                  </>
                )}
              </div>
              <p style={{ margin: '0 0 14px' }}>
                <strong>Next step:</strong> {activeNextAction.nextStepTitle}
              </p>
              <div className="actions">
                {activeCert?.status === 'Valid' &&
                (activeNextAction.nextHref === '/society/portal/#certificate' ||
                  activeNextAction.ctaLabel.toLowerCase().includes('download certificate')) ? (
                  <button
                    type="button"
                    className="prog-button"
                    onClick={() =>
                      void runAction(async () => {
                        await downloadPdfCertificate(activeCert.id, activeCert.certificate_number);
                      })
                    }
                  >
                    <Download size={15} /> {activeNextAction.ctaLabel}
                  </button>
                ) : activeNextAction.nextHref === '/society/status/#access-key' && !activeEnrollment.accessKey ? (
                  <button
                    type="button"
                    className="prog-button"
                    disabled={busy}
                    onClick={() =>
                      void runAction(async () => {
                        const token = await fbUser.getIdToken();
                        const res = await workerRequest<{ rawKey: string }>('/society/keys/recover', {
                          token,
                          body: { enrollmentId: activeEnrollment.id },
                        });
                        setRecoveredRawKey(res.rawKey);
                        setNotice('Student access key generated. Save it securely below.');
                        await refreshMemberData(fbUser);
                      })
                    }
                  >
                    <KeyRound size={15} /> {activeNextAction.ctaLabel}
                  </button>
                ) : (
                  <Link href={activeNextAction.nextHref} className="prog-button">
                    {activeNextAction.ctaLabel}
                  </Link>
                )}
              </div>
            </section>
          )}

          <div className="record-panel">
            <h2>Student Credential Kit · {activeEnrollment.course_title} ({activeEnrollment.cohort_name})</h2>
            <dl className="review">
              <div>
                <dt>Student ID</dt>
                <dd>
                  <code className="receipt-code">{activeEnrollment.student_handle ?? 'Assigning…'}</code>
                  {activeEnrollment.student_handle && (
                    <button
                      type="button"
                      className="button secondary"
                      style={{ marginLeft: 8, padding: '0.25rem 0.6rem', minHeight: 30 }}
                      onClick={() => copyCredential('Student ID', activeEnrollment.student_handle!)}
                    >
                      <Copy size={13} /> Copy
                    </button>
                  )}
                </dd>
              </div>
              <div><dt>Application Reference</dt><dd><code className="receipt-code">{activeEnrollment.reference_code}</code></dd></div>
              <div><dt>Status</dt><dd><strong>{activeEnrollment.status}</strong></dd></div>
              <div><dt>Access Key</dt><dd><code className="receipt-code">{activeEnrollment.accessKey?.maskedKey ?? 'Unlocks after approval'}</code></dd></div>
              <div><dt>Certificate</dt><dd><code className="receipt-code">{activeCert ? `${activeCert.certificate_number} (${activeCert.status})` : 'Not issued yet'}</code></dd></div>
              {typeof latestExam?.score_pct === 'number' && (
                <div><dt>Entrance Exam</dt><dd>{latestExam.score_pct}% ({latestExam.passed ? 'Passed' : 'Recorded'})</dd></div>
              )}
            </dl>
            <div className="actions">
              {activeEnrollment.status === 'Exam Pending' && (
                <Link href="/society/exam/" className="prog-button">Open entrance exam</Link>
              )}
              {slug === 'status' && ['Enrolled', 'Completed', 'Certificate Issued'].includes(activeEnrollment.status) && (
                <Link href="/society/portal/" className="prog-button">Open learning portal</Link>
              )}
            </div>
          </div>

          {slug !== 'status' && portalData && (
            <div className="record-panel" id="live-session" data-testid="society-live-session">
              <h3>Live Cohort Class Session</h3>
              {portalData.enrollment.liveMeetUrl && /^https:\/\//i.test(portalData.enrollment.liveMeetUrl) ? (
                <>
                  <p>Your private live class room is verified for your account below.</p>
                  <a href={portalData.enrollment.liveMeetUrl} target="_blank" rel="noreferrer" className="prog-button">
                    Join live cohort session
                  </a>
                </>
              ) : (
                <p>No live session link is unlocked yet. Live class URLs appear exclusively inside this authenticated portal after cohort scheduling/verification.</p>
              )}
              <p className="pm-policy-microcopy">
                Privacy notice: Private class meeting links remain inside your authenticated Student Portal and are never included in external emails.
              </p>
            </div>
          )}

          {/* Student Access Key & Lost-Key Recovery */}
          <div className="record-panel" id="access-key">
            <h3><KeyRound size={16} /> Student Access Key</h3>
            {activeEnrollment.accessKey ? (
              <p>Active key on file: <code className="receipt-code">{activeEnrollment.accessKey.maskedKey}</code></p>
            ) : (
              <p>No active key issued yet. Keys unlock after application approval.</p>
            )}
            {recoveredRawKey && (
              <div style={{ padding: 12, border: '1px solid #17b76d', borderRadius: 8, marginBottom: 10 }}>
                <strong>New Access Key (save now — shown once only):</strong>
                <div className="receipt-code" style={{ marginTop: 6 }}>{recoveredRawKey}</div>
                <button
                  type="button"
                  className="button secondary"
                  style={{ marginTop: 8 }}
                  onClick={() => void navigator.clipboard?.writeText(recoveredRawKey)}
                >
                  <Copy size={14} /> Copy key
                </button>
              </div>
            )}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
              <input
                type="password"
                placeholder="Verify existing PMS-STU key..."
                value={accessKeyInput}
                onChange={(e) => setAccessKeyInput(e.target.value)}
                style={{ maxWidth: 280 }}
              />
              <button
                type="button"
                className="button secondary"
                disabled={busy || !accessKeyInput.trim()}
                onClick={() =>
                  void runAction(async () => {
                    const token = await fbUser.getIdToken();
                    await workerRequest('/society/keys/verify', {
                      token,
                      body: { enrollmentId: activeEnrollment.id, accessKey: accessKeyInput },
                    });
                    setNotice('Access key verified cleanly.');
                  })
                }
              >
                Verify key
              </button>
              {['Approved', 'Enrolled', 'Completed', 'Certificate Issued'].includes(activeEnrollment.status) && (
                <button
                  type="button"
                  className="button primary"
                  disabled={busy}
                  onClick={() =>
                    void runAction(async () => {
                      const token = await fbUser.getIdToken();
                      const res = await workerRequest<{ rawKey: string }>('/society/keys/recover', {
                        token,
                        body: { enrollmentId: activeEnrollment.id },
                      });
                      setRecoveredRawKey(res.rawKey);
                      setNotice('Previous key revoked and replacement issued.');
                      await refreshMemberData(fbUser);
                    })
                  }
                >
                  Recover / Rotate lost key
                </button>
              )}
            </div>
            <p className="pm-policy-microcopy">
              Key recovery policy: Rotating revokes your prior key immediately and reveals a new one-time PMS-STU- key inside your signed-in account. Keys are never sent over plain email.
            </p>
          </div>

          {/* Learning Portal Content */}
          {slug !== 'status' && portalData && (
            <div style={{ display: 'grid', gap: 16 }}>
              <h3 id="curriculum">Course Modules & Lessons</h3>
              <ol className="module-list">
                {portalData.modules.map((mod) => {
                  const lessons = portalData.lessons.filter((l) => l.module_id === mod.id);
                  return (
                    <li key={mod.id}>
                      <details open>
                        <summary>{mod.position}. {mod.title}</summary>
                        {lessons.map((lesson) => {
                          const done = portalData.progress.some((p) => p.lesson_id === lesson.id && p.completed === 1);
                          return (
                            <div key={lesson.id} style={{ paddingLeft: 14, paddingBottom: 10 }}>
                              {lesson.content_md && <p>{lesson.content_md}</p>}
                              <label>
                                <input
                                  type="checkbox"
                                  checked={done}
                                  aria-busy={busy}
                                  onChange={(e) => {
                                    const checked = e.target.checked;
                                    const targetLessonId = lesson.id;
                                    const prevProgress = portalData.progress;
                                    const reqSeq = ++portalSeqRef.current;
                                    setPortalData((prev) => {
                                      if (!prev) return prev;
                                      const exists = prev.progress.some((p) => p.lesson_id === targetLessonId);
                                      const nextProg = exists
                                        ? prev.progress.map((p) =>
                                            p.lesson_id === targetLessonId ? { ...p, completed: checked ? 1 : 0 } : p
                                          )
                                        : [...prev.progress, { lesson_id: targetLessonId, completed: checked ? 1 : 0 }];
                                      return { ...prev, progress: nextProg };
                                    });
                                    void runAction(async () => {
                                      try {
                                        const token = await fbUser.getIdToken();
                                        const progRes = await workerRequest<{
                                          autoCertified?: boolean;
                                          certificate?: { certificate_number?: string } | null;
                                        }>(`/society/portal/${encodeURIComponent(activeEnrollment.id)}/progress`, {
                                          token,
                                          body: { lessonId: targetLessonId, completed: checked },
                                        });
                                        const nextPortal = await workerRequest<PortalPayload>(
                                          `/society/portal/${encodeURIComponent(activeEnrollment.id)}`,
                                          { token }
                                        );
                                        if (reqSeq === portalSeqRef.current) {
                                          setPortalData(nextPortal);
                                        }
                                        await refreshMemberData(fbUser);
                                        setNotice(
                                          progRes.autoCertified && progRes.certificate?.certificate_number
                                            ? `All requirements completed — certificate ${progRes.certificate.certificate_number} issued automatically!`
                                            : 'Learning progress updated.'
                                        );
                                      } catch (err) {
                                        if (reqSeq === portalSeqRef.current) {
                                          setPortalData((prev) => (prev ? { ...prev, progress: prevProgress } : prev));
                                        }
                                        throw err;
                                      }
                                    });
                                  }}
                                />
                                Mark lesson complete
                              </label>
                            </div>
                          );
                        })}
                      </details>
                    </li>
                  );
                })}
              </ol>

              <h3 id="assessments">Assignments & Capstone</h3>
              {portalData.assessments.map((assn) => {
                const sub = portalData.assessmentSubmissions.find((s) => s.assessment_id === assn.id);
                return (
                  <form
                    key={assn.id}
                    className="record-panel flow-form"
                    onSubmit={(e: FormEvent<HTMLFormElement>) => {
                      e.preventDefault();
                      const fd = new FormData(e.currentTarget);
                      void runAction(async () => {
                        const token = await fbUser.getIdToken();
                        await workerRequest(
                          `/society/portal/${encodeURIComponent(activeEnrollment.id)}/assessments/${encodeURIComponent(assn.id)}`,
                          {
                            token,
                            body: { projectUrl: fd.get('projectUrl'), notes: fd.get('notes') },
                          }
                        );
                        setPortalData(
                          await workerRequest<PortalPayload>(
                            `/society/portal/${encodeURIComponent(activeEnrollment.id)}`,
                            { token }
                          )
                        );
                        await refreshMemberData(fbUser);
                        setNotice(`${assn.title} submitted for reviewer feedback.`);
                      });
                    }}
                  >
                    <strong>{assn.title} ({assn.kind})</strong>
                    <p>{assn.brief}</p>
                    {sub && (
                      <div className="pm-coursework-history">
                        <div className="desk-meta">
                          <span>Status: <strong>{sub.review_status}</strong></span>
                          {sub.submitted_at && (
                            <span>Submitted: {new Date(sub.submitted_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</span>
                          )}
                          {sub.reviewed_at && (
                            <span>Reviewed: {new Date(sub.reviewed_at).toLocaleDateString('en-IN')}</span>
                          )}
                        </div>
                        {sub.project_url && (
                          <p style={{ margin: '4px 0' }}>
                            Submitted work:{' '}
                            <a className="line-link" href={sub.project_url} target="_blank" rel="noreferrer">
                              {sub.project_url}
                            </a>
                          </p>
                        )}
                        {sub.feedback && (
                          <div className={sub.review_status === 'changes_requested' ? 'pm-feedback-callout' : 'jury-citation'}>
                            <strong>{sub.review_status === 'changes_requested' ? 'What to improve:' : 'Reviewer feedback:'}</strong>{' '}
                            {sub.feedback}
                          </div>
                        )}
                      </div>
                    )}
                    <label>Project URL<input name="projectUrl" type="url" defaultValue={sub?.project_url ?? ''} /></label>
                    <label>Process notes<textarea name="notes" required defaultValue={sub?.notes ?? ''} maxLength={2500} /></label>
                    <button type="submit" className="button primary" disabled={busy}>
                      {sub ? 'Update deliverable' : 'Submit deliverable'}
                    </button>
                  </form>
                );
              })}

              {portalData.announcements.length > 0 && (
                <div className="record-panel">
                  <h3>Cohort Announcements</h3>
                  {portalData.announcements.map((a) => (
                    <div key={a.id} style={{ marginBottom: 10 }}>
                      <strong>{a.title}</strong>
                      <p style={{ margin: '4px 0 0' }}>{a.body}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Certificate Preview, Download & Registry Link */}
          {activeCert && (
            <div className="record-panel" id="certificate" data-testid="society-certificate-panel">
              <h3><Award size={16} /> Studio Graduation Credential</h3>
              <figure className="pm-cert-preview">
                <div className="pm-cert-preview-kicker">PixelMint Society · Verified Completion</div>
                <div className="pm-cert-preview-title">{activeEnrollment.course_title}</div>
                <p style={{ margin: '0.35rem 0', fontSize: '1.05rem' }}>
                  Awarded to <strong>{societyMe?.user.fullName || activeEnrollment.student_handle || 'Student'}</strong>
                </p>
                <div className="pm-cert-preview-meta">
                  <span>ID: {activeCert.certificate_number}</span>
                  <span>Status: {activeCert.status}</span>
                  <span>Issued: {String(activeCert.issued_at ?? '').slice(0, 10) || '—'}</span>
                </div>
              </figure>
              <div className="actions">
                {activeCert.status === 'Valid' && (
                  <button
                    type="button"
                    className="button primary"
                    onClick={() =>
                      void runAction(async () => {
                        await downloadPdfCertificate(activeCert.id, activeCert.certificate_number);
                      })
                    }
                  >
                    <Download size={15} /> Download PDF
                  </button>
                )}
                <Link className="button secondary" href={`/society/verify/?ref=${encodeURIComponent(activeCert.certificate_number)}`}>
                  Verify certificate
                </Link>
              </div>
              <p className="pm-policy-microcopy">
                Certificate visibility: Your PDF carries a scannable QR verification code pointing to the public registry. Revoked or rotated numbers update status automatically.
              </p>
            </div>
          )}

          {/* Notifications Inbox */}
          {societyMe && societyMe.notifications.length > 0 && (
            <div className="record-panel" data-testid="society-notifications">
              <h3><Bell size={16} /> Notifications &amp; Email Status</h3>
              {societyMe.notifications.map((n) => (
                <div key={n.id} style={{ padding: '8px 0', borderBottom: '1px solid rgba(137,151,149,0.25)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
                    <strong>{n.title}</strong>
                    {n.email_status && (
                      <span className="receipt-code" style={{ fontSize: 11 }}>
                        Email: {n.email_status === 'sent' ? 'Sent' : n.email_status === 'failed' ? 'Delivery failed' : 'Portal inbox'}
                      </span>
                    )}
                  </div>
                  <p style={{ margin: '4px 0' }}>{n.body}</p>
                  {!n.read_at && (
                    <button
                      type="button"
                      className="button secondary"
                      onClick={() =>
                        void runAction(async () => {
                          const token = await fbUser.getIdToken();
                          await workerRequest(`/society/notifications/${encodeURIComponent(n.id)}/read`, {
                            token,
                            method: 'POST',
                            body: {},
                          });
                          await refreshMemberData(fbUser);
                        })
                      }
                    >
                      Mark read
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {error && <p className="error" role="alert">{error}</p>}
      <p role="status">{busy ? 'Working…' : notice}</p>
    </div>
  );
}
