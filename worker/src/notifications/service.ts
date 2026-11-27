import type { D1Database, D1PreparedStatement } from '@cloudflare/workers-types';
import { nowIso, randomId } from '../lib/crypto.js';
import type { Env } from '../types.js';

export function buildNotificationStatement(
  db: D1Database,
  params: {
    userId: string;
    category: string;
    title: string;
    body: string;
    linkPath?: string | null;
    emailStatus?: 'in_app_only' | 'sent' | 'deferred' | 'failed';
  }
): { id: string; statement: D1PreparedStatement } {
  const id = randomId();
  const statement = db
    .prepare(
      `INSERT INTO student_notifications
       (id, user_id, category, title, body, link_path, email_status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      id,
      params.userId,
      params.category,
      params.title,
      params.body,
      params.linkPath ?? null,
      params.emailStatus ?? 'in_app_only',
      nowIso()
    );
  return { id, statement };
}

export async function dispatchEmailNotification(
  env: Env,
  db: D1Database,
  params: {
    notificationId: string;
    toEmail: string;
    subject: string;
    textBody: string;
    fromAddress?: string;
  }
): Promise<'in_app_only' | 'sent' | 'deferred'> {
  const apiKey = env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    return 'in_app_only';
  }

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: params.fromAddress ?? env.ARENA_EMAIL_FROM ?? 'PixelMint Society <noreply@pixelmintstudiomvs.com>',
        to: [params.toEmail],
        subject: params.subject,
        text: params.textBody,
      }),
    });
    const status = res.ok ? 'sent' : 'deferred';
    await db
      .prepare('UPDATE student_notifications SET email_status = ? WHERE id = ?')
      .bind(status, params.notificationId)
      .run();
    return status;
  } catch {
    await db
      .prepare('UPDATE student_notifications SET email_status = ? WHERE id = ?')
      .bind('deferred', params.notificationId)
      .run();
    return 'deferred';
  }
}
