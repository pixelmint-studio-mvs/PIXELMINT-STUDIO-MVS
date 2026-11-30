import type { D1Database, R2Bucket } from '@cloudflare/workers-types';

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

export type EnrollmentStatus =
  | 'Draft'
  | 'Submitted'
  | 'Under Review'
  | 'Information Required'
  | 'Exam Pending'
  | 'Exam Completed'
  | 'Approved'
  | 'Rejected'
  | 'Enrolled'
  | 'Completed'
  | 'Certificate Issued';

export type CertificateStatus = 'Valid' | 'Revoked' | 'Superseded';
export type ArenaModerationStatus = 'pending' | 'approved' | 'changes_requested' | 'rejected';

export interface Env {
  DB: D1Database;
  STORAGE?: R2Bucket;
  ENVIRONMENT?: string;
  STORAGE_PROVIDER?: string;
  ALLOWED_ORIGINS?: string;
  FIREBASE_PROJECT_ID?: string;
  FIREBASE_AUTH_EMULATOR_HOST?: string;
  PUBLIC_VERIFY_BASE_URL?: string;
  PUBLIC_SITE_URL?: string;
  CONSOLE_URL?: string;
  OFFICIAL_STUDIO_EMAIL?: string;
  EMAIL_FROM?: string;
  ARENA_EMAIL_FROM?: string;
  TALENT_EMAIL_FROM?: string;
  RESEND_WEBHOOK_SECRET?: string;
  SUPABASE_URL?: string;
  SUPABASE_BUCKET?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  ACCESS_KEY_PEPPER?: string;
  TURNSTILE_SECRET_KEY?: string;
  RESEND_API_KEY?: string;
  OWNER_BOOTSTRAP_EMAIL?: string;
  TALENT_INBOX_PRIVATE_KEY?: string;
  ENFORCE_ADMIN_TOTP?: string;
  SKIP_TURNSTILE_IN_TEST?: string;
}

export interface AuthUser {
  userId: string;
  authUid: string;
  email: string;
  emailVerified: boolean;
  mfaVerified: boolean;
  signInProvider?: string | undefined;
  fullName: string;
}

export interface AdminContext {
  userId: string;
  roles: RoleCode[];
  primaryRole: RoleCode;
}

export interface MemoryStoredObject {
  bytes: Uint8Array;
  contentType: string;
}

export type AppVariables = {
  authUser?: AuthUser;
  adminCtx?: AdminContext;
  requestId: string;
  memoryStorage?: Map<string, MemoryStoredObject>;
};

export interface HonoAppEnv {
  Bindings: Env;
  Variables: AppVariables;
}

export const ENROLLMENT_STATUSES: readonly EnrollmentStatus[] = [
  'Draft',
  'Submitted',
  'Under Review',
  'Information Required',
  'Exam Pending',
  'Exam Completed',
  'Approved',
  'Rejected',
  'Enrolled',
  'Completed',
  'Certificate Issued',
] as const;

export const ALLOWED_ENROLLMENT_TRANSITIONS: Record<EnrollmentStatus, readonly EnrollmentStatus[]> = {
  Draft: ['Submitted', 'Rejected'],
  Submitted: ['Under Review', 'Information Required', 'Exam Pending', 'Approved', 'Rejected'],
  'Under Review': ['Information Required', 'Exam Pending', 'Approved', 'Rejected'],
  'Information Required': ['Submitted', 'Under Review', 'Exam Pending', 'Approved', 'Rejected'],
  'Exam Pending': ['Exam Completed', 'Information Required', 'Approved', 'Rejected'],
  'Exam Completed': ['Under Review', 'Information Required', 'Approved', 'Rejected', 'Enrolled'],
  Approved: ['Enrolled', 'Rejected'],
  Rejected: ['Under Review'],
  Enrolled: ['Completed', 'Certificate Issued'],
  Completed: ['Certificate Issued'],
  'Certificate Issued': ['Completed'],
};

export class HttpError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
