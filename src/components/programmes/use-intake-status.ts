'use client';

import { useEffect, useState } from 'react';
import { communityApi, isWorkerApiMode } from './client-api';

interface WorkerCourseCatalogResponse {
  courses?: Array<{ cohorts?: Array<{ status?: string }> }>;
}

interface WorkerArenaCatalogResponse {
  challenges?: Array<{ status?: string }>;
}

export function useIntakeStatus(group: 'arena' | 'society', publishedOpen: boolean) {
  const [open, setOpen] = useState(publishedOpen);

  useEffect(() => {
    const controller = new AbortController();
    const workerMode = isWorkerApiMode();
    const endpoint = workerMode
      ? group === 'society'
        ? `${communityApi}/public/society/courses`
        : `${communityApi}/public/arena/challenges`
      : `${communityApi}/${group}/catalog`;

    async function read() {
      try {
        const response = await fetch(endpoint, { signal: controller.signal, cache: 'no-store' });
        if (!response.ok || controller.signal.aborted) return;
        const payload: unknown = await response.json();
        if (controller.signal.aborted) return;

        if (workerMode && payload && typeof payload === 'object') {
          if (group === 'society') {
            const courses = (payload as WorkerCourseCatalogResponse).courses ?? [];
            const hasOpen = courses.some((c) => (c.cohorts ?? []).some((ch) => ch.status === 'open'));
            setOpen(hasOpen);
          } else {
            const challenges = (payload as WorkerArenaCatalogResponse).challenges ?? [];
            const hasOpen = challenges.some((ch) => ch.status === 'open');
            setOpen(hasOpen);
          }
          return;
        }

        if (Array.isArray(payload)) {
          setOpen(payload.length > 0);
        }
      } catch {
        // Static hosts fall back cleanly to published status.
      }
    }

    void read();
    return () => controller.abort();
  }, [group]);

  return open;
}
