export interface RenderedEmailTemplate {
  subject: string;
  htmlBody: string;
  textBody: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function normalizeBaseUrl(url: string | undefined, fallback: string): string {
  return (url?.trim() || fallback).replace(/\/$/, '');
}

function renderEmailShell(params: {
  kicker: string;
  headline: string;
  greetingName: string;
  paragraphs: string[];
  details?: Array<[string, string]>;
  ctaLabel: string;
  ctaHref: string;
  replyTo: string;
}): { htmlBody: string; textBody: string } {
  const safeKicker = escapeHtml(params.kicker);
  const safeHeadline = escapeHtml(params.headline);
  const safeName = escapeHtml(params.greetingName);
  const safeCtaLabel = escapeHtml(params.ctaLabel);
  const safeCtaHref = escapeHtml(params.ctaHref);
  const safeReplyTo = escapeHtml(params.replyTo);

  const paragraphsHtml = params.paragraphs
    .map(
      (p) =>
        `<p style="margin:0 0 14px;color:#1b2620;font-size:15px;line-height:1.6;">${escapeHtml(p)}</p>`
    )
    .join('');

  const detailsHtml =
    params.details && params.details.length > 0
      ? `<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="margin:18px 0;border-collapse:collapse;background:#f5f5e9;border:1px solid #d7dcd1;border-radius:10px;">
          ${params.details
            .map(
              ([k, v]) => `<tr>
                <td style="padding:10px 14px;border-bottom:1px solid #e2e6dd;font-family:'Courier New',monospace;font-size:12px;color:#516056;text-transform:uppercase;letter-spacing:0.06em;width:38%;">${escapeHtml(k)}</td>
                <td style="padding:10px 14px;border-bottom:1px solid #e2e6dd;font-size:14px;font-weight:600;color:#0b0b0c;">${escapeHtml(v)}</td>
              </tr>`
            )
            .join('')}
        </table>`
      : '';

  const htmlBody = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${safeHeadline}</title>
</head>
<body style="margin:0;padding:24px 12px;background:#f5f5e9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0b0b0c;">
  <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:580px;margin:0 auto;background:#fdfef8;border:1px solid #d7dcd1;border-radius:14px;overflow:hidden;">
    <tr>
      <td style="padding:20px 24px;background:#103b2a;border-bottom:3px solid #a7d987;">
        <div style="font-family:'Courier New',monospace;font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:#c6f432;margin-bottom:6px;">
          PIXELMINT STUDIO MVS · ${safeKicker}
        </div>
        <h1 style="margin:0;font-size:21px;line-height:1.25;font-weight:600;color:#fdfef8;">
          ${safeHeadline}
        </h1>
      </td>
    </tr>
    <tr>
      <td style="padding:24px;">
        <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#1b2620;">Hi ${safeName},</p>
        ${paragraphsHtml}
        ${detailsHtml}
        <div style="margin:22px 0 8px;">
          <a href="${safeCtaHref}" style="display:inline-block;padding:12px 20px;background:#c6f432;color:#0b0b0c;text-decoration:none;font-weight:700;font-size:14px;border-radius:8px;border:1px solid #0b0b0c;">
            ${safeCtaLabel} →
          </a>
        </div>
      </td>
    </tr>
    <tr>
      <td style="padding:16px 24px;background:#f5f5e9;border-top:1px solid #e2e6dd;font-size:12px;line-height:1.5;color:#516056;">
        PixelMint Studio MVS · Media and Visual Systems<br />
        Reply directly to <a href="mailto:${safeReplyTo}" style="color:#11281d;font-weight:600;">${safeReplyTo}</a> for assistance.<br />
        Never reply with passwords or private Student Access Keys.
      </td>
    </tr>
  </table>
</body>
</html>`;

  const detailsText =
    params.details && params.details.length > 0
      ? `\n${params.details.map(([k, v]) => `- ${k}: ${v}`).join('\n')}\n`
      : '\n';

  const textBody = [
    `PIXELMINT STUDIO MVS — ${params.kicker}`,
    params.headline,
    '',
    `Hi ${params.greetingName},`,
    '',
    ...params.paragraphs,
    detailsText.trimEnd(),
    `${params.ctaLabel}: ${params.ctaHref}`,
    '',
    `Questions? Reply to ${params.replyTo}.`,
  ]
    .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
    .join('\n');

  return { htmlBody, textBody };
}

export function buildSocietyApplicationReceiptEmail(params: {
  siteUrl?: string | undefined;
  replyTo: string;
  fullName: string;
  studentHandle: string;
  referenceCode: string;
  courseTitle: string;
  cohortName: string;
  examRequired: boolean;
  waitlisted?: boolean | undefined;
}): RenderedEmailTemplate {
  const base = normalizeBaseUrl(params.siteUrl, 'https://pixelmintstudiomvs.com');
  const nextHref = params.examRequired ? `${base}/society/exam/` : `${base}/society/status/`;
  const nextLabel = params.examRequired ? 'Open Entrance Exam' : 'Check Application Status';
  const statusSummary = params.waitlisted
    ? 'Your application is saved and placed on the cohort waitlist.'
    : params.examRequired
      ? 'Your application is recorded. Complete the 30-question timed entrance exam next so reviewers can evaluate your admission.'
      : 'Your application is recorded and queued for Society reviewer evaluation.';

  const subject = `[PixelMint Society] Application Received — ${params.studentHandle}`;
  const { htmlBody, textBody } = renderEmailShell({
    kicker: 'PIXELMINT SOCIETY RECEIPT',
    headline: 'Your Society application has been received',
    greetingName: params.fullName,
    paragraphs: [statusSummary, 'Keep your Student ID and application reference for status lookups and certificates.'],
    details: [
      ['Student ID', params.studentHandle],
      ['Reference Code', params.referenceCode],
      ['Track & Cohort', `${params.courseTitle} (${params.cohortName})`],
      ['Next Step', params.examRequired ? 'Start 15-minute entrance exam' : 'Await admission review'],
    ],
    ctaLabel: nextLabel,
    ctaHref: nextHref,
    replyTo: params.replyTo,
  });
  return { subject, htmlBody, textBody };
}

export function buildSocietyWelcomeEmail(params: {
  siteUrl?: string | undefined;
  replyTo: string;
  fullName: string;
  studentHandle: string;
  referenceCode: string;
  courseTitle: string;
  cohortName: string;
  status: string;
}): RenderedEmailTemplate {
  const base = normalizeBaseUrl(params.siteUrl, 'https://pixelmintstudiomvs.com');
  const subject = `[PixelMint Society] Enrolment Confirmed — ${params.courseTitle}`;
  const isEnrolled = params.status === 'Enrolled';
  const details: Array<[string, string]> = [
    ['Student ID', params.studentHandle],
    ['Reference Code', params.referenceCode],
    ['Status', params.status],
    ['Course & Cohort', `${params.courseTitle} (${params.cohortName})`],
    ['Live Class & Materials', 'Inside authenticated Student Portal (#live-session & #curriculum)'],
  ];
  const { htmlBody, textBody } = renderEmailShell({
    kicker: 'PIXELMINT SOCIETY WELCOME',
    headline: `Welcome to PixelMint Society, ${params.fullName}`,
    greetingName: params.fullName,
    paragraphs: [
      isEnrolled
        ? 'Your enrolment is confirmed. Open your authenticated Society Portal to continue lessons, submit deliverables, and view your Live Cohort Session details.'
        : 'Your admission has been approved! Sign in to review your status card and prepare your private Student Access Key.',
      'For privacy and security, private live-class links, Student Access Keys (PMS-STU-), and confidential course files are never sent by email—you will find them inside your authenticated Student Portal once signed in.',
    ],
    details,
    ctaLabel: isEnrolled ? 'Open Student Learning Portal' : 'Open Student Admission Kit',
    ctaHref: isEnrolled ? `${base}/society/portal/` : `${base}/society/status/`,
    replyTo: params.replyTo,
  });
  return { subject, htmlBody, textBody };
}

export function buildSocietyCertificateEmail(params: {
  siteUrl?: string | undefined;
  replyTo: string;
  fullName: string;
  studentHandle?: string | null | undefined;
  courseTitle: string;
  certificateNumber: string;
}): RenderedEmailTemplate {
  const base = normalizeBaseUrl(params.siteUrl, 'https://pixelmintstudiomvs.com');
  const verifyHref = `${base}/society/verify/?ref=${encodeURIComponent(params.certificateNumber)}`;
  const subject = `[PixelMint Society] Verified Certificate Issued (${params.certificateNumber})`;
  const { htmlBody, textBody } = renderEmailShell({
    kicker: 'CERTIFICATE ISSUED',
    headline: `Congratulations — your ${params.courseTitle} certificate is ready`,
    greetingName: params.fullName,
    paragraphs: [
      'You have completed all required lessons and coursework approvals. Your verified PDF certificate with QR verification code is ready inside the Student Portal.',
    ],
    details: [
      ['Certificate ID', params.certificateNumber],
      ...(params.studentHandle ? ([['Student ID', params.studentHandle]] as Array<[string, string]>) : []),
      ['Programme', params.courseTitle],
      ['Verification Link', verifyHref],
    ],
    ctaLabel: 'Verify Certificate Online',
    ctaHref: verifyHref,
    replyTo: params.replyTo,
  });
  return { subject, htmlBody, textBody };
}

export function buildArenaWelcomeEmail(params: {
  siteUrl?: string | undefined;
  replyTo: string;
  fullName: string;
  arenaHandle: string;
  referenceCode: string;
  challengeTitle: string;
  assignedTheme?: string | null | undefined;
  assignedPrompt?: string | null | undefined;
  endsAt?: string | null | undefined;
  timezone: string;
}): RenderedEmailTemplate {
  const base = normalizeBaseUrl(params.siteUrl, 'https://pixelmintstudiomvs.com');
  const passUrl = `${base}/arena/submit/`;
  const deadlineDisplay = params.endsAt
    ? `${params.endsAt} (${params.timezone})`
    : `Confirmed challenge window (${params.timezone})`;

  const subject = `[PixelMint Creative Arena] Welcome & Entrant Pass — ${params.arenaHandle}`;
  const paragraphs = [
    `You are registered for ${params.challengeTitle}, a 100% human-created, human-judged design competition.`,
    params.assignedPrompt
      ? `Assigned Brief (${params.assignedTheme ?? 'Design Brief'}): ${params.assignedPrompt}`
      : 'Sign in to your Entrant Pass link below to inspect your full brief and save drafts before the deadline.',
    'All submissions must be manually crafted without generative AI imagery or automated layouts.',
  ];
  const { htmlBody, textBody } = renderEmailShell({
    kicker: 'PIXELMINT CREATIVE ARENA',
    headline: 'Your Arena Entrant Pass & Design Brief',
    greetingName: params.fullName,
    paragraphs,
    details: [
      ['Entrant ID', params.arenaHandle],
      ['Entry Reference', params.referenceCode],
      ['Challenge', params.challengeTitle],
      ...(params.assignedTheme ? ([['Brief Theme', params.assignedTheme]] as Array<[string, string]>) : []),
      ['Deadline', deadlineDisplay],
      ['Entrant Pass Link', passUrl],
    ],
    ctaLabel: 'Open Entrant Pass & Submit Artwork',
    ctaHref: passUrl,
    replyTo: params.replyTo,
  });
  return { subject, htmlBody, textBody };
}

export function buildArenaSubmissionReceiptEmail(params: {
  siteUrl?: string | undefined;
  replyTo: string;
  fullName: string;
  arenaHandle?: string | null | undefined;
  referenceCode: string;
  challengeTitle: string;
  submissionTitle: string;
  submissionVersion: number;
  toolsUsed: string;
  endsAt?: string | null | undefined;
  timezone: string;
}): RenderedEmailTemplate {
  const base = normalizeBaseUrl(params.siteUrl, 'https://pixelmintstudiomvs.com');
  const passUrl = `${base}/arena/submit/`;
  const subject = `[PixelMint Creative Arena] Submission Receipt v${params.submissionVersion} — ${params.submissionTitle}`;
  const deadlineDisplay = params.endsAt
    ? `${params.endsAt} (${params.timezone})`
    : `Confirmed challenge deadline (${params.timezone})`;
  const { htmlBody, textBody } = renderEmailShell({
    kicker: 'FINAL SUBMISSION RECEIVED',
    headline: 'Your final Creative Arena entry is queued for human jury review',
    greetingName: params.fullName,
    paragraphs: [
      `We received your 100% human-created entry "${params.submissionTitle}" (revision v${params.submissionVersion}) for ${params.challengeTitle}.`,
      'Your artwork stays private until human jury moderation completes. If moderators approve and you opted into exhibition, it will appear in the gallery with your chosen credit.',
      'Need to update your artwork or disclosures before the deadline? Visit your Entrant Pass prior to approval.',
    ],
    details: [
      ...(params.arenaHandle ? ([['Entrant ID', params.arenaHandle]] as Array<[string, string]>) : []),
      ['Entry Reference', params.referenceCode],
      ['Entry Title & Version', `${params.submissionTitle} (v${params.submissionVersion})`],
      ['Tools Disclosed', params.toolsUsed],
      ['Deadline', deadlineDisplay],
    ],
    ctaLabel: 'Open Entrant Pass & Status',
    ctaHref: passUrl,
    replyTo: params.replyTo,
  });
  return { subject, htmlBody, textBody };
}

export function buildArenaModerationEmail(params: {
  siteUrl?: string | undefined;
  replyTo: string;
  fullName: string;
  arenaHandle?: string | null | undefined;
  submissionTitle: string;
  moderationStatus: string;
  entrantFeedback?: string | null | undefined;
}): RenderedEmailTemplate {
  const base = normalizeBaseUrl(params.siteUrl, 'https://pixelmintstudiomvs.com');
  const subject = `[PixelMint Creative Arena] Jury Update — ${params.submissionTitle}`;
  const { htmlBody, textBody } = renderEmailShell({
    kicker: 'ARENA JURY REVIEW',
    headline: `Submission status: ${params.moderationStatus}`,
    greetingName: params.fullName,
    paragraphs: [
      `Your human-created Arena submission "${params.submissionTitle}" has been reviewed by the moderation jury.`,
      ...(params.entrantFeedback ? [`Feedback: ${params.entrantFeedback}`] : []),
    ],
    details: [
      ...(params.arenaHandle ? ([['Entrant ID', params.arenaHandle]] as Array<[string, string]>) : []),
      ['Entry Title', params.submissionTitle],
      ['Status', params.moderationStatus],
    ],
    ctaLabel: 'Open Entrant Pass & Feedback',
    ctaHref: `${base}/arena/submit/`,
    replyTo: params.replyTo,
  });
  return { subject, htmlBody, textBody };
}

export function buildStudioAdminNoticeEmail(params: {
  consoleUrl?: string | undefined;
  replyTo: string;
  programme: 'society' | 'arena' | 'studio';
  eventTitle: string;
  referenceLabel: string;
  referenceValue: string;
  summaryLine: string;
  consolePath: string;
}): RenderedEmailTemplate {
  const consoleBase = normalizeBaseUrl(params.consoleUrl, 'https://console.pixelmintstudiomvs.com');
  const targetUrl = `${consoleBase}${params.consolePath.startsWith('/') ? params.consolePath : `/${params.consolePath}`}`;
  const subject = `[PixelMint Inbox] ${params.eventTitle} (${params.referenceValue})`;
  const { htmlBody, textBody } = renderEmailShell({
    kicker: `STUDIO QUEUE · ${params.programme.toUpperCase()}`,
    headline: params.eventTitle,
    greetingName: 'PixelMint Studio Team',
    paragraphs: [
      params.summaryLine,
      'This inbox notice contains minimal metadata only. Open the private PixelMint Console to inspect records and act.',
    ],
    details: [
      [params.referenceLabel, params.referenceValue],
      ['Console Queue', targetUrl],
    ],
    ctaLabel: 'Review in PixelMint Console',
    ctaHref: targetUrl,
    replyTo: params.replyTo,
  });
  return { subject, htmlBody, textBody };
}

export function buildClientReceiptEmail(p:{name:string;service:string;reference:string;replyTo:string;site:string|undefined}):RenderedEmailTemplate {
  const subject='PixelMint Studio MVS · We received your project enquiry';
  return {subject,...renderEmailShell({kicker:'Studio enquiries',headline:'Your project brief is with the studio.',
    greetingName:p.name,paragraphs:['Thank you for sharing your project. Our team will review your brief and reply to discuss the scope and next steps. Keep your reference if you want to add anything.'],
    details:[['Service',p.service],['Enquiry reference',p.reference]],ctaLabel:'Explore studio work',
    ctaHref:normalizeBaseUrl(p.site,'http://localhost:3000')+'/work/',replyTo:p.replyTo})};
}
