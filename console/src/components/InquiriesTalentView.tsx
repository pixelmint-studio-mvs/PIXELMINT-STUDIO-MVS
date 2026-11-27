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
}

export function InquiriesTalentView() {
  const { getToken } = useConsoleSession();
  const [inquiries, setInquiries] = useState<InquiryRow[]>([]);
  const [talent, setTalent] = useState<TalentRow[]>([]);
  const [err, setErr] = useState<string | null>(null);

  async function loadAll() {
    try {
      const [inqRes, talRes] = await Promise.all([
        apiRequest<{ inquiries: InquiryRow[] }>('/console/cms/inquiries', getToken),
        apiRequest<{ applications: TalentRow[] }>('/console/cms/talent', getToken),
      ]);
      setErr(null);
      setInquiries(inqRes.inquiries);
      setTalent(talRes.applications);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to load inbox records.');
    }
  }

  useEffect(() => {
    let active = true;
    void Promise.all([
      apiRequest<{ inquiries: InquiryRow[] }>('/console/cms/inquiries', getToken),
      apiRequest<{ applications: TalentRow[] }>('/console/cms/talent', getToken),
    ])
      .then(([inqRes, talRes]) => {
        if (!active) return;
        setErr(null);
        setInquiries(inqRes.inquiries);
        setTalent(talRes.applications);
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
        <h2 style={{ marginTop: 0, fontSize: 17 }}>Sealed Talent Intake ({talent.length})</h2>
        <p style={{ marginTop: 0, fontSize: 13, color: 'var(--muted)' }}>
          Envelopes stay sealed in D1 (`talent_applications`); metadata and review status are tracked here without key exposure.
        </p>
        <div className="pm-table-wrap">
          <table className="pm-table">
            <thead>
              <tr>
                <th>Reference</th>
                <th>Received</th>
                <th>Delivery</th>
                <th>Attempts</th>
                <th>Reviewed</th>
              </tr>
            </thead>
            <tbody>
              {talent.map((t) => (
                <tr key={t.reference}>
                  <td className="pm-mono">{t.reference}</td>
                  <td className="pm-mono">{t.received.slice(0, 10)}</td>
                  <td><span className="pm-badge">{t.delivery}</span></td>
                  <td className="pm-mono">{t.attempts}</td>
                  <td>
                    <button
                      type="button"
                      className={`pm-btn ${t.reviewed === 1 ? 'pm-btn-lime' : 'pm-btn-ghost'}`}
                      onClick={() => void toggleTalentReviewed(t)}
                    >
                      {t.reviewed === 1 ? 'Reviewed' : 'Mark Reviewed'}
                    </button>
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
