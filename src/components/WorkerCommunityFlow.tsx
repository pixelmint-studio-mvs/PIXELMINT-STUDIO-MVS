'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import { Award, Bell, Copy, Download, KeyRound } from 'lucide-react';
import { subscribeFirebaseAuth } from '@/lib/firebase-client';
import { BriefReveal, Registration } from './programmes/Registration';
import { MemberAuthPanel } from './programmes/MemberAuthPanel';
import { workerDownloadBlob, workerRequest } from './programmes/client-api';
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

interface SocietyMePayload {
  user: { id: string; email: string; emailVerified: boolean; fullName: string };
  enrollments: Array<{
    id: string;
    reference_code: string;
    student_handle: string | null;
    course_id: string;
    cohort_id: string;
    status: string;
    course_title: string;
    cohort_name: string;
    live_meet_url: string | null;
    accessKey: { id: string; maskedKey: string; issuedAt: string; legacy: boolean } | null;
  }>;
  examAttempts: Array<{
    id: string;
    enrollment_id: string;
    attempt_no: number;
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
    assigned_theme: string | null;
    assigned_prompt: string | null;
    status: string;
  }>;
  submissions: Array<{
    id: string;
    registration_id: string;
    title: string;
    moderation_status: string;
    public_gallery_slug: string | null;
  }>;
  reviews: Array<{ id: string; submission_id: string; decision: string; notes: string | null; created_at: string }>;
  results: Array<{ id: string; placement_label: string; award_category: string | null }>;
}

