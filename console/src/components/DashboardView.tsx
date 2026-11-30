'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Download, RefreshCw } from 'lucide-react';
import { apiDownloadBlob, apiRequest } from '../lib/api';
import type { AuditLogRow, DashboardMetrics } from '../lib/types';
import { useConsoleSession } from './ConsoleSessionProvider';

interface DashboardResponse {
  metrics: DashboardMetrics;
  recentAudits: AuditLogRow[];
}

interface HealthResponse {
  ok: boolean;
  environment: string;
  storageProvider: string;
  timestamp: string;
}

export function DashboardView() {
  const { getToken, hasPermission } = useConsoleSession();
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  async function loadAll() {
    setLoading(true);
    try {
      const [dash, hlth] = await Promise.all([
        apiRequest<DashboardResponse>('/console/dashboard', getToken),
        apiRequest<HealthResponse>('/health', async () => null),
      ]);
      setError(null);
      setData(dash);
      setHealth(hlth);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    void Promise.all([
      apiRequest<DashboardResponse>('/console/dashboard', getToken),
      apiRequest<HealthResponse>('/health', async () => null),
    ])
      .then(([dash, hlth]) => {
        if (!active) return;
        setError(null);
        setData(dash);
        setHealth(hlth);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Failed to load dashboard.');
        setLoading(false);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleExportCsv() {
    const { blob, filename } = await apiDownloadBlob('/console/exports/enrollments.csv', getToken);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename ?? 'pixelmint-society-enrollments.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  if (loading && !data) {
    return <div className="pm-card">Loading live studio database metrics...</div>;
  }

  if (error) {
    return (
      <div className="pm-card" style={{ borderColor: '#fca5a5', color: '#991b1b' }}>
        {error}
      </div>
    );
  }

  const m = data?.metrics;

  return (
    <div style={{ display: 'grid', gap: 20 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <span className={`pm-badge ${health?.ok ? 'pm-badge-ok' : 'pm-badge-danger'}`}>
            Worker API: {health?.ok ? 'Online' : 'Offline'}
          </span>
          <span className="pm-badge">Env: {health?.environment ?? 'unknown'}</span>
          <span className="pm-badge">Storage: {health?.storageProvider ?? 'unset'}</span>
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          {hasPermission('export.csv') && (
            <button type="button" className="pm-btn pm-btn-ghost" onClick={() => void handleExportCsv()}>
              <Download size={15} />
              Export Enrollments CSV
            </button>
          )}
          <button type="button" className="pm-btn" onClick={() => void loadAll()}>
            <RefreshCw size={15} />
            Refresh
          </button>
        </div>
      </div>

      {m && (
        <section className="pm-grid-stats">
          <div className="pm-card">
            <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>Society Enrollments</div>
            <div className="pm-mono" style={{ fontSize: 30, fontWeight: 700, marginTop: 4 }}>
              {m.totalEnrollments}
            </div>
            <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 6 }}>
              Submitted / Under Review: {(m.enrollmentsByStatus['Submitted'] ?? 0) + (m.enrollmentsByStatus['Under Review'] ?? 0)}
            </div>
          </div>

          <div className="pm-card">
            <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>Exams Completed / Pending</div>
            <div className="pm-mono" style={{ fontSize: 30, fontWeight: 700, marginTop: 4 }}>
              {m.enrollmentsByStatus['Exam Completed'] ?? 0}
              <span style={{ fontSize: 16, color: 'var(--muted)' }}> / {m.enrollmentsByStatus['Exam Pending'] ?? 0}</span>
            </div>
            <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 6 }}>
              Pending documents: {m.pendingDocuments}
            </div>
          </div>

          <div className="pm-card">
            <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>Active Access Keys / Valid Certs</div>
            <div className="pm-mono" style={{ fontSize: 30, fontWeight: 700, marginTop: 4 }}>
              {m.activeAccessKeys}
              <span style={{ fontSize: 16, color: 'var(--muted)' }}> / {m.validCertificates}</span>
            </div>
            <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 6 }}>
              Enrolled cohort learners: {m.enrollmentsByStatus['Enrolled'] ?? 0}
            </div>
          </div>

          <div className="pm-card">
            <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>Creative Arena Queue</div>
            <div className="pm-mono" style={{ fontSize: 30, fontWeight: 700, marginTop: 4 }}>
              {m.pendingArenaSubmissions}
            </div>
            <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 6 }}>
              Open challenges: {m.openArenaChallenges}
            </div>
          </div>

          <div className="pm-card">
            <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>Contact & Talent Inbox</div>
            <div className="pm-mono" style={{ fontSize: 30, fontWeight: 700, marginTop: 4 }}>
              {m.newContactInquiries + m.unreviewedTalentApplications}
            </div>
            <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 6 }}>
              {m.newContactInquiries} inquiries · {m.unreviewedTalentApplications} talent apps
            </div>
          </div>
        </section>
      )}

      <section className="pm-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <h2 style={{ margin: 0, fontSize: 17 }}>Recent Audit Trail</h2>
          {hasPermission('audit.read') && (
            <Link href="/admins/" style={{ fontSize: 13, color: 'var(--deep-mint)' }}>
              View full audit log
            </Link>
          )}
        </div>

        {(data?.recentAudits.length ?? 0) === 0 ? (
          <p style={{ margin: 0, color: 'var(--muted)', fontSize: 13.5 }}>
            No audit events recorded yet or insufficient role permissions to inspect logs.
          </p>
        ) : (
          <div className="pm-table-wrap">
            <table className="pm-table">
              <thead>
                <tr>
                  <th>Timestamp</th>
                  <th>Action</th>
                  <th>Role</th>
                  <th>Target</th>
                </tr>
              </thead>
              <tbody>
                {data?.recentAudits.map((row) => (
                  <tr key={row.id}>
                    <td className="pm-mono">{row.created_at.slice(0, 19).replace('T', ' ')}</td>
                    <td>
                      <code className="pm-mono">{row.action}</code>
                    </td>
                    <td>{row.actor_role ?? 'system'}</td>
                    <td className="pm-mono">
                      {row.target_type}:{row.target_id}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
