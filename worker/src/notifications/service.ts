import type { D1Database, D1PreparedStatement } from '@cloudflare/workers-types';
import { constantTimeEqual, nowIso, randomId, sanitizeAuditMetadata, toHex } from '../lib/crypto.js';
import type { Env } from '../types.js';

export const DEFAULT_STUDIO_REPLY_TO = 'pixelmintstudiomvs@gmail.com';

export function resolveStudioReplyTo(env: Env): string {
  return env.OFFICIAL_STUDIO_EMAIL?.trim() || DEFAULT_STUDIO_REPLY_TO;
}

export function resolveVerifiedSenderAddress(env: Env, override?: string): string | null {
  const candidate = (override ?? env.EMAIL_FROM ?? env.ARENA_EMAIL_FROM ?? env.TALENT_EMAIL_FROM ?? '').trim();
  if (!candidate) {
    return null;
  }
  // Never allow unverified invented placeholder fallback domains
  if (candidate.toLowerCase().includes('noreply@pixelmintstudiomvs.com') && env.EMAIL_FROM === undefined && env.ARENA_EMAIL_FROM === undefined && env.TALENT_EMAIL_FROM === undefined) {
    return null;
  }
  return candidate;
}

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

export interface OutboxEnqueueParams {
  idempotencyKey: string;
  recipientEmail: string;
  recipientType: 'student' | 'entrant' | 'studio_admin' | 'applicant' | 'contact';
  userId?: string | null | undefined;
  notificationId?: string | null | undefined;
  programme: 'society' | 'arena' | 'studio';
  templateName: string;
  subject: string;
  htmlBody: string;
  textBody: string;
  fromAddress?: string | undefined;
  metadata?: Record<string, unknown> | undefined;
}

export interface OutboxDispatchResult {
  outboxId: string;
  deduplicated: boolean;
  status: 'captured_local' | 'sent' | 'failed' | 'queued';
  providerMessageId: string | null;
}

async function deliverViaResend(
  env: Env,
  row: {
    id: string;
    idempotencyKey: string;
    recipientEmail: string;
    replyTo: string;
    subject: string;
    htmlBody: string;
    textBody: string;
    fromAddress?: string | undefined;
  }
): Promise<{ status: 'captured_local' | 'sent' | 'failed'; providerMessageId: string | null; error?: string }> {
  const apiKey = env.RESEND_API_KEY?.trim();
  const fromAddress = resolveVerifiedSenderAddress(env, row.fromAddress);

  // If live Resend key + verified sender domain are not configured, keep safely captured locally
  if (!apiKey || !fromAddress) {
    return { status: 'captured_local', providerMessageId: null };
  }

  // Never dispatch live network emails for test/synthetic `.local` or `example.com` addresses
  const recipientLower = row.recipientEmail.toLowerCase();
  if (env.ENVIRONMENT !== 'production' && (recipientLower.endsWith('.local') || recipientLower.endsWith('@example.com'))) {
    return { status: 'captured_local', providerMessageId: null };
  }

  // Resend's onboarding@resend.dev sandbox sender can only deliver to the Resend account's
  // own verified email address until a custom sending domain is verified in Resend.
  const senderMatch = fromAddress.match(/<([^>]+)>/);
  const senderEmail = (senderMatch?.[1] ?? fromAddress).trim().toLowerCase();
  const studioEmail = resolveStudioReplyTo(env).trim().toLowerCase();
  if (senderEmail.endsWith('@resend.dev') && recipientLower !== studioEmail) {
    return { status: 'captured_local', providerMessageId: null };
  }

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': row.idempotencyKey,
      },
      body: JSON.stringify({
        from: fromAddress,
        to: [row.recipientEmail],
        reply_to: row.replyTo,
        subject: row.subject,
        html: row.htmlBody,
        text: row.textBody,
      }),
    });

    const data = (await res.json().catch(() => ({}))) as { id?: string; message?: string; name?: string };
    if (res.ok && data.id) {
      return { status: 'sent', providerMessageId: data.id };
    }
    return {
      status: 'failed',
      providerMessageId: null,
      error: data.message ?? `Email provider responded ${res.status}`,
    };
  } catch (err) {
    return {
      status: 'failed',
      providerMessageId: null,
      error: err instanceof Error ? err.message : 'Network error dispatching email',
    };
  }
}

