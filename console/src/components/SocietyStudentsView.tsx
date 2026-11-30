'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Award, CheckCircle2, Copy, Download, KeyRound, Send, ShieldAlert } from 'lucide-react';
import { apiDownloadBlob, apiRequest } from '../lib/api';
import type { EnrollmentDetailResponse, EnrollmentSummary } from '../lib/types';
import { useConsoleSession } from './ConsoleSessionProvider';

const STATUS_OPTIONS = [
  'Draft',
  'Submitted',
  'Under Review',
  'Information Required',
  'Exam Pending',
  'Exam Completed',
  'Approved',
  'Rejected',
  'Enrolled',
  'Completed',
  'Certificate Issued',
] as const;

export function SocietyStudentsView() {
  const { getToken, hasPermission } = useConsoleSession();
  const [rows, setRows] = useState<EnrollmentSummary[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<EnrollmentDetailResponse | null>(null);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Action states
  const [nextStatus, setNextStatus] = useState<string>('Under Review');
  const [reviewNotes, setReviewNotes] = useState('');
  const [statusReason, setStatusReason] = useState('');
  const [forceTransition, setForceTransition] = useState(false);
  const [liveMeetUrl, setLiveMeetUrl] = useState('');
  const [liveUpiVerified, setLiveUpiVerified] = useState(false);
  const [revealedKey, setRevealedKey] = useState<{ rawKey: string; maskedKey: string } | null>(null);
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeBody, setNoticeBody] = useState('');
  const [overrideReason, setOverrideReason] = useState('');
  const [overrideScore, setOverrideScore] = useState('');
  const [overridePassed, setOverridePassed] = useState(true);
  const [certOverride, setCertOverride] = useState(false);
  const [certOverrideReason, setCertOverrideReason] = useState('');

  async function fetchEnrollments() {
    setLoadingList(true);
    setErrorMsg(null);
    try {
      const qs = new URLSearchParams();
      if (statusFilter) qs.set('status', statusFilter);
      if (searchQuery.trim()) qs.set('q', searchQuery.trim());
      const query = qs.toString() ? `?${qs.toString()}` : '';
      const res = await apiRequest<{ enrollments: EnrollmentSummary[] }>(
        `/console/society/enrollments${query}`,
        getToken
      );
      setRows(res.enrollments);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load enrollments.');
    } finally {
      setLoadingList(false);
    }
  }

  async function fetchDetail(id: string) {
    setSelectedId(id);
    setLoadingDetail(true);
    setRevealedKey(null);
    setErrorMsg(null);
    try {
      const data = await apiRequest<EnrollmentDetailResponse>(
        `/console/society/enrollments/${encodeURIComponent(id)}`,
        getToken
      );
      setDetail(data);
      const currentStatus = String(data.enrollment.status ?? 'Under Review');
      setNextStatus(currentStatus);
      setReviewNotes(String(data.enrollment.review_notes ?? ''));
      setLiveMeetUrl(String(data.enrollment.live_meet_url ?? ''));
      setLiveUpiVerified(data.enrollment.live_upi_verified === 1);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load student detail.');
    } finally {
      setLoadingDetail(false);
    }
  }

  useEffect(() => {
    let active = true;
    const qs = new URLSearchParams();
    if (statusFilter) qs.set('status', statusFilter);
    if (searchQuery.trim()) qs.set('q', searchQuery.trim());
    const query = qs.toString() ? `?${qs.toString()}` : '';
    void apiRequest<{ enrollments: EnrollmentSummary[] }>(
      `/console/society/enrollments${query}`,
      getToken
    )
      .then((res) => {
        if (!active) return;
        setErrorMsg(null);
        setRows(res.enrollments);
        setLoadingList(false);
      })
      .catch((err) => {
        if (!active) return;
        setErrorMsg(err instanceof Error ? err.message : 'Failed to load enrollments.');
        setLoadingList(false);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter]);

  async function handleStatusSubmit(e: FormEvent) {
    e.preventDefault();
    if (!selectedId) return;
    setFeedbackMsg(null);
    setErrorMsg(null);
    try {
      const updatedStatus = nextStatus;
      await apiRequest(`/console/society/enrollments/${encodeURIComponent(selectedId)}/status`, getToken, {
        method: 'PATCH',
        body: JSON.stringify({
          status: updatedStatus,
          reviewNotes: reviewNotes || undefined,
          reason: statusReason || undefined,
          forceTransition,
          liveMeetUrl: liveMeetUrl || undefined,
          liveUpiVerified,
        }),
      });
      setStatusReason('');
      await Promise.all([fetchEnrollments(), fetchDetail(selectedId)]);
      setFeedbackMsg(`Enrollment updated to ${updatedStatus}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Status update failed.');
    }
  }

  async function handleIssueKey() {
    if (!selectedId) return;
    setFeedbackMsg(null);
    setErrorMsg(null);
    try {
      const res = await apiRequest<{ rawKey: string; maskedKey: string }>('/console/society/keys/issue', getToken, {
        method: 'POST',
        body: JSON.stringify({ enrollmentId: selectedId, reason: 'console_issued' }),
      });
      setRevealedKey({ rawKey: res.rawKey, maskedKey: res.maskedKey });
      setFeedbackMsg(`New key ${res.maskedKey} issued. Copy it now.`);
      await Promise.all([fetchEnrollments(), fetchDetail(selectedId)]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not issue key.');
    }
  }

  async function handleRevokeKey(keyId: string) {
    if (!selectedId) return;
    setFeedbackMsg(null);
    setErrorMsg(null);
    try {
      await apiRequest(`/console/society/keys/${encodeURIComponent(keyId)}/revoke`, getToken, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Revoked by admin via student timeline' }),
      });
      setFeedbackMsg('Access key revoked.');
      await Promise.all([fetchEnrollments(), fetchDetail(selectedId)]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Revocation failed.');
    }
  }

  async function handleExamOverride(attemptId: string) {
    if (!selectedId || !overrideReason.trim()) {
      setErrorMsg('Enter an audit reason for the exam override.');
      return;
    }
    setFeedbackMsg(null);
    setErrorMsg(null);
    try {
      await apiRequest(`/console/society/exams/attempts/${encodeURIComponent(attemptId)}/override`, getToken, {
        method: 'POST',
        body: JSON.stringify({
          passed: overridePassed,
          scorePct: overrideScore ? Number(overrideScore) : undefined,
          reason: overrideReason,
        }),
      });
      setFeedbackMsg('Exam result override recorded in audit trail.');
      setOverrideReason('');
      await Promise.all([fetchEnrollments(), fetchDetail(selectedId)]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Exam override failed.');
    }
  }

  async function handleAssessmentReview(submissionId: string, reviewStatus: 'approved' | 'changes_requested') {
    if (!selectedId) return;
    setErrorMsg(null);
    try {
      await apiRequest(`/console/society/assessments/${encodeURIComponent(submissionId)}/review`, getToken, {
        method: 'POST',
        body: JSON.stringify({ reviewStatus, feedback: `Reviewed: ${reviewStatus}` }),
      });
      setFeedbackMsg(`Coursework marked ${reviewStatus}.`);
      await fetchDetail(selectedId);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Assessment review failed.');
    }
  }

  async function handleDocumentReview(docId: string, reviewStatus: 'approved' | 'rejected') {
    if (!selectedId) return;
    try {
      await apiRequest(`/console/society/documents/${encodeURIComponent(docId)}/review`, getToken, {
        method: 'POST',
        body: JSON.stringify({ reviewStatus }),
      });
      setFeedbackMsg(`Document ${reviewStatus}.`);
      await fetchDetail(selectedId);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Document update failed.');
    }
  }

  async function handleDownloadBlob(path: string, fallbackName: string) {
    try {
      const { blob, filename } = await apiDownloadBlob(path, getToken);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename ?? fallbackName;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Download failed.');
    }
  }

  async function handleIssueCertificate() {
    if (!selectedId) return;
    setErrorMsg(null);
    setFeedbackMsg(null);
    try {
      const res = await apiRequest<{ certificateNumber: string }>('/console/society/certificates/issue', getToken, {
        method: 'POST',
        body: JSON.stringify({
          enrollmentId: selectedId,
          adminOverride: certOverride,
          overrideReason: certOverride ? certOverrideReason : undefined,
        }),
      });
      setFeedbackMsg(`Issued verified certificate ${res.certificateNumber}.`);
      await Promise.all([fetchEnrollments(), fetchDetail(selectedId)]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Certificate issuance failed.');
    }
  }

  async function handleSendNotice(e: FormEvent) {
    e.preventDefault();
    if (!selectedId) return;
    setErrorMsg(null);
    try {
      await apiRequest(`/console/society/enrollments/${encodeURIComponent(selectedId)}/notify`, getToken, {
        method: 'POST',
        body: JSON.stringify({ title: noticeTitle, body: noticeBody }),
      });
      setNoticeTitle('');
      setNoticeBody('');
      setFeedbackMsg('In-app student notification queued.');
      await fetchDetail(selectedId);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Notification failed.');
    }
  }

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      {(feedbackMsg || errorMsg) && (
        <div
          className="pm-card"
          style={{
            borderColor: errorMsg ? '#fca5a5' : '#9be0bd',
            background: errorMsg ? '#fef2f2' : '#ecfdf5',
            color: errorMsg ? '#991b1b' : '#115e38',
            padding: '12px 16px',
          }}
        >
          {errorMsg ?? feedbackMsg}
        </div>
      )}

      <section className="pm-card" style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
        <input
          className="pm-input"
          style={{ flex: '1 1 240px' }}
          placeholder="Search student ID (stu-...), name, email, reference, course..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />
        <select
          className="pm-select"
          style={{ width: 'auto', minWidth: 180 }}
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="">All Statuses</option>
          {STATUS_OPTIONS.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>
        <button type="button" className="pm-btn" onClick={() => void fetchEnrollments()}>
          Filter
        </button>
        {hasPermission('export.csv') && (
          <button
            type="button"
            className="pm-btn pm-btn-ghost"
            onClick={() => void handleDownloadBlob('/console/exports/enrollments.csv', 'pixelmint-enrollments.csv')}
          >
            <Download size={14} />
            CSV Export
          </button>
        )}
      </section>

      <div style={{ display: 'grid', gridTemplateColumns: detail ? 'minmax(300px, 1fr) minmax(360px, 1.35fr)' : '1fr', gap: 18, alignItems: 'start' }}>
        <section className="pm-card">
          <h2 style={{ marginTop: 0, fontSize: 16 }}>
            Students & Applications ({rows.length})
          </h2>
          {loadingList ? (
            <p style={{ color: 'var(--muted)' }}>Loading enrollments...</p>
          ) : rows.length === 0 ? (
            <p style={{ color: 'var(--muted)' }}>No Society records matched current filter.</p>
          ) : (
            <div className="pm-table-wrap">
              <table className="pm-table">
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>Course / Ref</th>
                    <th>Status</th>
                    <th>Exam / Key</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr
                      key={r.id}
                      onClick={() => void fetchDetail(r.id)}
                      style={{
                        cursor: 'var(--studio-leaf-action, pointer)',
                        background: selectedId === r.id ? 'var(--stock)' : undefined,
                      }}
                    >
                      <td>
                        <div style={{ fontWeight: 600 }}>{r.full_name ?? 'Unnamed'}</div>
                        <div style={{ fontSize: 12, color: 'var(--muted)' }}>{r.email}</div>
                      </td>
                      <td>
                        <div>{r.course_title}</div>
                        <div className="pm-mono" style={{ fontSize: 11.5, color: 'var(--muted)' }}>
                          {r.student_handle ? `${r.student_handle} · ` : ''}
                          {r.reference_code}
                        </div>
                      </td>
                      <td>
                        <span className="pm-badge">{r.status}</span>
                      </td>
                      <td className="pm-mono" style={{ fontSize: 12 }}>
                        <div>{r.latest_exam_score !== null ? `${r.latest_exam_score}%` : '—'}</div>
                        <div style={{ color: 'var(--muted)' }}>{r.maskedKey ?? 'No active key'}</div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {detail && (
          <section className="pm-card" style={{ display: 'grid', gap: 18 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
              <div>
                <div className="pm-mono" style={{ fontSize: 11.5, color: 'var(--muted)', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span>{String(detail.enrollment.student_handle ?? 'No Student ID')}</span>
                  {typeof detail.enrollment.student_handle === 'string' && detail.enrollment.student_handle && (
                    <button
                      type="button"
                      className="pm-btn pm-btn-ghost"
                      style={{ padding: '2px 7px', fontSize: 11 }}
                      onClick={() => {
                        const handle = String(detail.enrollment.student_handle);
                        void navigator.clipboard?.writeText(handle);
                        setFeedbackMsg(`Copied ${handle}`);
                      }}
                    >
                      <Copy size={11} />
                    </button>
                  )}
                  <span>· {String(detail.enrollment.reference_code ?? '')}</span>
                </div>
                <h2 style={{ margin: '2px 0 0', fontSize: 20 }}>
                  {String(detail.enrollment.full_name ?? detail.enrollment.email ?? '')}
                </h2>
                <div style={{ fontSize: 13, color: 'var(--muted)' }}>
                  {String(detail.enrollment.email ?? '')} · {String(detail.enrollment.course_title ?? '')} ({String(detail.enrollment.cohort_name ?? '')})
                </div>
              </div>
              <span className="pm-badge pm-badge-ok">{String(detail.enrollment.status ?? '')}</span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
              <div style={{ padding: 10, borderRadius: 10, background: 'var(--stock)', border: '1px solid var(--line)' }}>
                <div style={{ fontSize: 11, color: 'var(--muted)' }}>Student ID</div>
                <div className="pm-mono" style={{ fontSize: 12.5, fontWeight: 600 }}>
                  {String(detail.enrollment.student_handle ?? 'Pending')}
                </div>
              </div>
              <div style={{ padding: 10, borderRadius: 10, background: 'var(--stock)', border: '1px solid var(--line)' }}>
                <div style={{ fontSize: 11, color: 'var(--muted)' }}>Application Ref</div>
                <div className="pm-mono" style={{ fontSize: 12.5, fontWeight: 600 }}>
                  {String(detail.enrollment.reference_code ?? '—')}
                </div>
              </div>
              <div style={{ padding: 10, borderRadius: 10, background: 'var(--stock)', border: '1px solid var(--line)' }}>
                <div style={{ fontSize: 11, color: 'var(--muted)' }}>Active Access Key</div>
                <div className="pm-mono" style={{ fontSize: 12.5, fontWeight: 600 }}>
                  {detail.accessKeys.find((k) => k.status === 'active')?.maskedKey ?? 'None active'}
                </div>
              </div>
              <div style={{ padding: 10, borderRadius: 10, background: 'var(--stock)', border: '1px solid var(--line)' }}>
                <div style={{ fontSize: 11, color: 'var(--muted)' }}>Certificate</div>
                <div className="pm-mono" style={{ fontSize: 12.5, fontWeight: 600 }}>
                  {detail.certificate ? `${detail.certificate.certificate_number} (${detail.certificate.status})` : 'Not issued'}
                </div>
              </div>
            </div>

            {loadingDetail && <div style={{ fontSize: 13, color: 'var(--muted)' }}>Refreshing timeline...</div>}

            {revealedKey && (
              <div style={{ padding: 14, borderRadius: 10, background: '#ecfdf5', border: '1px solid #17b76d', display: 'grid', gap: 8 }}>
                <div style={{ fontWeight: 700, color: '#11281d', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <KeyRound size={15} />
                  One-Time Plaintext Access Key (Copy & Send Securely)
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <code className="pm-mono" style={{ fontSize: 13, wordBreak: 'break-all', flex: 1 }}>
                    {revealedKey.rawKey}
                  </code>
                  <button
                    type="button"
                    className="pm-btn pm-btn-lime"
                    onClick={() => void navigator.clipboard?.writeText(revealedKey.rawKey)}
                  >
                    <Copy size={14} />
                    Copy
                  </button>
                </div>
              </div>
            )}

            {/* Status Transition Control */}
            <form onSubmit={(e) => void handleStatusSubmit(e)} style={{ display: 'grid', gap: 10, padding: 14, background: 'var(--stock)', borderRadius: 12 }}>
              <strong style={{ fontSize: 13.5 }}>Application Review & Cohort Status</strong>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <select className="pm-select" value={nextStatus} onChange={(e) => setNextStatus(e.target.value)}>
                  {STATUS_OPTIONS.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
                <input
                  className="pm-input"
                  placeholder="Reason / student feedback note"
                  value={statusReason}
                  onChange={(e) => setStatusReason(e.target.value)}
                />
              </div>
              <input
                className="pm-input"
                placeholder="Internal reviewer notes"
                value={reviewNotes}
                onChange={(e) => setReviewNotes(e.target.value)}
              />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 10, alignItems: 'center' }}>
                <input
                  className="pm-input"
                  placeholder="Live cohort meet URL (optional)"
                  value={liveMeetUrl}
                  onChange={(e) => setLiveMeetUrl(e.target.value)}
                />
                <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 13 }}>
                  <input type="checkbox" checked={liveUpiVerified} onChange={(e) => setLiveUpiVerified(e.target.checked)} />
                  UPI Verified
                </label>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                {hasPermission('audit.read') ? (
                  <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 12.5 }}>
                    <input type="checkbox" checked={forceTransition} onChange={(e) => setForceTransition(e.target.checked)} />
                    Admin Force Transition
                  </label>
                ) : (
                  <span />
                )}
                <button type="submit" className="pm-btn">
                  Update Enrollment Status
                </button>
              </div>
            </form>

            {/* Documents & Access Keys */}
            <div style={{ display: 'grid', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong style={{ fontSize: 14 }}>Student Access Keys</strong>
                {hasPermission('society.keys') && (
                  <button type="button" className="pm-btn pm-btn-lime" onClick={() => void handleIssueKey()}>
                    <KeyRound size={14} />
                    Issue / Reissue Key
                  </button>
                )}
              </div>
              {detail.accessKeys.length === 0 ? (
                <div style={{ fontSize: 13, color: 'var(--muted)' }}>No access keys issued yet.</div>
              ) : (
                detail.accessKeys.map((k) => (
                  <div
                    key={k.id}
                    style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 10, border: '1px solid var(--line)', borderRadius: 10 }}
                  >
                    <div>
                      <code className="pm-mono">{k.maskedKey}</code>{' '}
                      <span className={`pm-badge ${k.status === 'active' ? 'pm-badge-ok' : 'pm-badge-danger'}`}>
                        {k.status}
                      </span>
                      <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>
                        {k.key_algorithm} · {k.issued_at.slice(0, 10)}
                      </div>
                    </div>
                    {k.status === 'active' && hasPermission('society.keys') && (
                      <button type="button" className="pm-btn pm-btn-danger" onClick={() => void handleRevokeKey(k.id)}>
                        Revoke
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>

            {/* Uploaded Documents */}
            {detail.documents.length > 0 && (
              <div style={{ display: 'grid', gap: 8 }}>
                <strong style={{ fontSize: 14 }}>Uploaded Application Documents</strong>
                {detail.documents.map((doc) => (
                  <div
                    key={doc.id}
                    style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8, padding: 10, border: '1px solid var(--line)', borderRadius: 10 }}
                  >
                    <div>
                      <div style={{ fontSize: 13.5, fontWeight: 500 }}>{doc.original_filename}</div>
                      <div className="pm-mono" style={{ fontSize: 11.5, color: 'var(--muted)' }}>
                        {doc.mime_type} · {Math.round(doc.size_bytes / 1024)} KB · {doc.review_status}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        type="button"
                        className="pm-btn pm-btn-ghost"
                        onClick={() =>
                          void handleDownloadBlob(
                            `/society/applications/${encodeURIComponent(selectedId!)}/documents/${encodeURIComponent(doc.id)}`,
                            doc.original_filename
                          )
                        }
                      >
                        <Download size={13} />
                        Open
                      </button>
                      <button type="button" className="pm-btn" onClick={() => void handleDocumentReview(doc.id, 'approved')}>
                        Approve
                      </button>
                      <button type="button" className="pm-btn pm-btn-danger" onClick={() => void handleDocumentReview(doc.id, 'rejected')}>
                        Reject
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Entrance Exams & Override */}
            {detail.examAttempts.length > 0 && (
              <div style={{ display: 'grid', gap: 10 }}>
                <strong style={{ fontSize: 14 }}>Entrance Exam Attempts</strong>
                {detail.examAttempts.map((att) => (
                  <div key={att.id} style={{ padding: 12, border: '1px solid var(--line)', borderRadius: 10, display: 'grid', gap: 8 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span className="pm-mono">Attempt #{att.attempt_no}</span>
                      <span className={`pm-badge ${att.passed === 1 ? 'pm-badge-ok' : 'pm-badge-warn'}`}>
                        {att.score_pct !== null ? `${att.score_pct}% (${att.passed ? 'Passed' : 'Not passed'})` : 'In progress'}
                      </span>
                    </div>
                    {hasPermission('society.exam.override') && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                        <input
                          className="pm-input"
                          style={{ width: 90 }}
                          type="number"
                          placeholder="Score %"
                          value={overrideScore}
                          onChange={(e) => setOverrideScore(e.target.value)}
                        />
                        <select
                          className="pm-select"
                          style={{ width: 'auto' }}
                          value={overridePassed ? 'pass' : 'fail'}
                          onChange={(e) => setOverridePassed(e.target.value === 'pass')}
                        >
                          <option value="pass">Mark Passed</option>
                          <option value="fail">Mark Failed</option>
                        </select>
                        <input
                          className="pm-input"
                          style={{ flex: 1 }}
                          placeholder="Audited override reason..."
                          value={overrideReason}
                          onChange={(e) => setOverrideReason(e.target.value)}
                        />
                        <button type="button" className="pm-btn pm-btn-ghost" onClick={() => void handleExamOverride(att.id)}>
                          <ShieldAlert size={13} />
                          Override
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Assessments & Progress */}
            <div style={{ display: 'grid', gap: 8 }}>
              <strong style={{ fontSize: 14 }}>
                Learning Progress ({detail.learningProgress.filter((l) => l.completed === 1).length} completed lessons) & Assessments
              </strong>
              {detail.assessmentSubmissions.map((sub) => (
                <div key={sub.id} style={{ padding: 10, border: '1px solid var(--line)', borderRadius: 10, display: 'grid', gap: 6 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong>{sub.assessment_title} ({sub.kind})</strong>
                    <span className="pm-badge">{sub.review_status}</span>
                  </div>
                  <div style={{ fontSize: 13 }}>{sub.notes}</div>
                  {sub.project_url && (
                    <a href={sub.project_url} target="_blank" rel="noreferrer" style={{ fontSize: 12.5, color: 'var(--deep-mint)' }}>
                      {sub.project_url}
                    </a>
                  )}
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button type="button" className="pm-btn" onClick={() => void handleAssessmentReview(sub.id, 'approved')}>
                      <CheckCircle2 size={13} />
                      Approve Deliverable
                    </button>
                    <button type="button" className="pm-btn pm-btn-ghost" onClick={() => void handleAssessmentReview(sub.id, 'changes_requested')}>
                      Request Changes
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Certificate Section */}
            <div style={{ padding: 14, borderRadius: 12, border: '1px solid var(--line)', display: 'grid', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong style={{ fontSize: 14, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Award size={16} />
                  Certificate Status
                </strong>
                {detail.certificate ? (
                  <button
                    type="button"
                    className="pm-btn pm-btn-lime"
                    onClick={() =>
                      void handleDownloadBlob(
                        `/society/certificates/${encodeURIComponent(detail.certificate!.id)}/pdf`,
                        `${detail.certificate!.certificate_number}.pdf`
                      )
                    }
                  >
                    <Download size={14} />
                    Download PDF ({detail.certificate.certificate_number})
                  </button>
                ) : (
                  hasPermission('society.certificates') && (
                    <button type="button" className="pm-btn" onClick={() => void handleIssueCertificate()}>
                      Issue Certificate
                    </button>
                  )
                )}
              </div>
              {!detail.certificate && hasPermission('audit.read') && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', fontSize: 12.5 }}>
                  <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    <input type="checkbox" checked={certOverride} onChange={(e) => setCertOverride(e.target.checked)} />
                    Override incomplete completion checks
                  </label>
                  {certOverride && (
                    <input
                      className="pm-input"
                      style={{ flex: 1 }}
                      placeholder="Mandatory override audit reason"
                      value={certOverrideReason}
                      onChange={(e) => setCertOverrideReason(e.target.value)}
                    />
                  )}
                </div>
              )}
            </div>

            {/* Direct Notice */}
            <form onSubmit={(e) => void handleSendNotice(e)} style={{ display: 'grid', gap: 8, padding: 14, background: 'var(--stock)', borderRadius: 12 }}>
              <strong style={{ fontSize: 13.5 }}>Send In-App Notification to Student</strong>
              <input
                className="pm-input"
                required
                placeholder="Notification heading"
                value={noticeTitle}
                onChange={(e) => setNoticeTitle(e.target.value)}
              />
              <textarea
                className="pm-textarea"
                required
                rows={2}
                placeholder="Message shown inside student's PixelMint Society dashboard..."
                value={noticeBody}
                onChange={(e) => setNoticeBody(e.target.value)}
              />
              <button type="submit" className="pm-btn" style={{ justifySelf: 'start' }}>
                <Send size={14} />
                Send Notice
              </button>
            </form>
          </section>
        )}
      </div>
    </div>
  );
}
