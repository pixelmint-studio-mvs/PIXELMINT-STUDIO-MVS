'use client';

import { useEffect, useState } from 'react';
import { Download, ExternalLink, RefreshCw, ShieldOff } from 'lucide-react';
import { apiDownloadBlob, apiRequest } from '../lib/api';
import type { CertificateRow, EnrollmentSummary } from '../lib/types';
import { useConsoleSession } from './ConsoleSessionProvider';

export function KeysCertificatesView() {
  const { getToken, hasPermission } = useConsoleSession();
  const [certs, setCerts] = useState<CertificateRow[]>([]);
  const [enrollments, setEnrollments] = useState<EnrollmentSummary[]>([]);
  const [reason, setReason] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const publicBase = (process.env.NEXT_PUBLIC_PUBLIC_SITE_URL || 'https://pixelmintstudiomvs.com').replace(/\/$/, '');

  async function loadAll() {
    setLoading(true);
    setErr(null);
    try {
      const [certRes, enrRes] = await Promise.all([
        hasPermission('society.certificates')
          ? apiRequest<{ certificates: CertificateRow[] }>('/console/society/certificates', getToken)
          : Promise.resolve({ certificates: [] }),
        hasPermission('society.review')
          ? apiRequest<{ enrollments: EnrollmentSummary[] }>('/console/society/enrollments', getToken)
          : Promise.resolve({ enrollments: [] }),
      ]);
      setCerts(certRes.certificates);
      setEnrollments(enrRes.enrollments);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to load registry.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    void Promise.all([
      hasPermission('society.certificates')
        ? apiRequest<{ certificates: CertificateRow[] }>('/console/society/certificates', getToken)
        : Promise.resolve({ certificates: [] }),
      hasPermission('society.review')
        ? apiRequest<{ enrollments: EnrollmentSummary[] }>('/console/society/enrollments', getToken)
        : Promise.resolve({ enrollments: [] }),
    ])
      .then(([certRes, enrRes]) => {
        if (!active) return;
        setErr(null);
        setCerts(certRes.certificates);
        setEnrollments(enrRes.enrollments);
        setLoading(false);
      })
      .catch((e) => {
        if (!active) return;
        setErr(e instanceof Error ? e.message : 'Failed to load registry.');
        setLoading(false);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleDownloadPdf(cert: CertificateRow) {
    const { blob, filename } = await apiDownloadBlob(
      `/society/certificates/${encodeURIComponent(cert.id)}/pdf`,
      getToken
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename ?? `${cert.certificate_number}.pdf`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleRevoke(certId: string) {
    if (!reason.trim()) {
      setErr('Provide a revocation audit reason above before revoking.');
      return;
    }
    setErr(null);
    try {
      await apiRequest(`/console/society/certificates/${encodeURIComponent(certId)}/revoke`, getToken, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      });
      setMsg('Certificate revoked.');
      setReason('');
      await loadAll();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Revocation failed.');
    }
  }

  async function handleReissue(certId: string) {
    setErr(null);
    try {
      await apiRequest(`/console/society/certificates/${encodeURIComponent(certId)}/reissue`, getToken, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      setMsg('Certificate reissued as Valid with new verification digest.');
      await loadAll();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Reissue failed.');
    }
  }

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      {(msg || err) && (
        <div
          className="pm-card"
          style={{
            borderColor: err ? '#fca5a5' : '#9be0bd',
            background: err ? '#fef2f2' : '#ecfdf5',
            color: err ? '#991b1b' : '#115e38',
            padding: '12px 16px',
          }}
        >
          {err ?? msg}
        </div>
      )}

      <section className="pm-card" style={{ display: 'grid', gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <h2 style={{ margin: 0, fontSize: 17 }}>Issued Certificate Registry ({certs.length})</h2>
          <input
            className="pm-input"
            style={{ maxWidth: 340 }}
            placeholder="Revocation reason (required before revoke)"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </div>

        {loading ? (
          <p style={{ color: 'var(--muted)' }}>Loading registry...</p>
        ) : certs.length === 0 ? (
          <p style={{ color: 'var(--muted)' }}>No certificates issued yet.</p>
        ) : (
          <div className="pm-table-wrap">
            <table className="pm-table">
              <thead>
                <tr>
                  <th>Certificate #</th>
                  <th>Holder</th>
                  <th>Course</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {certs.map((c) => (
                  <tr key={c.id}>
                    <td className="pm-mono">{c.certificate_number}</td>
                    <td>{c.holder_name}</td>
                    <td>{c.course_title}</td>
                    <td>
                      <span className={`pm-badge ${c.status === 'Valid' ? 'pm-badge-ok' : 'pm-badge-danger'}`}>
                        {c.status}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        {c.status === 'Valid' && (
                          <button
                            type="button"
                            className="pm-btn pm-btn-lime"
                            onClick={() => void handleDownloadPdf(c)}
                          >
                            <Download size={13} />
                            PDF
                          </button>
                        )}
                        <a
                          href={`${publicBase}/society/verify/?ref=${encodeURIComponent(c.certificate_number)}`}
                          target="_blank"
                          rel="noreferrer"
                          className="pm-btn pm-btn-ghost"
                          style={{ textDecoration: 'none' }}
                        >
                          <ExternalLink size={13} />
                          Verify
                        </a>
                        {c.status === 'Valid' ? (
                          <button type="button" className="pm-btn pm-btn-danger" onClick={() => void handleRevoke(c.id)}>
                            <ShieldOff size={13} />
                            Revoke
                          </button>
                        ) : (
                          <button type="button" className="pm-btn" onClick={() => void handleReissue(c.id)}>
                            <RefreshCw size={13} />
                            Reissue
                          </button>
                        )}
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
        <h2 style={{ marginTop: 0, fontSize: 17 }}>Active Masked Student Access Keys</h2>
        <p style={{ marginTop: 0, fontSize: 13, color: 'var(--muted)' }}>
          Only masked non-secret key prefixes (`PMS-STU-XXXX••••••••`) are stored or displayed in admin lists.
        </p>
        <div className="pm-table-wrap">
          <table className="pm-table">
            <thead>
              <tr>
                <th>Student</th>
                <th>Course</th>
                <th>Enrollment Status</th>
                <th>Active Key Prefix</th>
              </tr>
            </thead>
            <tbody>
              {enrollments
                .filter((e) => e.maskedKey)
                .map((e) => (
                  <tr key={e.id}>
                    <td>
                      <strong>{e.full_name ?? e.email}</strong>
                      <div style={{ fontSize: 12, color: 'var(--muted)' }}>{e.reference_code}</div>
                    </td>
                    <td>{e.course_title}</td>
                    <td>
                      <span className="pm-badge">{e.status}</span>
                    </td>
                    <td className="pm-mono">{e.maskedKey}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