export async function enqueueAndDispatchEmail(
  env: Env,
  db: D1Database,
  params: OutboxEnqueueParams
): Promise<OutboxDispatchResult> {
  const outboxId = randomId();
  const replyTo = resolveStudioReplyTo(env);
  const ts = nowIso();
  const metadataJson = sanitizeAuditMetadata(params.metadata ?? {});

  const insertRes = await db
    .prepare(
      `INSERT INTO email_outbox
       (id, idempotency_key, recipient_email, recipient_type, user_id, notification_id,
        programme, template_name, subject, html_body, text_body, reply_to, status, attempts, metadata_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'queued', 0, ?, ?, ?)
       ON CONFLICT(idempotency_key) DO NOTHING`
    )
    .bind(
      outboxId,
      params.idempotencyKey,
      params.recipientEmail,
      params.recipientType,
      params.userId ?? null,
      params.notificationId ?? null,
      params.programme,
      params.templateName,
      params.subject,
      params.htmlBody,
      params.textBody,
      replyTo,
      metadataJson,
      ts,
      ts
    )
    .run();

  const outboxRow = await db
    .prepare(
      `SELECT id, idempotency_key, recipient_email, reply_to, subject, html_body, text_body, status, provider_message_id
       FROM email_outbox WHERE id = ?`
    )
    .bind(
      (insertRes.meta?.changes ?? 0) === 0
        ? (
            (
              await db
                .prepare('SELECT id FROM email_outbox WHERE idempotency_key = ?')
                .bind(params.idempotencyKey)
                .first<{ id: string }>()
            )?.id ?? outboxId
          )
        : outboxId
    )
    .first<{
      id: string;
      idempotency_key: string;
      recipient_email: string;
      reply_to: string;
      subject: string;
      html_body: string;
      text_body: string;
      status: OutboxDispatchResult['status'];
      provider_message_id: string | null;
    }>();

  if ((insertRes.meta?.changes ?? 0) === 0 && outboxRow && outboxRow.status !== 'queued') {
    return {
      outboxId: outboxRow.id,
      deduplicated: true,
      status: outboxRow.status,
      providerMessageId: outboxRow.provider_message_id,
    };
  }

  return dispatchQueuedOutboxEntry(env, db, outboxRow?.id ?? outboxId, params.fromAddress);
}

/**
 * Claims an atomically queued outbox entry (`status = 'queued' AND attempts = 0`)
 * and dispatches or locally captures it once, syncing any linked student notification.
 */
export async function dispatchQueuedOutboxEntry(
  env: Env,
  db: D1Database,
  outboxId: string,
  fromAddress?: string
): Promise<OutboxDispatchResult> {
  const claimTs = nowIso();
  const claimRes = await db
    .prepare("UPDATE email_outbox SET attempts = 1, updated_at = ? WHERE id = ? AND status = 'queued' AND attempts = 0")
    .bind(claimTs, outboxId)
    .run();

  const row = await db
    .prepare(
      `SELECT id, idempotency_key, recipient_email, reply_to, subject, html_body, text_body,
              status, provider_message_id, notification_id
       FROM email_outbox WHERE id = ?`
    )
    .bind(outboxId)
    .first<{
      id: string;
      idempotency_key: string;
      recipient_email: string;
      reply_to: string;
      subject: string;
      html_body: string;
      text_body: string;
      status: OutboxDispatchResult['status'];
      provider_message_id: string | null;
      notification_id: string | null;
    }>();

  if (!row) {
    throw new Error(`Outbox record ${outboxId} missing during dispatch`);
  }

  if ((claimRes.meta?.changes ?? 0) === 0) {
    return {
      outboxId: row.id,
      deduplicated: true,
      status: row.status === 'queued' ? 'captured_local' : row.status,
      providerMessageId: row.provider_message_id,
    };
  }

  const delivery = await deliverViaResend(env, {
    id: row.id,
    idempotencyKey: row.idempotency_key,
    recipientEmail: row.recipient_email,
    replyTo: row.reply_to,
    subject: row.subject,
    htmlBody: row.html_body,
    textBody: row.text_body,
    fromAddress,
  });

  const nextRetry =
    delivery.status === 'failed' ? new Date(Date.now() + 15 * 60_000).toISOString() : null;
  const doneTs = nowIso();

  await db
    .prepare(
      `UPDATE email_outbox
       SET status = ?,
           attempts = 1,
           next_retry_at = ?,
           provider = ?,
           provider_message_id = ?,
           last_error = ?,
           updated_at = ?,
           sent_at = CASE WHEN ? = 'sent' THEN ? ELSE sent_at END
       WHERE id = ?`
    )
    .bind(
      delivery.status,
      nextRetry,
      delivery.status === 'sent' ? 'resend' : 'local_outbox',
      delivery.providerMessageId,
      delivery.error ?? null,
      doneTs,
      delivery.status,
      doneTs,
      row.id
    )
    .run();

  if (row.notification_id) {
    const notifStatus =
      delivery.status === 'sent' ? 'sent' : delivery.status === 'failed' ? 'failed' : 'in_app_only';
    await db
      .prepare('UPDATE student_notifications SET email_status = ? WHERE id = ?')
      .bind(notifStatus, row.notification_id)
      .run();
  }

  return {
    outboxId: row.id,
    deduplicated: false,
    status: delivery.status,
    providerMessageId: delivery.providerMessageId,
  };
}

