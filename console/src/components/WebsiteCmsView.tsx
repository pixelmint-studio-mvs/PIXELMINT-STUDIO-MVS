'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { StudioPublishing } from './StudioPublishing';
import { Save } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useConsoleSession } from './ConsoleSessionProvider';

interface OverviewPayload {
  settings: Array<{ key: string; value_json: string; updated_at: string }>;
  faqs: Array<{ id: string; category: string; question: string; answer: string; sort_order: number; published: number }>;
  testimonials: Array<{ id: string; author_name: string; designation: string | null; organisation: string | null; quote: string; verified: number; published: number }>;
  statistics: Array<{ id: string; label: string; value: string; verified: number; published: number }>;
  projects: Array<{ slug: string; name: string; kind: string; description: string; published: number; is_concept: number }>;
}

export function WebsiteCmsView({images}:{images:string[]}) {
  const { getToken } = useConsoleSession();
  const [data, setData] = useState<OverviewPayload | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  // Quick editors
  const [faqId, setFaqId] = useState('');
  const [faqCat, setFaqCat] = useState('Studio');
  const [faqQ, setFaqQ] = useState('');
  const [faqA, setFaqA] = useState('');

  const [testId, setTestId] = useState('');
  const [testAuthor, setTestAuthor] = useState('');
  const [testOrg, setTestOrg] = useState('');
  const [testQuote, setTestQuote] = useState('');
  const [testVerified, setTestVerified] = useState(false);
  const [testPublished, setTestPublished] = useState(false);

  const [statId, setStatId] = useState('');
  const [statLabel, setStatLabel] = useState('');
  const [statValue, setStatValue] = useState('');
  const [statVerified, setStatVerified] = useState(false);
  const [statPublished, setStatPublished] = useState(false);

  const [studioEmail, setStudioEmail] = useState('pixelmintstudiomvs@gmail.com');

  async function loadAll() {
    try {
      const res = await apiRequest<OverviewPayload>('/console/cms/overview', getToken);
      setErr(null);
      setData(res);
      const contact = res.settings.find((s) => s.key === 'studio_contact');
      if (contact) {
        const parsed = JSON.parse(contact.value_json) as { email?: string };
        if (parsed.email) setStudioEmail(parsed.email);
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to load CMS content.');
    }
  }

  useEffect(() => {
    let active = true;
    void apiRequest<OverviewPayload>('/console/cms/overview', getToken)
      .then((res) => {
        if (!active) return;
        setErr(null);
        setData(res);
        const contact = res.settings.find((s) => s.key === 'studio_contact');
        if (contact) {
          const parsed = JSON.parse(contact.value_json) as { email?: string };
          if (parsed.email) setStudioEmail(parsed.email);
        }
      })
      .catch((e) => {
        if (!active) return;
        setErr(e instanceof Error ? e.message : 'Failed to load CMS content.');
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function saveFaq(e: FormEvent) {
    e.preventDefault();
    const id = faqId.trim() || `faq-${Date.now()}`;
    await apiRequest(`/console/cms/faqs/${encodeURIComponent(id)}`, getToken, {
      method: 'PUT',
      body: JSON.stringify({ category: faqCat, question: faqQ, answer: faqA, published: true }),
    });
    setFaqId('');
    setFaqQ('');
    setFaqA('');
    setMsg('FAQ entry saved.');
    await loadAll();
  }

  async function saveTestimonial(e: FormEvent) {
    e.preventDefault();
    const id = testId.trim() || `testimonial-${Date.now()}`;
    await apiRequest(`/console/cms/testimonials/${encodeURIComponent(id)}`, getToken, {
      method: 'PUT',
      body: JSON.stringify({
        authorName: testAuthor,
        organisation: testOrg || undefined,
        quote: testQuote,
        verified: testVerified,
        published: testPublished,
      }),
    });
    setTestId('');
    setTestAuthor('');
    setTestOrg('');
    setTestQuote('');
    setMsg('Testimonial updated (publicly visible only when both verified and published).');
    await loadAll();
  }

  async function saveStatistic(e: FormEvent) {
    e.preventDefault();
    const id = statId.trim() || `stat-${Date.now()}`;
    await apiRequest(`/console/cms/statistics/${encodeURIComponent(id)}`, getToken, {
      method: 'PUT',
      body: JSON.stringify({
        label: statLabel,
        value: statValue,
        verified: statVerified,
        published: statPublished,
      }),
    });
    setStatId('');
    setStatLabel('');
    setStatValue('');
    setMsg('Statistic updated (hidden unless verified = true AND published = true).');
    await loadAll();
  }

  async function saveContactSettings(e: FormEvent) {
    e.preventDefault();
    await apiRequest('/console/cms/settings/studio_contact', getToken, {
      method: 'PUT',
      body: JSON.stringify({
        value: { name: 'PixelMint Studio MVS', email: studioEmail },
      }),
    });
    setMsg('Studio contact settings saved.');
    await loadAll();
  }

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      {data && <StudioPublishing images={images} settings={data.settings} initial={data.settings.find(s=>s.key==='seasonal_event')?.value_json} />}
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

      <form className="pm-card" onSubmit={(e) => void saveContactSettings(e)} style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
        <strong style={{ marginRight: 8 }}>Studio Contact Settings:</strong>
        <input className="pm-input" style={{ maxWidth: 320 }} type="email" required value={studioEmail} onChange={(e) => setStudioEmail(e.target.value)} />
        <button type="submit" className="pm-btn">
          <Save size={14} />
          Save Settings
        </button>
      </form>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))', gap: 18 }}>
        <form className="pm-card" onSubmit={(e) => void saveTestimonial(e)} style={{ display: 'grid', gap: 10 }}>
          <strong>Verified Testimonials Gate</strong>
          <p style={{ margin: 0, fontSize: 12.5, color: 'var(--muted)' }}>
            Public API only returns rows where BOTH Verified and Published are enabled.
          </p>
          <input className="pm-input" placeholder="Slug/ID (leave blank for new)" value={testId} onChange={(e) => setTestId(e.target.value)} />
          <input className="pm-input" required placeholder="Author name" value={testAuthor} onChange={(e) => setTestAuthor(e.target.value)} />
          <input className="pm-input" placeholder="Organisation" value={testOrg} onChange={(e) => setTestOrg(e.target.value)} />
          <textarea className="pm-textarea" required rows={2} placeholder="Quote..." value={testQuote} onChange={(e) => setTestQuote(e.target.value)} />
          <div style={{ display: 'flex', gap: 14, fontSize: 13 }}>
            <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <input type="checkbox" checked={testVerified} onChange={(e) => setTestVerified(e.target.checked)} />
              Owner Verified Fact
            </label>
            <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <input type="checkbox" checked={testPublished} onChange={(e) => setTestPublished(e.target.checked)} />
              Published
            </label>
          </div>
          <button type="submit" className="pm-btn">Save Testimonial</button>
          <div style={{ fontSize: 12, color: 'var(--muted)' }}>
            Stored testimonials: {data?.testimonials.length ?? 0}
          </div>
        </form>

        <form className="pm-card" onSubmit={(e) => void saveStatistic(e)} style={{ display: 'grid', gap: 10 }}>
          <strong>Verified Statistics Gate</strong>
          <p style={{ margin: 0, fontSize: 12.5, color: 'var(--muted)' }}>
            Prevents unverified marketing metrics from reaching public pages.
          </p>
          <input className="pm-input" placeholder="Metric ID (optional)" value={statId} onChange={(e) => setStatId(e.target.value)} />
          <input className="pm-input" required placeholder="Metric label (e.g. Shipped client builds)" value={statLabel} onChange={(e) => setStatLabel(e.target.value)} />
          <input className="pm-input" required placeholder="Verified figure" value={statValue} onChange={(e) => setStatValue(e.target.value)} />
          <div style={{ display: 'flex', gap: 14, fontSize: 13 }}>
            <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <input type="checkbox" checked={statVerified} onChange={(e) => setStatVerified(e.target.checked)} />
              Owner Verified Figure
            </label>
            <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <input type="checkbox" checked={statPublished} onChange={(e) => setStatPublished(e.target.checked)} />
              Published
            </label>
          </div>
          <button type="submit" className="pm-btn">Save Statistic</button>
          <div style={{ fontSize: 12, color: 'var(--muted)' }}>
            Stored statistics: {data?.statistics.length ?? 0}
          </div>
        </form>

        <form className="pm-card" onSubmit={(e) => void saveFaq(e)} style={{ display: 'grid', gap: 10 }}>
          <strong>FAQ Manager</strong>
          <input className="pm-input" placeholder="FAQ ID (optional)" value={faqId} onChange={(e) => setFaqId(e.target.value)} />
          <input className="pm-input" required placeholder="Category (Studio / Services / Community)" value={faqCat} onChange={(e) => setFaqCat(e.target.value)} />
          <input className="pm-input" required placeholder="Question" value={faqQ} onChange={(e) => setFaqQ(e.target.value)} />
          <textarea className="pm-textarea" required rows={2} placeholder="Answer..." value={faqA} onChange={(e) => setFaqA(e.target.value)} />
          <button type="submit" className="pm-btn">Save FAQ</button>
          <div style={{ fontSize: 12, color: 'var(--muted)' }}>
            Stored FAQs: {data?.faqs.length ?? 0}
          </div>
        </form>
      </div>
    </div>
  );
}
