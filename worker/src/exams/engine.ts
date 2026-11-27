import type { D1Database } from '@cloudflare/workers-types';
import { nowIso, randomId, sanitizeAuditMetadata } from '../lib/crypto.js';
import { safeJsonParse } from '../lib/http.js';
import { buildNotificationStatement } from '../notifications/service.js';
import { HttpError } from '../types.js';

export const EXAM_GRACE_MS = 15_000;

export interface ExamAttemptRow {
  id: string;
  exam_id: string;
  enrollment_id: string;
  user_id: string;
  attempt_no: number;
  question_ids_json: string;
  started_at_ms: number;
  deadline_ms: number | null;
  submitted_at_ms: number | null;
  score_pct: number | null;
  passed: number | null;
  override_notes: string | null;
  reviewed_by: string | null;
}

export interface SanitizedExamQuestion {
  id: string;
  prompt: string;
  choices: string[];
  selectedIndex: number | null;
}

export async function loadAttemptQuestionsForStudent(
  db: D1Database,
  attempt: ExamAttemptRow
): Promise<SanitizedExamQuestion[]> {
  const qIds = safeJsonParse<string[]>(attempt.question_ids_json, []);
  if (qIds.length === 0) return [];

  const placeholders = qIds.map(() => '?').join(', ');
  const qRows = await db
    .prepare(`SELECT id, prompt, choices_json FROM exam_questions WHERE id IN (${placeholders})`)
    .bind(...qIds)
    .all<{ id: string; prompt: string; choices_json: string }>();

  const answerRows = await db
    .prepare('SELECT question_id, selected_index FROM exam_answers WHERE attempt_id = ?')
    .bind(attempt.id)
    .all<{ question_id: string; selected_index: number }>();

  const answerMap = new Map<string, number>();
  for (const ans of answerRows.results ?? []) {
    answerMap.set(ans.question_id, ans.selected_index);
  }

  const questionById = new Map<string, { prompt: string; choices: string[] }>();
  for (const q of qRows.results ?? []) {
    questionById.set(q.id, {
      prompt: q.prompt,
      choices: safeJsonParse<string[]>(q.choices_json, []),
    });
  }

  const ordered: SanitizedExamQuestion[] = [];
  for (const id of qIds) {
    const q = questionById.get(id);
    if (q) {
      ordered.push({
        id,
        prompt: q.prompt,
        choices: q.choices,
        selectedIndex: answerMap.get(id) ?? null,
      });
    }
  }
  return ordered;
}

export async function gradeAndFinalizeAttempt(
  db: D1Database,
  attemptId: string,
  options: { reason?: string; submittedAtMs?: number } = {}
): Promise<ExamAttemptRow> {
  const attempt = await db
    .prepare('SELECT * FROM exam_attempts WHERE id = ?')
    .bind(attemptId)
    .first<ExamAttemptRow>();
  if (!attempt) {
    throw new HttpError(404, 'ATTEMPT_NOT_FOUND', 'Exam attempt was not found.');
  }
  if (attempt.submitted_at_ms !== null) {
    return attempt;
  }

  const exam = await db
    .prepare('SELECT id, title, pass_threshold_pct FROM entrance_exams WHERE id = ?')
    .bind(attempt.exam_id)
    .first<{ id: string; title: string; pass_threshold_pct: number }>();
  const passThreshold = exam?.pass_threshold_pct ?? 60;

  const qIds = safeJsonParse<string[]>(attempt.question_ids_json, []);
  let correctCount = 0;
  if (qIds.length > 0) {
    const placeholders = qIds.map(() => '?').join(', ');
    const keyRows = await db
      .prepare(`SELECT id, correct_index FROM exam_questions WHERE id IN (${placeholders})`)
      .bind(...qIds)
      .all<{ id: string; correct_index: number }>();
    const ansRows = await db
      .prepare('SELECT question_id, selected_index FROM exam_answers WHERE attempt_id = ?')
      .bind(attempt.id)
      .all<{ question_id: string; selected_index: number }>();

    const ansMap = new Map<string, number>();
    for (const a of ansRows.results ?? []) {
      ansMap.set(a.question_id, a.selected_index);
    }
    for (const q of keyRows.results ?? []) {
      if (ansMap.get(q.id) === q.correct_index) {
        correctCount += 1;
      }
    }
  }

  const total = Math.max(1, qIds.length);
  const scorePct = Math.round((correctCount / total) * 100);
  const passed = scorePct >= passThreshold ? 1 : 0;
  const submittedAtMs = options.submittedAtMs ?? Date.now();
  const ts = nowIso();

  const notif = buildNotificationStatement(db, {
    userId: attempt.user_id,
    category: 'exam',
    title: 'Entrance exam graded',
    body: `Your attempt for ${exam?.title ?? 'Entrance Exam'} was scored (${scorePct}%). Status is awaiting reviewer confirmation.`,
    linkPath: '/society/',
  });

  await db.batch([
    db
      .prepare(
        `UPDATE exam_attempts
         SET submitted_at_ms = ?, score_pct = ?, passed = ?
         WHERE id = ? AND submitted_at_ms IS NULL`
      )
      .bind(submittedAtMs, scorePct, passed, attempt.id),
    db
      .prepare(
        `UPDATE enrollments
         SET status = CASE WHEN status IN ('Submitted', 'Under Review', 'Exam Pending') THEN 'Exam Completed' ELSE status END,
             updated_at = ?
         WHERE id = ?`
      )
      .bind(ts, attempt.enrollment_id),
    notif.statement,
    db
      .prepare(
        `INSERT INTO audit_logs (id, actor_user_id, actor_role, action, target_type, target_id, metadata_json, created_at)
         VALUES (?, ?, 'system', 'exam.attempt.graded', 'exam_attempt', ?, ?, ?)`
      )
      .bind(
        randomId(),
        attempt.user_id,
        attempt.id,
        sanitizeAuditMetadata({
          enrollmentId: attempt.enrollment_id,
          scorePct,
          passed,
          reason: options.reason ?? 'submitted',
        }),
        ts
      ),
  ]);

  const updated = await db
    .prepare('SELECT * FROM exam_attempts WHERE id = ?')
    .bind(attempt.id)
    .first<ExamAttemptRow>();
  if (!updated) {
    throw new HttpError(500, 'EXAM_GRADE_ERROR', 'Failed to read finalized exam attempt.');
  }
  return updated;
}

export async function finalizeAttemptIfExpired(
  db: D1Database,
  attempt: ExamAttemptRow,
  nowMs = Date.now()
): Promise<{ attempt: ExamAttemptRow; expiredNow: boolean }> {
  if (
    attempt.submitted_at_ms === null &&
    attempt.deadline_ms !== null &&
    nowMs > attempt.deadline_ms + EXAM_GRACE_MS
  ) {
    const finalized = await gradeAndFinalizeAttempt(db, attempt.id, {
      reason: 'deadline_expired',
      submittedAtMs: attempt.deadline_ms,
    });
    return { attempt: finalized, expiredNow: true };
  }
  return { attempt, expiredNow: false };
}
