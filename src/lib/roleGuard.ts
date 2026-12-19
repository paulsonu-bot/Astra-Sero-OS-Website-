import type { UserRole } from './types';

export const STRICT_ADMIN_EMAIL = 'paulsonu063@gmail.com';

export function resolveRoleForEmail(email: string | null | undefined): UserRole {
  if (typeof email !== 'string') return 'MEMBER';
  return email.trim().toLowerCase() === STRICT_ADMIN_EMAIL ? 'ADMIN' : 'MEMBER';
}

export function isStrictAdminEmail(email: string | null | undefined): boolean {
  return resolveRoleForEmail(email) === 'ADMIN';
}