export async function retryOutboxEntry(
  env: Env,
  db: D1Database,
  outboxId: string
): Promise<OutboxDispatchResult | null> {
  const row = await db
    .prepare(
      `SELECT id, idempotency_key, recipient_email, reply_to, subject, html_body, text_body, attempts, notification_id
       FROM email_outbox WHERE id = ?`
    )
    .bind(outboxId)
    .first<{
      id: string;
      idempotency_key: string;
      recipient_email: string;
      reply_to: string;
      subject: string;
      html_body: string;
      text_body: string;
      attempts: number;
      notification_id: string | null;
    }>();

  if (!row) return null;

  const retryIdemKey = `${row.idempotency_key}:retry:${row.attempts + 1}`;
  const delivery = await deliverViaResend(env, {
    id: row.id,
    idempotencyKey: retryIdemKey,
    recipientEmail: row.recipient_email,
    replyTo: row.reply_to,
    subject: row.subject,
    htmlBody: row.html_body,
    textBody: row.text_body,
  });

  const ts = nowIso();
  const nextRetry =
    delivery.status === 'failed'
      ? new Date(Date.now() + Math.min(60, Math.pow(2, row.attempts + 1)) * 60_000).toISOString()
      : null;

  await db
    .prepare(
      `UPDATE email_outbox
       SET status = ?,
           attempts = attempts + 1,
           next_retry_at = ?,
           provider_message_id = COALESCE(?, provider_message_id),
           last_error = ?,
           updated_at = ?,
           sent_at = CASE WHEN ? = 'sent' THEN COALESCE(sent_at, ?) ELSE sent_at END
       WHERE id = ?`
    )
    .bind(
      delivery.status,
      nextRetry,
      delivery.providerMessageId,
      delivery.error ?? null,
      ts,
      delivery.status,
      ts,
      row.id
    )
    .run();

  if (row.notification_id) {
    const notifStatus =
      delivery.status === 'sent' ? 'sent' : delivery.status === 'failed' ? 'failed' : 'in_app_only';
    await db
      .prepare('UPDATE student_notifications SET email_status = ? WHERE id = ?')
      .bind(notifStatus, row.notification_id)
      .run();
  }

  return {
    outboxId: row.id,
    deduplicated: false,
    status: delivery.status,
    providerMessageId: delivery.providerMessageId,
  };
}

export async function verifyResendWebhookSignature(
  secret: string,
  rawBody: string,
  headers: { svixId?: string | null | undefined; svixTimestamp?: string | null | undefined; svixSignature?: string | null | undefined }
): Promise<boolean> {
  if (!secret || !headers.svixId || !headers.svixTimestamp || !headers.svixSignature) {
    return false;
  }

  const tsSec = Number(headers.svixTimestamp);
  if (!Number.isFinite(tsSec) || Math.abs(Date.now() / 1000 - tsSec) > 300) {
    return false;
  }

  const secretPart = secret.startsWith('whsec_') ? secret.slice(6) : secret;
  let secretBytes: Uint8Array;
  try {
    const bin = atob(secretPart);
    secretBytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) {
      secretBytes[i] = bin.charCodeAt(i);
    }
  } catch {
    secretBytes = new TextEncoder().encode(secretPart);
  }

  const key = await crypto.subtle.importKey(
    'raw',
    secretBytes.buffer.slice(secretBytes.byteOffset, secretBytes.byteOffset + secretBytes.byteLength) as ArrayBuffer,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );

  const signedContent = new TextEncoder().encode(`${headers.svixId}.${headers.svixTimestamp}.${rawBody}`);
  const sigBuf = await crypto.subtle.sign('HMAC', key, signedContent);
  const sigBytes = new Uint8Array(sigBuf);
  let binSig = '';
  for (const b of sigBytes) binSig += String.fromCharCode(b);
  const expectedBase64 = btoa(binSig);

  const candidates = headers.svixSignature.split(' ').map((part) => part.replace(/^v1,/, '').trim());
  return candidates.some((cand) => Boolean(cand) && constantTimeEqual(cand, expectedBase64));
}

