import type { Role } from './types';

export type RouteArea = 'client' | 'admin';

/** Client screens (blog, profile, dogs…) are available to both roles. Admin area is ADMIN-only. */
export function canAccessArea(role: Role | null, area: RouteArea = 'client'): boolean {
  if (!role) return false;
  return area === 'admin' ? role === 'ADMIN' : true;
}

/** Chroni przed pętlą /change-password → /change-password. */
export function needsPasswordChangeRedirect(
  user: { mustChangePassword: boolean } | null,
  pathname: string,
): boolean {
  return Boolean(user?.mustChangePassword) && pathname !== '/change-password';
}
