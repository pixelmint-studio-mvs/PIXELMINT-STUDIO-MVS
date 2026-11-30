export interface Announcement {
  id: string;
  title: string;
  body: string;
  created_at: string;
}

export function SocietyLiveNotices({announcements}:{announcements:Announcement[]}) {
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
