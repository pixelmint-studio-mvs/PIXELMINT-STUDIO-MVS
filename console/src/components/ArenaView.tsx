'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Award, CheckCircle2, Copy, Eye, PlusCircle, XCircle } from 'lucide-react';
import { apiDownloadBlob, apiRequest } from '../lib/api';
import type { ArenaSubmissionAdminRow } from '../lib/types';
import { useConsoleSession } from './ConsoleSessionProvider';

interface ChallengeRow {
  id: string;
  slug: string;
  title: string;
  description: string;
  category: string;
  status: string;
}

interface ResultRow {
  id: string;
  challenge_id: string;
  submission_id: string;
  placement_label: string;
  award_category: string | null;
  published: number;
}

export function ArenaView() {
  const { getToken } = useConsoleSession();
  const [challenges, setChallenges] = useState<ChallengeRow[]>([]);
  const [submissions, setSubmissions] = useState<ArenaSubmissionAdminRow[]>([]);
  const [results, setResults] = useState<ResultRow[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [notesMap, setNotesMap] = useState<Record<string, string>>({});
  const [previewUrls, setPreviewUrls] = useState<Record<string, string>>({});
  const [placementSubId, setPlacementSubId] = useState('');
  const [placementLabel, setPlacementLabel] = useState('Winner');
  const [awardCategory, setAwardCategory] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newCategory, setNewCategory] = useState('Visual Design & AI');
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function loadAll() {
    try {
      const q = statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : '';
      const [chRes, subRes] = await Promise.all([
        apiRequest<{ challenges: ChallengeRow[]; results: ResultRow[] }>('/console/arena/challenges', getToken),
        apiRequest<{ submissions: ArenaSubmissionAdminRow[] }>(`/console/arena/submissions${q}`, getToken),
      ]);
      setErr(null);
      setChallenges(chRes.challenges);
      setResults(chRes.results);
      setSubmissions(subRes.submissions);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to load Arena queue.');
    }
  }

  useEffect(() => {
    let active = true;
    const q = statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : '';
    void Promise.all([
      apiRequest<{ challenges: ChallengeRow[]; results: ResultRow[] }>('/console/arena/challenges', getToken),
      apiRequest<{ submissions: ArenaSubmissionAdminRow[] }>(`/console/arena/submissions${q}`, getToken),
    ])
      .then(([chRes, subRes]) => {
        if (!active) return;
        setErr(null);
        setChallenges(chRes.challenges);
        setResults(chRes.results);
        setSubmissions(subRes.submissions);
      })
      .catch((e) => {
        if (!active) return;
        setErr(e instanceof Error ? e.message : 'Failed to load Arena queue.');
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter]);

  useEffect(() => {
    return () => {
      Object.values(previewUrls).forEach((url) => URL.revokeObjectURL(url));
    };
  }, [previewUrls]);

  async function handlePreviewArtwork(submissionId: string) {
    setErr(null);
    try {
      const { blob } = await apiDownloadBlob(
        `/arena/submissions/${encodeURIComponent(submissionId)}/file`,
        getToken
      );
      const url = URL.createObjectURL(blob);
      setPreviewUrls((prev) => {
        if (prev[submissionId]) URL.revokeObjectURL(prev[submissionId]);
        return { ...prev, [submissionId]: url };
      });
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not load protected artwork preview.');
    }
  }

  async function handleModerate(submissionId: string, decision: 'approve' | 'request_changes' | 'reject') {
    setErr(null);
    try {
      await apiRequest(`/console/arena/submissions/${encodeURIComponent(submissionId)}/moderate`, getToken, {
        method: 'POST',
        body: JSON.stringify({ decision, notes: notesMap[submissionId] ?? undefined }),
      });
      setMsg(`Submission ${decision} recorded.`);
      await loadAll();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Moderation failed.');
    }
  }

  async function handleChallengeStatus(chId: string, status: string) {
    await apiRequest(`/console/arena/challenges/${encodeURIComponent(chId)}`, getToken, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    setMsg(`Challenge updated to ${status}.`);
    await loadAll();
  }

  async function handleCreateChallenge(e: FormEvent) {
    e.preventDefault();
    await apiRequest('/console/arena/challenges', getToken, {
      method: 'POST',
      body: JSON.stringify({
        title: newTitle,
        description: newDesc,
        category: newCategory,
        status: 'upcoming',
      }),
    });
    setNewTitle('');
    setNewDesc('');
    setMsg('New Arena challenge created (upcoming).');
    await loadAll();
  }

  async function handlePublishResult(e: FormEvent) {
    e.preventDefault();
    if (!placementSubId) return;
    await apiRequest('/console/arena/results', getToken, {
      method: 'POST',
      body: JSON.stringify({
        submissionId: placementSubId,
        placementLabel,
        awardCategory: awardCategory || undefined,
        published: true,
      }),
    });
    setAwardCategory('');
    setMsg('Arena result published.');
    await loadAll();
  }

  const approvedSubs = submissions.filter((s) => s.moderation_status === 'approved');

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
        <h2 style={{ margin: 0, fontSize: 17 }}>Arena Challenges ({challenges.length})</h2>
        <div className="pm-table-wrap">
          <table className="pm-table">
            <thead>
              <tr>
                <th>Challenge</th>
                <th>Category</th>
                <th>Status</th>
                <th>Control</th>
              </tr>
            </thead>
            <tbody>
              {challenges.map((ch) => (
                <tr key={ch.id}>
                  <td>
                    <strong>{ch.title}</strong>
                    <div className="pm-mono" style={{ fontSize: 11.5, color: 'var(--muted)' }}>{ch.slug}</div>
                  </td>
                  <td>{ch.category}</td>
                  <td><span className="pm-badge">{ch.status}</span></td>
                  <td>
                    <select
                      className="pm-select"
                      style={{ width: 'auto' }}
                      value={ch.status}
                      onChange={(e) => void handleChallengeStatus(ch.id, e.target.value)}
                    >
                      <option value="upcoming">upcoming</option>
                      <option value="open">open</option>
                      <option value="closed">closed</option>
                      <option value="judging">judging</option>
                      <option value="completed">completed</option>
                      <option value="archived">archived</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <form onSubmit={(e) => void handleCreateChallenge(e)} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10, paddingTop: 8 }}>
          <input className="pm-input" required placeholder="New challenge title" value={newTitle} onChange={(e) => setNewTitle(e.target.value)} />
          <input className="pm-input" required placeholder="Category" value={newCategory} onChange={(e) => setNewCategory(e.target.value)} />
          <input className="pm-input" required placeholder="Short summary" value={newDesc} onChange={(e) => setNewDesc(e.target.value)} />
          <button type="submit" className="pm-btn">
            <PlusCircle size={14} />
            Add Challenge
          </button>
        </form>
      </section>

      <section className="pm-card" style={{ display: 'grid', gap: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <h2 style={{ margin: 0, fontSize: 17 }}>Submission Moderation Queue ({submissions.length})</h2>
          <select className="pm-select" style={{ width: 'auto' }} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">All Moderation States</option>
            <option value="pending">pending</option>
            <option value="approved">approved</option>
            <option value="changes_requested">changes_requested</option>
            <option value="rejected">rejected</option>
          </select>
        </div>

        {submissions.length === 0 ? (
          <p style={{ margin: 0, color: 'var(--muted)' }}>No Arena submissions found.</p>
        ) : (
          <div style={{ display: 'grid', gap: 12 }}>
            {submissions.map((sub) => (
              <div key={sub.id} style={{ padding: 14, borderRadius: 12, border: '1px solid var(--line)', display: 'grid', gap: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 8 }}>
                  <div>
                    <div className="pm-mono" style={{ fontSize: 11.5, color: 'var(--muted)', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span>{sub.arena_handle ?? 'No Arena ID'}</span>
                      {sub.arena_handle && (
                        <button
                          type="button"
                          className="pm-btn pm-btn-ghost"
                          style={{ padding: '2px 7px', fontSize: 11 }}
                          onClick={() => {
                            void navigator.clipboard?.writeText(sub.arena_handle!);
                            setMsg(`Copied ${sub.arena_handle}`);
                          }}
                        >
                          <Copy size={11} />
                        </button>
                      )}
                      <span>· {sub.reference_code} · {sub.challenge_title}</span>
                    </div>
                    <strong style={{ fontSize: 16 }}>{sub.title}</strong>
                    <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>
                      Entrant: {sub.full_name ?? sub.email} ({sub.email}) · Credit: {sub.display_credit || sub.arena_handle || '—'} · Gallery opt-in: {sub.gallery_permission === 1 ? 'Yes' : 'No'}
                    </div>
                  </div>
                  <span className={`pm-badge ${sub.moderation_status === 'approved' ? 'pm-badge-ok' : sub.moderation_status === 'rejected' ? 'pm-badge-danger' : 'pm-badge-warn'}`}>
                    {sub.moderation_status}
                  </span>
                </div>

                <p style={{ margin: 0, fontSize: 13.5 }}>{sub.description}</p>
                <div style={{ fontSize: 12.5, padding: 10, borderRadius: 8, background: 'var(--stock)' }}>
                  <strong>AI Disclosure:</strong> {sub.ai_disclosure}
                </div>

                {previewUrls[sub.id] && (
                  <div>
                    {/* Authenticated in-memory Blob object URL; no token exposed in URL */}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={previewUrls[sub.id]}
                      alt={sub.title}
                      style={{ maxWidth: 'min(420px, 100%)', borderRadius: 10, border: '1px solid var(--line)' }}
                    />
                  </div>
                )}

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                  <button type="button" className="pm-btn pm-btn-ghost" onClick={() => void handlePreviewArtwork(sub.id)}>
                    <Eye size={14} />
                    Load Private Artwork
                  </button>
                  <input
                    className="pm-input"
                    style={{ flex: '1 1 200px' }}
                    placeholder="Moderation note for entrant..."
                    value={notesMap[sub.id] ?? ''}
                    onChange={(e) => setNotesMap((prev) => ({ ...prev, [sub.id]: e.target.value }))}
                  />
                  <button type="button" className="pm-btn" onClick={() => void handleModerate(sub.id, 'approve')}>
                    <CheckCircle2 size={14} />
                    Approve
                  </button>
                  <button type="button" className="pm-btn pm-btn-ghost" onClick={() => void handleModerate(sub.id, 'request_changes')}>
                    Request Changes
                  </button>
                  <button type="button" className="pm-btn pm-btn-danger" onClick={() => void handleModerate(sub.id, 'reject')}>
                    <XCircle size={14} />
                    Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="pm-card" style={{ display: 'grid', gap: 12 }}>
        <h2 style={{ margin: 0, fontSize: 17, display: 'flex', alignItems: 'center', gap: 8 }}>
          <Award size={18} />
          Publish Challenge Results ({results.length})
        </h2>
        <form onSubmit={(e) => void handlePublishResult(e)} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 10 }}>
          <select className="pm-select" required value={placementSubId} onChange={(e) => setPlacementSubId(e.target.value)}>
            <option value="">Select approved submission...</option>
            {approvedSubs.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title} ({s.challenge_title})
              </option>
            ))}
          </select>
          <input className="pm-input" required placeholder="Placement (e.g. 1st Place)" value={placementLabel} onChange={(e) => setPlacementLabel(e.target.value)} />
          <input className="pm-input" placeholder="Award category (optional)" value={awardCategory} onChange={(e) => setAwardCategory(e.target.value)} />
          <button type="submit" className="pm-btn pm-btn-lime">Publish Winner Result</button>
        </form>
      </section>
    </div>
  );
}
