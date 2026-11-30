'use client';

import { useEffect, useState } from 'react';
import { apiRequest } from '../lib/api';
import { useConsoleSession } from './ConsoleSessionProvider';

interface InquiryRow {
  id: string;
  status: string;
  createdAt: string;
  payload: Record<string, unknown>;
}

interface TalentRow {
  reference: string;
  received: string;
  delivery: string;
  attempts: number;
  reviewed: number;
  envelopeFormat?: 'sealed_v1' | 'legacy_plaintext';
}

interface DecryptedTalentView {
  reference: string;
  payload: {
    roleTitle: string;
    name: string;
    email: string;
    portfolioUrl: string;
    note?: string;
    submittedAt?: string;
  };
}

interface OutboxRow {
  id: string;
  idempotency_key: string;
  recipient_email: string;
  recipient_type: string;
  programme: string;
  template_name: string;
  subject: string;
  text_body: string;
  html_body: string;
  reply_to: string;
  status: string;
  attempts: number;
  last_error: string | null;
  created_at: string;
  sent_at: string | null;
}

export function InquiriesTalentView() {
  const { getToken, hasPermission } = useConsoleSession();
  const [inquiries, setInquiries] = useState<InquiryRow[]>([]);
  const [talent, setTalent] = useState<TalentRow[]>([]);
  const [legacyPlaintextRefs, setLegacyPlaintextRefs] = useState<string[]>([]);
  const [decryptedTalent, setDecryptedTalent] = useState<DecryptedTalentView | null>(null);
  const [outbox, setOutbox] = useState<OutboxRow[]>([]);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function loadAll() {
    try {
      const [inqRes, talRes, outRes] = await Promise.all([
        apiRequest<{ inquiries: InquiryRow[] }>('/console/cms/inquiries', getToken),
        apiRequest<{ applications: TalentRow[]; legacyPlaintextReferences?: string[] }>('/console/cms/talent', getToken),
        apiRequest<{ entries: OutboxRow[] }>('/console/emails/outbox', getToken),
      ]);
      setErr(null);
      setInquiries(inqRes.inquiries);
      setTalent(talRes.applications);
      setLegacyPlaintextRefs(talRes.legacyPlaintextReferences ?? []);
      setOutbox(outRes.entries);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to load inbox records.');
    }
  }

  useEffect(() => {
    let active = true;
    void Promise.all([
      apiRequest<{ inquiries: InquiryRow[] }>('/console/cms/inquiries', getToken),
      apiRequest<{ applications: TalentRow[]; legacyPlaintextReferences?: string[] }>('/console/cms/talent', getToken),
      apiRequest<{ entries: OutboxRow[] }>('/console/emails/outbox', getToken),
    ])
      .then(([inqRes, talRes, outRes]) => {
        if (!active) return;
        setErr(null);
        setInquiries(inqRes.inquiries);
        setTalent(talRes.applications);
        setLegacyPlaintextRefs(talRes.legacyPlaintextReferences ?? []);
        setOutbox(outRes.entries);
      })
      .catch((e) => {
        if (!active) return;
        setErr(e instanceof Error ? e.message : 'Failed to load inbox records.');
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleDecryptTalent(reference: string) {
    setErr(null);
    try {
      const res = await apiRequest<DecryptedTalentView>(
        `/console/cms/talent/${encodeURIComponent(reference)}/decrypt`,
        getToken,
        { method: 'POST', body: JSON.stringify({}) }
      );
      setDecryptedTalent({ reference: res.reference, payload: res.payload });
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to decrypt sealed talent envelope.');
    }
  }

  async function handleRetryOutbox(outboxId: string) {
    setErr(null);
    try {
      const res = await apiRequest<{ status: string }>(
        `/console/emails/outbox/${encodeURIComponent(outboxId)}/retry`,
        getToken,
        { method: 'POST', body: JSON.stringify({}) }
      );
      setStatusMsg(`Outbox retry finished with status: ${res.status}`);
      await loadAll();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Retry failed.');
    }
  }

  async function updateInquiryStatus(id: string, status: string) {
    await apiRequest(`/console/cms/inquiries/${encodeURIComponent(id)}`, getToken, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    await loadAll();
  }

  async function toggleTalentReviewed(t: TalentRow) {
    await apiRequest(`/console/cms/talent/${encodeURIComponent(t.reference)}`, getToken, {
      method: 'PATCH',
      body: JSON.stringify({ reviewed: t.reviewed !== 1 }),
    });
    await loadAll();
  }

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      {err && <div className="pm-card" style={{ color: '#991b1b' }}>{err}</div>}

      <section className="pm-card">
        <h2 style={{ marginTop: 0, fontSize: 17 }}>Project & Contact Inquiries ({inquiries.length})</h2>
        {inquiries.length === 0 ? (
          <p style={{ color: 'var(--muted)' }}>No contact inquiries submitted yet.</p>
        ) : (
          <div className="pm-table-wrap">
            <table className="pm-table">
              <thead>
                <tr>
                  <th>Contact</th>
                  <th>Scope / Message</th>
                  <th>Received</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {inquiries.map((inq) => (
                  <tr key={inq.id}>
                    <td>
                      <strong>{String(inq.payload.name ?? '')}</strong>
                      <div style={{ fontSize: 12, color: 'var(--muted)' }}>{String(inq.payload.email ?? '')}</div>
                    </td>
                    <td style={{ fontSize: 13 }}>
                      <div>{String(inq.payload.service ?? 'General')}</div>
                      <div style={{ color: 'var(--muted)' }}>{String(inq.payload.message ?? '')}</div>
                    </td>
                    <td className="pm-mono" style={{ fontSize: 12 }}>{inq.createdAt.slice(0, 10)}</td>
                    <td>
                      <select
                        className="pm-select"
                        style={{ width: 'auto' }}
                        value={inq.status}
                        onChange={(e) => void updateInquiryStatus(inq.id, e.target.value)}
                      >
                        <option value="new">new</option>
                        <option value="in_progress">in_progress</option>
                        <option value="closed">closed</option>
                        <option value="archived">archived</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="pm-card">
        <h2 style={{ marginTop: 0, fontSize: 17 }}>Transactional Email Outbox ({outbox.length})</h2>
        <p style={{ marginTop: 0, fontSize: 13, color: 'var(--muted)' }}>
          HTML + plain-text studio &amp; member emails with idempotency keys, Reply-To pixelmintstudiomvs@gmail.com, and delivery retry tracking.
        </p>
        {statusMsg && <p style={{ fontSize: 13, color: '#115e38' }}>{statusMsg}</p>}
        {outbox.length === 0 ? (
          <p style={{ color: 'var(--muted)' }}>No transactional emails recorded yet.</p>
        ) : (
          <div className="pm-table-wrap">
            <table className="pm-table">
              <thead>
                <tr>
                  <th>Programme / Template</th>
                  <th>Recipient &amp; Subject</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {outbox.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <span className="pm-badge">{row.programme}</span>
                      <div className="pm-mono" style={{ fontSize: 11, color: 'var(--muted)', marginTop: 4 }}>
                        {row.template_name} · {row.created_at.slice(0, 16)}
                      </div>
                    </td>
                    <td>
                      <strong>{row.subject}</strong>
                      <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                        To: {row.recipient_email} · Reply-To: {row.reply_to}
                      </div>
                      {row.last_error && (
                        <div style={{ fontSize: 11.5, color: '#991b1b', marginTop: 3 }}>
                          Error: {row.last_error}
                        </div>
                      )}
                      {previewId === row.id && (
                        <div style={{ marginTop: 10, display: 'grid', gap: 10, maxWidth: 620 }}>
                          <div>
                            <div style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.06em', opacity: 0.75, marginBottom: 4 }}>
                              Rendered HTML Email Preview
                            </div>
                            <iframe
                              title={`HTML preview for ${row.subject}`}
                              sandbox=""
                              srcDoc={row.html_body}
                              style={{
                                width: '100%',
                                minHeight: 280,
                                border: '1px solid rgba(137, 151, 149, 0.35)',
                                borderRadius: 8,
                                background: '#f5f5e9',
                              }}
                            />
                          </div>
                          <div>
                            <div style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.06em', opacity: 0.75, marginBottom: 4 }}>
                              Plain-Text Version
                            </div>
                            <pre
                              style={{
                                margin: 0,
                                padding: 10,
                                borderRadius: 6,
                                background: 'var(--stock)',
                                fontSize: 11.5,
                                whiteSpace: 'pre-wrap',
                              }}
                            >
                              {row.text_body}
                            </pre>
                          </div>
                        </div>
                      )}
                    </td>
                    <td>
                      <span
                        className={`pm-badge ${
                          row.status === 'delivered' || row.status === 'sent'
                            ? 'pm-badge-ok'
                            : row.status === 'failed' || row.status === 'bounced'
                              ? 'pm-badge-danger'
                              : 'pm-badge-warn'
                        }`}
                      >
                        {row.status} ({row.attempts}x)
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="pm-btn pm-btn-ghost"
                          onClick={() => setPreviewId(previewId === row.id ? null : row.id)}
                        >
                          {previewId === row.id ? 'Hide' : 'Preview'}
                        </button>
                        <button
                          type="button"
                          className="pm-btn pm-btn-ghost"
                          onClick={() => void handleRetryOutbox(row.id)}
                        >
                          Retry
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="pm-card">
        <h2 style={{ marginTop: 0, fontSize: 17 }}>Sealed Talent Intake ({talent.length})</h2>
        <p style={{ marginTop: 0, fontSize: 13, color: 'var(--muted)' }}>
          Envelopes stay client-encrypted (`RSA-OAEP-256/A256GCM`) in D1 (`talent_applications`). Plaintext details never enter D1, outbox emails, logs, or CSV exports.
        </p>
        {legacyPlaintextRefs.length > 0 && (
          <div style={{ padding: 12, borderRadius: 8, background: '#fffbeb', border: '1px solid #f59e0b', marginBottom: 12, fontSize: 13 }}>
            <strong>Older Plaintext Records Identified ({legacyPlaintextRefs.length}):</strong> References{' '}
            <code className="pm-mono">{legacyPlaintextRefs.join(', ')}</code> predate sealed-envelope enforcement and are flagged for a separately approved migration.
          </div>
        )}
        {decryptedTalent && (
          <div style={{ padding: 14, borderRadius: 10, background: '#ecfdf5', border: '1px solid #17b76d', marginBottom: 14, display: 'grid', gap: 6 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong style={{ color: '#11281d' }}>Decrypted Application · {decryptedTalent.reference}</strong>
              <button type="button" className="pm-btn pm-btn-ghost" onClick={() => setDecryptedTalent(null)}>
                Clear View
              </button>
            </div>
            <div style={{ fontSize: 13 }}><strong>Name:</strong> {decryptedTalent.payload.name}</div>
            <div style={{ fontSize: 13 }}><strong>Email:</strong> {decryptedTalent.payload.email}</div>
            <div style={{ fontSize: 13 }}><strong>Discipline:</strong> {decryptedTalent.payload.roleTitle}</div>
            <div style={{ fontSize: 13 }}><strong>Portfolio:</strong> {decryptedTalent.payload.portfolioUrl}</div>
            {decryptedTalent.payload.note && (
              <div style={{ fontSize: 13 }}><strong>Notes:</strong> {decryptedTalent.payload.note}</div>
            )}
          </div>
        )}
        <div className="pm-table-wrap">
          <table className="pm-table">
            <thead>
              <tr>
                <th>Reference</th>
                <th>Received</th>
                <th>Format / Delivery</th>
                <th>Attempts</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {talent.map((t) => (
                <tr key={t.reference}>
                  <td className="pm-mono">{t.reference}</td>
                  <td className="pm-mono">{t.received.slice(0, 10)}</td>
                  <td>
                    <span className={`pm-badge ${t.envelopeFormat === 'legacy_plaintext' ? 'pm-badge-warn' : 'pm-badge-ok'}`}>
                      {t.envelopeFormat ?? 'sealed_v1'}
                    </span>{' '}
                    <span className="pm-badge">{t.delivery}</span>
                  </td>
                  <td className="pm-mono">{t.attempts}</td>
                  <td>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {hasPermission('talent.decrypt') && t.envelopeFormat !== 'legacy_plaintext' && (
                        <button
                          type="button"
                          className="pm-btn pm-btn-ghost"
                          onClick={() => void handleDecryptTalent(t.reference)}
                        >
                          Decrypt Envelope
                        </button>
                      )}
                      <button
                        type="button"
                        className={`pm-btn ${t.reviewed === 1 ? 'pm-btn-lime' : 'pm-btn-ghost'}`}
                        onClick={() => void toggleTalentReviewed(t)}
                      >
                        {t.reviewed === 1 ? 'Reviewed' : 'Mark Reviewed'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
