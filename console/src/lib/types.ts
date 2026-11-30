export type RoleCode =
  | 'SUPER_ADMIN'
  | 'ADMIN'
  | 'SOCIETY_REVIEWER'
  | 'COURSE_MANAGER'
  | 'ARENA_MODERATOR'
  | 'CONTENT_EDITOR';

export type Permission =
  | 'admin.manage'
  | 'audit.read'
  | 'society.review'
  | 'society.exam.override'
  | 'society.keys'
  | 'society.certificates'
  | 'society.courses'
  | 'arena.moderate'
  | 'cms.write'
  | 'talent.decrypt'
  | 'export.csv';

export interface AdminSession {
  user: {
    userId: string;
    email: string;
    fullName: string;
    mfaVerified: boolean;
  };
  roles: RoleCode[];
  primaryRole: RoleCode;
  permissions: Permission[];
}

export interface DashboardMetrics {
  totalEnrollments: number;
  enrollmentsByStatus: Record<string, number>;
  pendingDocuments: number;
  activeAccessKeys: number;
  validCertificates: number;
  pendingArenaSubmissions: number;
  openArenaChallenges: number;
  newContactInquiries: number;
  unreviewedTalentApplications: number;
}

export interface AuditLogRow {
  id: string;
  actor_user_id: string | null;
  actor_role: string | null;
  action: string;
  target_type: string;
  target_id: string;
  metadata_json?: string;
  created_at: string;
}

export interface EnrollmentSummary {
  id: string;
  reference_code: string;
  student_handle: string | null;
  user_id: string;
  course_id: string;
  cohort_id: string;
  status: string;
  submitted_at: string | null;
  reviewed_at: string | null;
  enrolled_at: string | null;
  completed_at: string | null;
  email: string;
  full_name: string | null;
  course_title: string;
  cohort_name: string;
  maskedKey: string | null;
  latest_exam_score: number | null;
  certificate_status: string | null;
}

export interface EnrollmentDetailResponse {
  enrollment: Record<string, unknown>;
  documents: Array<{
    id: string;
    original_filename: string;
    mime_type: string;
    size_bytes: number;
    review_status: string;
    uploaded_at: string;
  }>;
  accessKeys: Array<{
    id: string;
    key_prefix: string;
    maskedKey: string;
    key_algorithm: string;
    status: string;
    issued_at: string;
    expires_at: string | null;
    revoked_at: string | null;
    revoke_reason: string | null;
  }>;
  examAttempts: Array<{
    id: string;
    attempt_no: number;
    started_at_ms: number;
    deadline_ms: number | null;
    submitted_at_ms: number | null;
    score_pct: number | null;
    passed: number | null;
    override_notes: string | null;
  }>;
  learningProgress: Array<{
    lesson_id: string;
    completed: number;
    completed_at: string;
  }>;
  assessmentSubmissions: Array<{
    id: string;
    assessment_id: string;
    assessment_title: string;
    kind: string;
    project_url: string | null;
    notes: string;
    review_status: string;
    feedback: string | null;
    submitted_at: string;
  }>;
  certificate: {
    id: string;
    certificate_number: string;
    holder_name: string;
    course_title: string;
    status: string;
    issued_at: string;
    revoked_at: string | null;
    revoke_reason: string | null;
    reissue_count: number;
  } | null;
  auditHistory: AuditLogRow[];
}

export interface CertificateRow {
  id: string;
  certificate_number: string;
  enrollment_id: string;
  user_id: string;
  holder_name: string;
  course_title: string;
  issuer_name: string;
  status: 'Valid' | 'Revoked' | 'Superseded';
  issued_at: string;
  revoked_at: string | null;
  revoke_reason: string | null;
  reissue_count: number;
  reference_code?: string;
}

export interface ArenaSubmissionAdminRow {
  id: string;
  registration_id: string;
  challenge_id: string;
  challenge_title: string;
  reference_code: string;
  arena_handle: string | null;
  email: string;
  full_name: string | null;
  title: string;
  description: string;
  ai_disclosure: string;
  tools_used?: string | null;
  licensed_assets_disclosure?: string | null;
  human_created_confirmed?: number;
  submission_state?: string | null;
  submission_version?: number | null;
  appeal_note?: string | null;
  appeal_status?: string | null;
  appeal_response?: string | null;
  policy_version?: string | null;
  latest_review?: {
    decision: string;
    entrant_feedback: string | null;
    jury_private_notes: string | null;
    rubric_breakdown_json: string | null;
  } | null;
  reference_url: string | null;
  mime_type: string;
  size_bytes: number;
  gallery_permission: number;
  display_credit: string | null;
  moderation_status: 'pending' | 'approved' | 'changes_requested' | 'rejected';
  public_gallery_slug: string | null;
  submitted_at: string;
  moderated_at: string | null;
}

export interface AdminAccountRow {
  user_id: string;
  email: string;
  full_name: string | null;
  status: 'invited' | 'active' | 'suspended' | 'revoked';
  mfa_enforced: number;
  last_login_at: string | null;
  created_at: string;
  roles: RoleCode[];
}
