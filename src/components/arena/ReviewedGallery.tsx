'use client';

import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { communityApi, isWorkerApiMode, request, workerRequest } from '../programmes/client-api';
import '../programmes/desk.css';

interface LegacyWork {
  id: string;
  title: string;
  credit: string;
}

interface WorkerGalleryItem {
  id: string;
  title: string;
  displayCredit: string;
  creatorHandle?: string | null;
  challengeTitle: string;
  mediaUrl: string;
  placementLabel?: string | null;
  awardCategory?: string | null;
  juryCitation?: string | null;
}

interface WorkerResultItem {
  id: string;
  challengeTitle: string;
  submissionTitle: string;
  displayCredit: string;
  creatorHandle?: string | null;
  placementLabel: string;
  awardCategory?: string | null;
  juryCitation?: string | null;
}

interface PublicChallengeItem {
  id: string;
  title: string;
  summary: string;
  status: string;
  startsAt?: string | null;
  endsAt?: string | null;
  timezone?: string;
}

export function ReviewedGallery({ children }: { children: ReactNode }) {
  const [works, setWorks] = useState<
    Array<{
      id: string;
      title: string;
      credit: string;
      handle?: string | null;
      src: string;
      placementLabel?: string | null;
      awardCategory?: string | null;
      juryCitation?: string | null;
    }>
  >([]);
  const [results, setResults] = useState<WorkerResultItem[]>([]);
  const [activeChallenge, setActiveChallenge] = useState<PublicChallengeItem | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const workerMode = isWorkerApiMode();

    if (workerMode) {
      const apiOrigin = communityApi.replace(/\/api\/v1$/, '');
      Promise.all([
        workerRequest<{ items: WorkerGalleryItem[] }>('/public/arena/gallery'),
        workerRequest<{ results: WorkerResultItem[] }>('/public/arena/results'),
        workerRequest<{ challenges: PublicChallengeItem[] }>('/public/arena/challenges'),
      ])
        .then(([gal, res, ch]) => {
          if (controller.signal.aborted) return;
          setWorks(
            gal.items.map((item) => ({
              id: item.id,
              title: item.title,
              credit: `${item.displayCredit} · ${item.challengeTitle}`,
              handle: item.creatorHandle ?? null,
              src: item.mediaUrl.startsWith('http') ? item.mediaUrl : `${apiOrigin}${item.mediaUrl}`,
              placementLabel: item.placementLabel ?? null,
              awardCategory: item.awardCategory ?? null,
              juryCitation: item.juryCitation ?? null,
            }))
          );
          setResults(res.results);
          const current =
            ch.challenges.find((item) => item.status === 'open') ??
            ch.challenges.find((item) => item.status === 'judging') ??
            ch.challenges[0] ??
            null;
          setActiveChallenge(current);
        })
        .catch(() => {});
    } else {
      request<LegacyWork[]>('/arena/gallery')
        .then((items) => {
          if (!controller.signal.aborted) {
            setWorks(
              items.map((w) => ({
                id: w.id,
                title: w.title,
                credit: w.credit,
                src: `${communityApi}/arena/gallery/${w.id}`,
              }))
            );
          }
        })
        .catch(() => {});
    }

    return () => controller.abort();
  }, []);

  if (!works.length && !results.length) {
    if (activeChallenge) {
      return (
        <div className="record-panel" data-testid="arena-empty-exhibition">
          <span className="receipt-code">100% HUMAN-CREATED EXHIBITION · NO ENTRIES PUBLISHED YET</span>
          <h2 style={{ marginTop: 10 }}>{activeChallenge.title}</h2>
          <p>{activeChallenge.summary}</p>
          <p className="desk-meta">
            <span>Status: <strong>{activeChallenge.status}</strong></span>
            {activeChallenge.endsAt && (
              <span>
                Deadline: {new Date(activeChallenge.endsAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })} ({activeChallenge.timezone ?? 'Asia/Kolkata'})
              </span>
            )}
          </p>
          <p className="pm-policy-microcopy">
            Approved artwork appears here only after final submission, human moderator approval, and explicit creator consent.
          </p>
          <div className="actions" style={{ marginTop: 14 }}>
            <Link className="prog-button" href="/arena/register/">Enter active brief</Link>
            <Link className="button secondary" href="/arena/rules/">Review human-only rules</Link>
          </div>
        </div>
      );
    }
    return <>{children}</>;
  }

  return (
    <div>
      {results.length > 0 && (
        <section className="record-panel" style={{ marginBottom: 24 }}>
          <h2>Published Arena Results</h2>
          <ul>
            {results.map((r) => (
              <li key={r.id} style={{ marginBottom: 12 }}>
                <strong>{r.placementLabel}</strong>
                {r.awardCategory ? ` (${r.awardCategory})` : ''} — {r.submissionTitle} by {r.displayCredit}
                {r.creatorHandle && r.creatorHandle !== r.displayCredit ? (
                  <> · <code className="receipt-code">{r.creatorHandle}</code></>
                ) : null}{' '}
                ({r.challengeTitle})
                {r.juryCitation ? (
                  <blockquote className="jury-citation">&ldquo;{r.juryCitation}&rdquo;</blockquote>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="gallery-wall">
        {works.map((work) => (
          <figure key={work.id}>
            <a href={work.src} target="_blank" rel="noreferrer">
              <img src={work.src} alt={work.title} loading="lazy" />
            </a>
            <figcaption>
              {work.placementLabel && (
                <span className="receipt-code">{work.placementLabel}{work.awardCategory ? ` · ${work.awardCategory}` : ''}</span>
              )}
              <strong>{work.title}</strong>
              <span>{work.credit}</span>
              {work.handle ? <code className="receipt-code">{work.handle}</code> : null}
              {work.juryCitation ? (
                <blockquote className="jury-citation">&ldquo;{work.juryCitation}&rdquo;</blockquote>
              ) : null}
            </figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
}
