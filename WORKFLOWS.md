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
    Approved --> Enrolled : Seat confirmed + Access Key issued
    Enrolled --> Completed : Lessons & assessments satisfied
    Completed --> CertificateIssued : Admin issues verified credential
```

## 2. Certificate Verification & Security Sequence

```mermaid
sequenceDiagram
    participant S as Student
    participant C as PIXELMINT CONSOLE
    participant W as Cloudflare Worker
    participant D as D1 Database

    S->>W: Complete lessons + submit capstone
    C->>W: Reviewer approves assessments + clicks Issue Certificate
    W->>D: Assert Enrolled/Completed & zero Valid duplicate, INSERT certificates
    S->>W: GET /api/v1/society/certificates/:id/pdf (Bearer token)
    W-->>S: Streams %PDF-1.4 with QR -> /society/verify/?ref=PMS-...
    Note over W: QR contains zero PII
    C->>W: Admin revokes certificate (audited)
    S->>W: GET /api/v1/public/society/verify?ref=PMS-...
    W-->>S: Status: Revoked (personal holder details hidden)
```

## 3. Free-Tier Architecture Quotas

| Component | Provider / Plan | Free Allowance | Mitigation |
| --- | --- | --- | --- |
| Public Website & Console | Vercel Hobby | 100 GB bandwidth / project, static + CDN | Static `output: 'export'` avoids serverless runtime limits |
| API Compute | Cloudflare Workers Free | 100,000 requests/day, 10 ms CPU/req | Deterministic lightweight JSON/PDF handlers |
| Relational Database | Cloudflare D1 Free | 5 GB storage, 5M row reads/day, 7-day Time Travel | Indexed lookups + bounded `LIMIT` pagination |
| Identity | Firebase Spark Auth | 50,000 MAU (Email/Password & Google Sign-In) | Zero paid SMS phone auth enabled |
| Anti-Bot | Cloudflare Turnstile | Free unlimited assessments | Gated on public registrations, contact, key recovery & bootstrap |
| File Storage | R2 (`$0` within 10 GB) or Supabase Free (`1 GB`) | Magic-byte validation + UUID keys + `<= 5/10 MB` cap | Pluggable storage adapter (`STORAGE_PROVIDER`) |
| Email Notifications | Resend Free (`3,000/mo`) | Optional transactional emails | Graceful fallback to in-app `student_notifications` |
