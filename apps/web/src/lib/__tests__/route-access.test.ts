import { describe, expect, it } from 'vitest';
import { canAccessArea, needsPasswordChangeRedirect } from '../route-access';

describe('route access', () => {
  it('blocks anonymous users everywhere', () => {
    expect(canAccessArea(null)).toBe(false);
    expect(canAccessArea(null, 'admin')).toBe(false);
  });

  it('allows both roles in the client area (blog, profile, dogs)', () => {
    expect(canAccessArea('CLIENT')).toBe(true);
    expect(canAccessArea('ADMIN')).toBe(true);
  });

  it('allows only admins in the admin area', () => {
    expect(canAccessArea('ADMIN', 'admin')).toBe(true);
    expect(canAccessArea('CLIENT', 'admin')).toBe(false);
  });

  it('does not redirect to the password-change page from that same page', () => {
    const user = { mustChangePassword: true };
    expect(needsPasswordChangeRedirect(user, '/')).toBe(true);
    expect(needsPasswordChangeRedirect(user, '/change-password')).toBe(false);
    expect(needsPasswordChangeRedirect(null, '/')).toBe(false);
    expect(needsPasswordChangeRedirect({ mustChangePassword: false }, '/')).toBe(false);
  });
});
