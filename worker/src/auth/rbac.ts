import { createMiddleware } from 'hono/factory';
import { HttpError, type AdminContext, type HonoAppEnv, type Permission, type RoleCode } from '../types.js';

export const ROLE_PERMISSIONS: Record<RoleCode, readonly Permission[]> = {
  SUPER_ADMIN: [
    'admin.manage',
    'audit.read',
    'society.review',
    'society.exam.override',
    'society.keys',
    'society.certificates',
    'society.courses',
    'arena.moderate',
    'cms.write',
    'talent.decrypt',
    'export.csv',
  ],
  ADMIN: [
    'audit.read',
    'society.review',
    'society.exam.override',
    'society.keys',
    'society.certificates',
    'society.courses',
    'arena.moderate',
    'cms.write',
    'talent.decrypt',
    'export.csv',
  ],
  SOCIETY_REVIEWER: [
    'society.review',
    'society.exam.override',
    'society.keys',
    'society.certificates',
    'export.csv',
  ],
  COURSE_MANAGER: ['society.courses'],
  ARENA_MODERATOR: ['arena.moderate'],
  CONTENT_EDITOR: ['cms.write'],
};

const ROLE_PRECEDENCE: readonly RoleCode[] = [
  'SUPER_ADMIN',
  'ADMIN',
  'SOCIETY_REVIEWER',
  'COURSE_MANAGER',
  'ARENA_MODERATOR',
  'CONTENT_EDITOR',
];

export function hasPermission(roles: readonly RoleCode[], permission: Permission): boolean {
  return roles.some((role) => ROLE_PERMISSIONS[role]?.includes(permission) ?? false);
}

export function getEffectivePermissions(roles: readonly RoleCode[]): Permission[] {
  const out = new Set<Permission>();
  for (const role of roles) {
    for (const perm of ROLE_PERMISSIONS[role] ?? []) {
      out.add(perm);
    }
  }
  return Array.from(out);
}

export function assertConsoleAuthMethod(signInProvider: string | undefined): void {
  if (signInProvider && signInProvider !== 'password') {
    throw new HttpError(
      403,
      'AUTH_METHOD_NOT_ALLOWED',
      'PIXELMINT CONSOLE requires email and password sign-in.'
    );
  }
}

export async function loadAdminContext(c: {
  env: HonoAppEnv['Bindings'];
  get: (key: 'authUser') => HonoAppEnv['Variables']['authUser'];
}): Promise<AdminContext> {
  const authUser = c.get('authUser');
  if (!authUser) {
    throw new HttpError(401, 'UNAUTHORIZED', 'Authentication is required.');
  }
  if (!authUser.emailVerified) {
    throw new HttpError(403, 'EMAIL_NOT_VERIFIED', 'Verified email required for Console access.');
  }
  assertConsoleAuthMethod(authUser.signInProvider);

  const adminAccount = await c.env.DB.prepare(
    'SELECT user_id, status, mfa_enforced FROM admin_accounts WHERE user_id = ?'
  )
    .bind(authUser.userId)
    .first<{ user_id: string; status: string; mfa_enforced: number }>();

  if (!adminAccount || adminAccount.status !== 'active') {
    throw new HttpError(403, 'ADMIN_ACCESS_DENIED', 'Active admin account is required.');
  }

  if (
    c.env.ENFORCE_ADMIN_TOTP === 'true' &&
    adminAccount.mfa_enforced === 1 &&
    !authUser.mfaVerified
  ) {
    throw new HttpError(403, 'MFA_REQUIRED', 'Two-factor authentication is required for Console actions.');
  }

  const roleRows = await c.env.DB.prepare('SELECT role_code FROM user_roles WHERE user_id = ?')
    .bind(authUser.userId)
    .all<{ role_code: RoleCode }>();

  const roles = (roleRows.results ?? []).map((r) => r.role_code);
  if (roles.length === 0) {
    throw new HttpError(403, 'NO_ADMIN_ROLES', 'No RBAC roles assigned to this admin account.');
  }

  const primaryRole =
    ROLE_PRECEDENCE.find((candidate) => roles.includes(candidate)) ?? roles[0] ?? 'CONTENT_EDITOR';

  return {
    userId: authUser.userId,
    roles,
    primaryRole,
  };
}

export function requireAdminPermission(permission?: Permission) {
  return createMiddleware<HonoAppEnv>(async (c, next) => {
    const adminCtx = await loadAdminContext(c);
    if (permission && !hasPermission(adminCtx.roles, permission)) {
      throw new HttpError(
        403,
        'FORBIDDEN',
        `Missing required capability: ${permission}`
      );
    }
    c.set('adminCtx', adminCtx);
    await next();
  });
}