export function WorkerCommunityFlow({ path }: { path: string }) {
  const arena = path.startsWith('arena');
  const slug = path.split('/').pop()!;
  const router = useRouter();

  const [fbUser, setFbUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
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
  const pendingRef = useRef(false);

  useEffect(() => {
    const unsub = subscribeFirebaseAuth((u) => {
      setFbUser(u);
      setAuthReady(true);
    });
    return unsub;
  }, []);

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

  // Load unlocked learning portal details when enrollment is selected
  useEffect(() => {
    if (arena || !fbUser || !selectedEnrollmentId || (slug !== 'portal' && slug !== 'status')) {
      return;
    }
    const target = societyMe?.enrollments.find((e) => e.id === selectedEnrollmentId);
    if (!target || !['Enrolled', 'Completed', 'Certificate Issued'].includes(target.status)) {
      return;
    }
    let active = true;
    void fbUser
      .getIdToken()
      .then((token) => workerRequest<PortalPayload>(`/society/portal/${encodeURIComponent(selectedEnrollmentId)}`, { token }))
      .then((res) => {
        if (active) setPortalData(res);
      })
      .catch(() => {
        // Locked/pending status keeps portal section closed.
      });
    return () => {
      active = false;
    };
  }, [arena, fbUser, selectedEnrollmentId, slug, societyMe?.enrollments]);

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
        consentAccepted: true,
        honestyAccepted: Boolean(data.testConsent),
        turnstileToken: data['cf-turnstile-response'],
      },
    });
    if (docFile) {
      const fd = new FormData();
      fd.set('file', docFile);
      await workerRequest(`/society/applications/${encodeURIComponent(res.enrollment.id)}/documents`, {
        token,
        body: fd,
      });
    }
    setAppSubmittedId(res.enrollment.id);
    setAppReceipt({
      id: res.enrollment.id,
      referenceCode: res.enrollment.reference_code,
      studentHandle: res.enrollment.student_handle ?? null,
    });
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
        rulesAccepted: true,
        disclosureAccepted: true,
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
          <dl className="review" aria-live="polite">
            {Object.entries(certResult).map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{String(v ?? '—')}</dd>
              </div>
            ))}
          </dl>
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
      <div>
        <MemberAuthPanel
          user={null}
          title={arena ? 'Sign in to enter AI Creative Arena' : 'Sign in to PixelMint Society'}
          subtitle="Sign in with Email/Password or Google to access applications, entrance exams, keys, certificates, or Arena briefs."
          onAuthChange={() => void refreshMemberData(null)}
        />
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
    return (
      <div>
        <MemberAuthPanel user={fbUser} />
        {!activeReg ? (
          <div className="record-panel">
            <h2>No Arena challenge registration found.</h2>
            <p>Register for an open challenge first to receive your Arena ID and assigned brief.</p>
            <Link className="prog-button" href="/arena/register/">Register for Arena</Link>
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 18 }}>
            <div className="record-panel">
              <h3>Arena Entrant Pass · {activeReg.challenge_title}</h3>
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
                <div><dt>Entry Status</dt><dd><strong>{activeSub ? activeSub.moderation_status : activeReg.status}</strong></dd></div>
                {activeResult && (
                  <div>
                    <dt>Published Award</dt>
                    <dd><strong>{activeResult.placement_label}</strong>{activeResult.award_category ? ` · ${activeResult.award_category}` : ''}</dd>
                  </div>
                )}
              </dl>
            </div>

            {activeReg.assigned_theme && (
              <div className="record-panel">
                <h3>Assigned Brief · {activeReg.assigned_theme}</h3>
                <p>{activeReg.assigned_prompt}</p>
              </div>
            )}

            {activeSub && (
              <div className="record-panel">
                <h3>Current Submission · {activeSub.title}</h3>
                <p>Moderation status: <strong>{activeSub.moderation_status}</strong></p>
                {activeReview?.notes && <p>Jury note: {activeReview.notes}</p>}
                {activeSub.moderation_status === 'approved' && (
                  <Link href="/arena/gallery/" className="prog-button">View Arena gallery</Link>
                )}
              </div>
            )}

            {(!activeSub || activeSub.moderation_status !== 'approved') && (
              <form
                className="flow-form"
                onSubmit={(e: FormEvent<HTMLFormElement>) => {
                  e.preventDefault();
                  const fd = new FormData(e.currentTarget);
                  const artwork = fd.get('file');
                  if (!(artwork instanceof File) || artwork.size > 5 * 1024 * 1024) {
                    setError('Select a PNG, JPEG, or WebP image under 5 MB.');
                    return;
                  }
                  fd.set('registrationId', activeReg.id);
                  fd.set('originalityConfirmed', 'true');
                  fd.set('galleryPermission', galleryPermission ? 'true' : 'false');
                  void runAction(async () => {
                    const token = await fbUser.getIdToken();
                    await workerRequest('/arena/submit', { token, body: fd });
                    setNotice('Artwork uploaded securely and queued for moderation.');
                    await refreshMemberData(fbUser);
                  });
                }}
              >
                <label>Submission title<input name="title" required maxLength={160} /></label>
                <label>Description & creative process<textarea name="description" required maxLength={2500} /></label>
                <label>AI assistance disclosure<input name="aiDisclosure" required maxLength={1500} /></label>
                <label>Reference URL (optional)<input name="referenceUrl" type="url" maxLength={400} /></label>
                <label>Artwork · PNG, JPEG, WebP up to 5 MB<input name="file" type="file" required accept="image/png,image/jpeg,image/webp" /></label>
                <label className="consent">
                  <input type="checkbox" required />I confirm I created this work and hold the rights to submit it.
                </label>
                <label className="consent">
                  <input type="checkbox" checked={galleryPermission} onChange={(e) => setGalleryPermission(e.target.checked)} />
                  Allow exhibition in the public Arena gallery if approved.
                </label>
                {galleryPermission && (
                  <label>
                    Public display credit (name or {activeReg.arena_handle ?? 'Arena ID'})
                    <input
                      name="displayCredit"
                      required
                      maxLength={100}
                      defaultValue={fbUser.displayName ?? activeReg.arena_handle ?? ''}
                    />
                  </label>
                )}
                <button className="button primary" disabled={busy}>
                  {busy ? 'Uploading…' : activeSub ? 'Resubmit artwork' : 'Submit artwork'}
                </button>
              </form>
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
            <fieldset className="flow-form" disabled={busy || (Boolean(exam.deadlineMs) && clockSec === 0)}>
              <legend>{currentQuestion.prompt}</legend>
              {currentQuestion.choices.map((choice, cIdx) => (
                <label className="consent" key={`${currentQuestion.id}-${cIdx}`}>
                  <input
                    type="radio"
                    name={`q-${currentQuestion.id}`}
                    checked={currentQuestion.selectedIndex === cIdx}
                    onChange={() =>
                      void runAction(async () => {
                        const token = await fbUser.getIdToken();
                        await workerRequest('/society/exam/save', {
                          token,
                          body: { attemptId: exam.attemptId, questionId: currentQuestion.id, selectedIndex: cIdx },
                        });
                        setExam((prev) =>
                          prev
                            ? {
                                ...prev,
                                questions: prev.questions.map((it) =>
                                  it.id === currentQuestion.id ? { ...it, selectedIndex: cIdx } : it
                                ),
                              }
                            : prev
                        );
                        setNotice('Answer saved.');
                      })
                    }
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

  return (
    <div className="member-record">
      <MemberAuthPanel user={fbUser} />

      {!activeEnrollment ? (
        <div className="record-panel">
          <h2>No PixelMint Society enrollments found for this account yet.</h2>
          <p>Apply to an open course cohort to get started.</p>
          <Link className="prog-button" href="/society/register/">Apply for a course</Link>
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
              {slug !== 'status' &&
                portalData?.enrollment.liveMeetUrl &&
                /^https:\/\//i.test(portalData.enrollment.liveMeetUrl) && (
                  <a href={portalData.enrollment.liveMeetUrl} target="_blank" rel="noreferrer" className="button secondary">
                    Open live cohort session
                  </a>
                )}
            </div>
          </div>

          {/* Student Access Key & Lost-Key Recovery */}
          <div className="record-panel">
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
          </div>

          {/* Learning Portal Content */}
          {slug !== 'status' && portalData && (
            <div style={{ display: 'grid', gap: 16 }}>
              <h3>Course Modules & Lessons</h3>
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
                                  disabled={busy}
                                  onChange={(e) => {
                                    const checked = e.target.checked;
                                    void runAction(async () => {
                                      const token = await fbUser.getIdToken();
                                      await workerRequest(`/society/portal/${encodeURIComponent(activeEnrollment.id)}/progress`, {
                                        token,
                                        body: { lessonId: lesson.id, completed: checked },
                                      });
                                      const nextPortal = await workerRequest<PortalPayload>(
                                        `/society/portal/${encodeURIComponent(activeEnrollment.id)}`,
                                        { token }
                                      );
                                      setPortalData(nextPortal);
                                      setNotice('Learning progress updated.');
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

              <h3>Assignments & Capstone</h3>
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
                        setNotice(`${assn.title} submitted for reviewer feedback.`);
                      });
                    }}
                  >
                    <strong>{assn.title} ({assn.kind})</strong>
                    <p>{assn.brief}</p>
                    {sub && (
                      <p>Review status: <strong>{sub.review_status}</strong> {sub.feedback ? `— ${sub.feedback}` : ''}</p>
                    )}
                    <label>Project URL<input name="projectUrl" type="url" defaultValue={sub?.project_url ?? ''} /></label>
                    <label>Process notes<textarea name="notes" required defaultValue={sub?.notes ?? ''} maxLength={2500} /></label>
                    <button className="button primary" disabled={busy}>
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

          {/* Certificate Download & Registry Link */}
          {activeCert && (
            <div className="record-panel">
              <h3><Award size={16} /> Verified Certificate</h3>
              <p className="receipt-code">{activeCert.certificate_number} · {activeCert.status}</p>
              <div className="actions">
                {activeCert.status === 'Valid' && (
                  <button
                    type="button"
                    className="button primary"
                    onClick={() =>
                      void runAction(async () => {
                        const token = await fbUser.getIdToken();
                        const { blob, filename } = await workerDownloadBlob(
                          `/society/certificates/${encodeURIComponent(activeCert.id)}/pdf`,
                          token
                        );
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = filename ?? `${activeCert.certificate_number}.pdf`;
                        a.click();
                        URL.revokeObjectURL(url);
                      })
                    }
                  >
                    <Download size={15} /> Download Certificate PDF
                  </button>
                )}
                <Link className="button secondary" href={`/society/verify/?ref=${encodeURIComponent(activeCert.certificate_number)}`}>
                  Verify online
                </Link>
              </div>
            </div>
          )}

          {/* Notifications Inbox */}
          {societyMe && societyMe.notifications.length > 0 && (
            <div className="record-panel">
              <h3><Bell size={16} /> Notifications</h3>
              {societyMe.notifications.map((n) => (
                <div key={n.id} style={{ padding: '8px 0', borderBottom: '1px solid rgba(137,151,149,0.25)' }}>
                  <strong>{n.title}</strong>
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