export async function processEmailWebhookEvent(
  db: D1Database,
  params: {
    eventId: string;
    eventType: string;
    providerMessageId?: string | null;
    payload: Record<string, unknown>;
  }
): Promise<{ deduplicated: boolean; outboxUpdated: boolean; outboxStatus?: string }> {
  const ts = nowIso();
  const targetOutbox = params.providerMessageId
    ? await db
        .prepare('SELECT id, notification_id FROM email_outbox WHERE provider_message_id = ? LIMIT 1')
        .bind(params.providerMessageId)
        .first<{ id: string; notification_id: string | null }>()
    : null;

  const insertEvt = await db
    .prepare(
      `INSERT INTO email_webhook_events
       (event_id, provider, event_type, provider_message_id, outbox_id, payload_json, received_at)
       VALUES (?, 'resend', ?, ?, ?, ?, ?)
       ON CONFLICT(event_id) DO NOTHING`
    )
    .bind(
      params.eventId,
      params.eventType,
      params.providerMessageId ?? null,
      targetOutbox?.id ?? null,
      sanitizeAuditMetadata(params.payload),
      ts
    )
    .run();

  if ((insertEvt.meta?.changes ?? 0) === 0) {
    return { deduplicated: true, outboxUpdated: false };
  }

  if (!targetOutbox) {
    return { deduplicated: false, outboxUpdated: false };
  }

  const nextStatus =
    params.eventType === 'email.delivered'
      ? 'delivered'
      : params.eventType === 'email.bounced'
        ? 'bounced'
        : params.eventType === 'email.complained'
          ? 'complained'
          : params.eventType === 'email.delivery_delayed' || params.eventType === 'email.failed'
            ? 'failed'
            : null;

  if (!nextStatus) {
    return { deduplicated: false, outboxUpdated: false };
  }

  const lastError =
    nextStatus === 'bounced' || nextStatus === 'complained' || nextStatus === 'failed'
      ? `Webhook event: ${params.eventType}`
      : null;

  await db
    .prepare(
      'UPDATE email_outbox SET status = ?, last_error = COALESCE(?, last_error), updated_at = ? WHERE id = ?'
    )
    .bind(nextStatus, lastError, ts, targetOutbox.id)
    .run();

  if (targetOutbox.notification_id && (nextStatus === 'bounced' || nextStatus === 'failed')) {
    await db
      .prepare("UPDATE student_notifications SET email_status = 'failed' WHERE id = ?")
      .bind(targetOutbox.notification_id)
      .run();
  }

  return { deduplicated: false, outboxUpdated: true, outboxStatus: nextStatus };
}

export async function dispatchEmailNotification(
  env: Env,
  db: D1Database,
  params: {
    notificationId: string;
    toEmail: string;
    subject: string;
    textBody: string;
    htmlBody?: string | undefined;
    fromAddress?: string | undefined;
  }
): Promise<'in_app_only' | 'sent' | 'deferred'> {
  const res = await enqueueAndDispatchEmail(env, db, {
    idempotencyKey: `notif:${params.notificationId}`,
    recipientEmail: params.toEmail,
    recipientType: 'student',
    notificationId: params.notificationId,
    programme: 'studio',
    templateName: 'notification',
    subject: params.subject,
    htmlBody: params.htmlBody ?? `<p>${params.textBody}</p>`,
    textBody: params.textBody,
    fromAddress: params.fromAddress,
  });
  return res.status === 'sent' ? 'sent' : res.status === 'failed' ? 'deferred' : 'in_app_only';
}

export { toHex };
