'use client';

import { useEffect, useState } from 'react';
import { isWorkerApiMode, workerRequest } from '../programmes/client-api';

interface Announcement {
  id: string;
  title: string;
  body: string;
  created_at: string;
}

export function SocietyLiveNotices() {
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);

  useEffect(() => {
    if (!isWorkerApiMode()) return;
    let active = true;
    void workerRequest<{ announcements?: Announcement[] }>('/public/society/courses')
      .then((res) => {
        if (active && Array.isArray(res.announcements)) {
          setAnnouncements(res.announcements);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  if (announcements.length === 0) return null;

  return (
    <section className="programme-wrap programme-section" aria-label="Society announcements">
      <div className="programme-heading">
        <h2>Latest notices</h2>
      </div>
      <div className="mentor-list">
        {announcements.map((a) => (
          <article key={a.id}>
            <h3>{a.title}</h3>
            <span>{a.created_at.slice(0, 10)}</span>
            <p>{a.body}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
