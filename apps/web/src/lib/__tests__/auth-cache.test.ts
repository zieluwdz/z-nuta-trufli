import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import { setAuthenticatedUser } from '../auth-cache';
import { authUserQueryKey, profileQueryKey } from '../query-keys';
import type { User } from '../types';

const clientUser: User = {
  id: 'client-1',
  email: 'client@example.com',
  role: 'CLIENT',
  name: 'Kasia',
  phone: null,
  avatarKey: null,
  mustChangePassword: false,
  isActive: true,
};

describe('authenticated query cache', () => {
  it('keeps auth user and profile response under distinct query keys', () => {
    expect(authUserQueryKey).not.toEqual(profileQueryKey);
  });

  it('clears private cached data when the authenticated account changes', () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(authUserQueryKey, clientUser);
    queryClient.setQueryData(['dogs'], { dogs: ['private-dog'] });
    queryClient.setQueryData(profileQueryKey, { user: clientUser });

    setAuthenticatedUser(queryClient, { ...clientUser, id: 'client-2' });

    expect(queryClient.getQueryData(authUserQueryKey)).toMatchObject({ id: 'client-2' });
    expect(queryClient.getQueryData(['dogs'])).toBeUndefined();
    expect(queryClient.getQueryData(profileQueryKey)).toBeUndefined();
  });
});
