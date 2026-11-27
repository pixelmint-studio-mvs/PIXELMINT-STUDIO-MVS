'use client';

import Image from 'next/image';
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
  challengeTitle: string;
  mediaUrl: string;
}

interface WorkerResultItem {
  id: string;
  challengeTitle: string;
  submissionTitle: string;
  displayCredit: string;
  placementLabel: string;
}

export function ReviewedGallery({ children }: { children: ReactNode }) {
  const [works, setWorks] = useState<Array<{ id: string; title: string; credit: string; src: string }>>([]);
  const [results, setResults] = useState<WorkerResultItem[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    const workerMode = isWorkerApiMode();

    if (workerMode) {
      const apiOrigin = communityApi.replace(/\/api\/v1$/, '');
      Promise.all([
        workerRequest<{ items: WorkerGalleryItem[] }>('/public/arena/gallery'),
        workerRequest<{ results: WorkerResultItem[] }>('/public/arena/results'),
      ])
        .then(([gal, res]) => {
          if (controller.signal.aborted) return;
          setWorks(
            gal.items.map((item) => ({
              id: item.id,
              title: item.title,
              credit: `${item.displayCredit} · ${item.challengeTitle}`,
              src: item.mediaUrl.startsWith('http') ? item.mediaUrl : `${apiOrigin}${item.mediaUrl}`,
            }))
          );
          setResults(res.results);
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
    return <>{children}</>;
  }

  return (
    <div>
      {results.length > 0 && (
        <section className="record-panel" style={{ marginBottom: 24 }}>
          <h2>Published Arena Results</h2>
          <ul>
            {results.map((r) => (
              <li key={r.id}>
                <strong>{r.placementLabel}</strong> — {r.submissionTitle} by {r.displayCredit} ({r.challengeTitle})
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="gallery-wall">
        {works.map((work) => (
          <figure key={work.id}>
            <a href={work.src} target="_blank" rel="noreferrer">
              <Image unoptimized width={900} height={900} src={work.src} alt={work.title} />
            </a>
            <figcaption>
              <strong>{work.title}</strong>
              <br />
              {work.credit}
            </figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
}
