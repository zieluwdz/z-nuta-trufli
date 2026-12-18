import type { QueryClient } from '@tanstack/react-query';
import type { User } from './types';
import { authUserQueryKey } from './query-keys';

export function setAuthenticatedUser(queryClient: QueryClient, user: User | null): void {
  const previous = queryClient.getQueryData<User | null>(authUserQueryKey);
  if (previous?.id !== user?.id) queryClient.removeQueries();
  queryClient.setQueryData<User | null>(authUserQueryKey, user);
}
