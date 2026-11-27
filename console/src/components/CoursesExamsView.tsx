'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { BookPlus, Megaphone, PlusCircle } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useConsoleSession } from './ConsoleSessionProvider';

interface CourseRow {
  id: string;
  slug: string;
  title: string;
  description: string;
  capstone_brief: string;
  published: number;
  verified: number;
}

interface CohortRow {
  id: string;
  course_id: string;
  name: string;
  status: string;
  exam_required: number;
}

interface ExamRow {
  id: string;
  cohort_id: string | null;
  title: string;
  duration_minutes: number;
  question_count: number;
  pass_threshold_pct: number;
}

interface QuestionRow {
  id: string;
  prompt: string;
  choices_json: string;
  correct_index: number;
}

export function CoursesExamsView() {
  const { getToken } = useConsoleSession();
  const [courses, setCourses] = useState<CourseRow[]>([]);
  const [cohorts, setCohorts] = useState<CohortRow[]>([]);
  const [exams, setExams] = useState<ExamRow[]>([]);
  const [selectedExamId, setSelectedExamId] = useState<string>('');
  const [questions, setQuestions] = useState<QuestionRow[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  // Forms
  const [newCourseTitle, setNewCourseTitle] = useState('');
  const [newCourseDesc, setNewCourseDesc] = useState('');
  const [newCohortCourse, setNewCohortCourse] = useState('');
  const [newCohortName, setNewCohortName] = useState('');
  const [qPrompt, setQPrompt] = useState('');
  const [qChoices, setQChoices] = useState('Option A | Option B | Option C | Option D');
  const [qCorrect, setQCorrect] = useState(0);
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');

  async function loadAll() {
    try {
      const res = await apiRequest<{ courses: CourseRow[]; cohorts: CohortRow[]; exams: ExamRow[] }>(
        '/console/society/courses',
        getToken
      );
      setErr(null);
      setCourses(res.courses);
      setCohorts(res.cohorts);
      setExams(res.exams);
      if (!newCohortCourse && res.courses[0]) {
        setNewCohortCourse(res.courses[0].id);
      }
      if (!selectedExamId && res.exams[0]) {
        setSelectedExamId(res.exams[0].id);
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to load courses.');
    }
  }

  async function loadExamQuestions(examId: string) {
    if (!examId) return;
    try {
      const res = await apiRequest<{ questions: QuestionRow[] }>(
        `/console/society/exams/${encodeURIComponent(examId)}`,
        getToken
      );
      setQuestions(res.questions);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to load exam questions.');
    }
  }

  useEffect(() => {
    let active = true;
    void apiRequest<{ courses: CourseRow[]; cohorts: CohortRow[]; exams: ExamRow[] }>(
      '/console/society/courses',
      getToken
    )
      .then((res) => {
        if (!active) return;
        setErr(null);
        setCourses(res.courses);
        setCohorts(res.cohorts);
        setExams(res.exams);
        if (res.courses[0]) setNewCohortCourse(res.courses[0].id);
        if (res.exams[0]) setSelectedExamId(res.exams[0].id);
      })
      .catch((e) => {
        if (!active) return;
        setErr(e instanceof Error ? e.message : 'Failed to load courses.');
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!selectedExamId) return;
    let active = true;
    void apiRequest<{ questions: QuestionRow[] }>(
      `/console/society/exams/${encodeURIComponent(selectedExamId)}`,
      getToken
    )
      .then((res) => {
        if (active) setQuestions(res.questions);
      })
      .catch((e) => {
        if (active) setErr(e instanceof Error ? e.message : 'Failed to load exam questions.');
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedExamId]);

  async function handleToggleCoursePublish(c: CourseRow) {
    await apiRequest(`/console/society/courses/${encodeURIComponent(c.id)}`, getToken, {
      method: 'PUT',
      body: JSON.stringify({ published: c.published !== 1 }),
    });
    setMsg(`Course "${c.title}" updated.`);
    await loadAll();
  }

  async function handleCohortStatus(cohort: CohortRow, status: string) {
    await apiRequest(`/console/society/cohorts/${encodeURIComponent(cohort.id)}`, getToken, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    setMsg(`Cohort "${cohort.name}" is now ${status}.`);
    await loadAll();
  }

  async function handleCreateCourse(e: FormEvent) {
    e.preventDefault();
    await apiRequest('/console/society/courses', getToken, {
      method: 'POST',
      body: JSON.stringify({
        title: newCourseTitle,
        description: newCourseDesc,
        published: false,
        verified: false,
      }),
    });
    setNewCourseTitle('');
    setNewCourseDesc('');
    setMsg('New draft course created.');
    await loadAll();
  }

  async function handleCreateCohort(e: FormEvent) {
    e.preventDefault();
    await apiRequest('/console/society/cohorts', getToken, {
      method: 'POST',
      body: JSON.stringify({
        courseId: newCohortCourse,
        name: newCohortName,
        status: 'upcoming',
      }),
    });
    setNewCohortName('');
    setMsg('New cohort created.');
    await loadAll();
  }

  async function handleAddQuestion(e: FormEvent) {
    e.preventDefault();
    if (!selectedExamId) return;
    const choices = qChoices
      .split('|')
      .map((s) => s.trim())
      .filter(Boolean);
    await apiRequest(`/console/society/exams/${encodeURIComponent(selectedExamId)}/questions`, getToken, {
      method: 'POST',
      body: JSON.stringify({
        prompt: qPrompt,
        choices,
        correctIndex: qCorrect,
      }),
    });
    setQPrompt('');
    setMsg('Question added to exam bank.');
    await loadExamQuestions(selectedExamId);
  }

  async function handleAnnouncement(e: FormEvent) {
    e.preventDefault();
    await apiRequest('/console/society/announcements', getToken, {
      method: 'POST',
      body: JSON.stringify({ scope: 'society', title: annTitle, body: annBody }),
    });
    setAnnTitle('');
    setAnnBody('');
    setMsg('Announcement published to Society learners.');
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
        <h2 style={{ margin: 0, fontSize: 17 }}>Society Courses & Cohorts</h2>
        <div className="pm-table-wrap">
          <table className="pm-table">
            <thead>
              <tr>
                <th>Course</th>
                <th>Description</th>
                <th>Published</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {courses.map((c) => (
                <tr key={c.id}>
                  <td>
                    <strong>{c.title}</strong>
                    <div className="pm-mono" style={{ fontSize: 11.5, color: 'var(--muted)' }}>{c.id}</div>
                  </td>
                  <td style={{ fontSize: 13 }}>{c.description}</td>
                  <td>
                    <span className={`pm-badge ${c.published === 1 ? 'pm-badge-ok' : 'pm-badge-warn'}`}>
                      {c.published === 1 ? 'Published' : 'Draft'}
                    </span>
                  </td>
                  <td>
                    <button type="button" className="pm-btn pm-btn-ghost" onClick={() => void handleToggleCoursePublish(c)}>
                      {c.published === 1 ? 'Unpublish' : 'Publish'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <h3 style={{ marginBottom: 4, fontSize: 15 }}>Active Cohorts</h3>
        <div className="pm-table-wrap">
          <table className="pm-table">
            <thead>
              <tr>
                <th>Cohort</th>
                <th>Course ID</th>
                <th>Status</th>
                <th>Change Status</th>
              </tr>
            </thead>
            <tbody>
              {cohorts.map((ch) => (
                <tr key={ch.id}>
                  <td>
                    <strong>{ch.name}</strong>
                    <div className="pm-mono" style={{ fontSize: 11.5, color: 'var(--muted)' }}>{ch.id}</div>
                  </td>
                  <td className="pm-mono">{ch.course_id}</td>
                  <td>
                    <span className="pm-badge">{ch.status}</span>
                  </td>
                  <td>
                    <select
                      className="pm-select"
                      style={{ width: 'auto' }}
                      value={ch.status}
                      onChange={(e) => void handleCohortStatus(ch, e.target.value)}
                    >
                      <option value="upcoming">upcoming</option>
                      <option value="open">open</option>
                      <option value="closed">closed</option>
                      <option value="completed">completed</option>
                      <option value="archived">archived</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: 18 }}>
        <form className="pm-card" onSubmit={(e) => void handleCreateCourse(e)} style={{ display: 'grid', gap: 10 }}>
          <strong style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <BookPlus size={16} />
            Create New Track (Draft)
          </strong>
          <input className="pm-input" required placeholder="Course title" value={newCourseTitle} onChange={(e) => setNewCourseTitle(e.target.value)} />
          <textarea className="pm-textarea" required rows={2} placeholder="Course summary..." value={newCourseDesc} onChange={(e) => setNewCourseDesc(e.target.value)} />
          <button type="submit" className="pm-btn">Create Course</button>
        </form>

        <form className="pm-card" onSubmit={(e) => void handleCreateCohort(e)} style={{ display: 'grid', gap: 10 }}>
          <strong style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <PlusCircle size={16} />
            Add New Cohort Intake
          </strong>
          <select className="pm-select" value={newCohortCourse} onChange={(e) => setNewCohortCourse(e.target.value)}>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>{c.title}</option>
            ))}
          </select>
          <input className="pm-input" required placeholder="Cohort name (e.g. Winter 2026)" value={newCohortName} onChange={(e) => setNewCohortName(e.target.value)} />
          <button type="submit" className="pm-btn">Create Cohort</button>
        </form>

        <form className="pm-card" onSubmit={(e) => void handleAnnouncement(e)} style={{ display: 'grid', gap: 10 }}>
          <strong style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Megaphone size={16} />
            Publish Society Announcement
          </strong>
          <input className="pm-input" required placeholder="Announcement title" value={annTitle} onChange={(e) => setAnnTitle(e.target.value)} />
          <textarea className="pm-textarea" required rows={2} placeholder="Details shown on public Society & student portals..." value={annBody} onChange={(e) => setAnnBody(e.target.value)} />
          <button type="submit" className="pm-btn pm-btn-lime">Post Announcement</button>
        </form>
      </div>

      <section className="pm-card" style={{ display: 'grid', gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <h2 style={{ margin: 0, fontSize: 17 }}>Entrance Exam Question Bank ({questions.length})</h2>
          <select className="pm-select" style={{ width: 'auto' }} value={selectedExamId} onChange={(e) => setSelectedExamId(e.target.value)}>
            {exams.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.title} ({ex.duration_minutes}m / pass {ex.pass_threshold_pct}%)
              </option>
            ))}
          </select>
        </div>

        <form onSubmit={(e) => void handleAddQuestion(e)} style={{ display: 'grid', gap: 10, padding: 14, background: 'var(--stock)', borderRadius: 12 }}>
          <strong style={{ fontSize: 13.5 }}>Add Entrance Question</strong>
          <input className="pm-input" required placeholder="Question prompt" value={qPrompt} onChange={(e) => setQPrompt(e.target.value)} />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 120px', gap: 10 }}>
            <input
              className="pm-input"
              required
              placeholder="Pipe-separated choices: Option A | Option B | Option C | Option D"
              value={qChoices}
              onChange={(e) => setQChoices(e.target.value)}
            />
            <input
              className="pm-input"
              type="number"
              min={0}
              max={10}
              value={qCorrect}
              onChange={(e) => setQCorrect(Number(e.target.value))}
              title="0-based index of correct answer"
            />
          </div>
          <button type="submit" className="pm-btn" style={{ justifySelf: 'start' }}>
            Save Question
          </button>
        </form>
      </section>
    </div>
  );
}
