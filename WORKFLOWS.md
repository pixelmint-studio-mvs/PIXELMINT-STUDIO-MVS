# PIXELMINT STUDIO MVS — PLATFORM WORKFLOWS & QUOTA REFERENCE

## 1. Student Enrollment State Machine

```mermaid
stateDiagram-v2
    [*] --> Draft
    Draft --> Submitted : Student submits application
    Draft --> ExamPending : Exam required on cohort
    Submitted --> UnderReview : Reviewer opens record
    Submitted --> ExamPending : Entrance test assigned
    UnderReview --> InformationRequired : Clarifications requested
    InformationRequired --> Submitted : Student updates dossier
    ExamPending --> ExamCompleted : Server auto-grades on submit or deadline
    ExamCompleted --> Approved : Reviewer approves candidate
    ExamCompleted --> Rejected : Reviewer declines candidate
    Approved --> Enrolled : Seat confirmed + Portal unlocked (+ Key recovery/issue)
    Enrolled --> Completed : Lessons & deliverables finished
    Enrolled --> CertificateIssued : Auto-issued on final lesson/approval
    Completed --> CertificateIssued : Auto-issued or admin issued credential
```

## 2. Human-Created Arena Lifecycle (`100-Point Rubric`)

```mermaid
stateDiagram-v2
    [*] --> Registered : Accept 100% human rules within server open window -> assign arena-xxxxx@pms + brief
    Registered --> Draft : Save private draft artwork (blocked from moderation & public gallery)
    Draft --> Submitted : Upload final human-created artwork before server deadline + entrant receipt
    Submitted --> ChangesRequested : Human jury rubric + entrant feedback (private jury notes hidden)
    ChangesRequested --> AppealOrRevise : Entrant appeals OR resubmits before deadline
    AppealOrRevise --> Submitted
    Submitted --> Approved : Human jury approves (public gallery ONLY if final submitted + gallery_permission = 1)
    Approved --> ResultsPublished : Challenge winners & optional juryCitation published
```

## 3. Certificate Verification & Security Sequence

```mermaid
sequenceDiagram
    participant S as Student
    participant C as PIXELMINT CONSOLE
    participant W as Cloudflare Worker
    participant D as D1 Database

    S->>W: Complete final lesson OR Reviewer approves final assessment
    W->>D: Single atomic batch (cert + enrollment + notification + audit + outbox) ON CONFLICT DO NOTHING
    S->>W: GET /api/v1/society/certificates/:id/pdf (Bearer token)
    W-->>S: Streams %PDF-1.4 with QR -> /society/verify/?ref=PMS-...
    Note over W: QR contains zero PII; rotated numbers archive to Superseded
    C->>W: Admin revokes or rotates certificate (audited)
    S->>W: GET /api/v1/public/society/verify?ref=PMS-...
    W-->>S: Status: Valid | Superseded (links active ref) | Revoked (holder PII hidden)
```

## 4. Encrypted Studio Team Intake (`#team`)
- Browser fetches `GET /api/v1/public/talent/key`, seals `name`/`email`/`portfolioUrl`/`note` using `RSA-OAEP-256/A256GCM`, completes Turnstile (preserving typed answers across expiry/retry), and posts encrypted `envelope` to `POST /api/v1/public/talent`.
- Only `SUPER_ADMIN` and `ADMIN` roles (`talent.decrypt`) can decrypt sealed envelopes inside Console; legacy plaintext rows are surfaced cleanly for owner-approved migration.

## 5. Free-Tier Architecture Quotas

| Component | Provider / Plan | Free Allowance | Mitigation |
| --- | --- | --- | --- |
| Public Website & Console | Vercel Hobby | 100 GB bandwidth / project, static + CDN | Static `output: 'export'` avoids serverless runtime limits |
| API Compute | Cloudflare Workers Free | 100,000 requests/day, 10 ms CPU/req | Deterministic lightweight JSON/PDF handlers |
| Relational Database | Cloudflare D1 Free | 5 GB storage, 5M row reads/day, 7-day Time Travel | Indexed lookups + bounded `LIMIT` pagination |
| Identity | Firebase Spark Auth | 50,000 MAU (Email/Password & Google Sign-In) | Zero paid SMS phone auth enabled |
| Anti-Bot | Cloudflare Turnstile | Free unlimited assessments | Gated on public registrations, contact, key recovery & bootstrap |
| File Storage | R2 (`$0` within 10 GB) or Supabase Free (`1 GB`) | Magic-byte validation + UUID keys + `<= 5/10 MB` cap | Pluggable storage adapter (`STORAGE_PROVIDER`) |
| Email Notifications | Resend Free (`3,000/mo`) | Optional transactional emails | Graceful fallback to in-app `student_notifications` |
