import { createContext, useCallback, useContext, useEffect, useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiGet, apiPost } from './api';
import type { AuthResponse, OkResponse, User } from './types';
import { authUserQueryKey } from './query-keys';
import { setAuthenticatedUser } from './auth-cache';

interface AuthContextValue {
  user: User | null;
  isLoading: boolean;
  login: (input: { email: string; password: string }) => Promise<User>;
  register: (input: { email: string; password: string; name: string; phone?: string }) => Promise<User>;
  logout: () => Promise<void>;
  changePassword: (input: { currentPassword: string; newPassword: string }) => Promise<void>;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const qc = useQueryClient();
  const me = useQuery({
    queryKey: authUserQueryKey,
    queryFn: async () => {
      try {
        const res = await apiGet<AuthResponse>('/auth/me');
        return res.user;
      } catch {
        return null;
      }
    },
    staleTime: 30_000,
    retry: false,
  });

  const setUser = useCallback((user: User | null) => {
    setAuthenticatedUser(qc, user);
  }, [qc]);

  const loginMutation = useMutation({
    mutationFn: (input: { email: string; password: string }) => apiPost<AuthResponse>('/auth/login', input),
    onSuccess: (res) => setUser(res.user),
  });
  const registerMutation = useMutation({
    mutationFn: (input: { email: string; password: string; name: string; phone?: string }) => apiPost<AuthResponse>('/auth/register', input),
    onSuccess: (res) => setUser(res.user),
  });
  const logoutMutation = useMutation({
    mutationFn: () => apiPost<OkResponse>('/auth/logout'),
    onSuccess: () => setUser(null),
  });
  const changePasswordMutation = useMutation({
    mutationFn: (input: { currentPassword: string; newPassword: string }) => apiPost<OkResponse>('/auth/change-password', input),
  });

  const refresh = useCallback(async () => {
    await qc.invalidateQueries({ queryKey: authUserQueryKey });
  }, [qc]);

  const login = useCallback(async (input: { email: string; password: string }) => {
    const res = await loginMutation.mutateAsync(input);
    return res.user;
  }, [loginMutation]);

  const register = useCallback(async (input: { email: string; password: string; name: string; phone?: string }) => {
    const res = await registerMutation.mutateAsync(input);
    return res.user;
  }, [registerMutation]);

  const logout = useCallback(async () => {
    await logoutMutation.mutateAsync();
    await qc.invalidateQueries();
  }, [logoutMutation, qc]);

  const changePassword = useCallback(async (input: { currentPassword: string; newPassword: string }) => {
    await changePasswordMutation.mutateAsync(input);
    await refresh();
  }, [changePasswordMutation, refresh]);

  const value = useMemo<AuthContextValue>(() => ({
    user: me.data ?? null,
    isLoading: me.isLoading,
    login,
    register,
    logout,
    changePassword,
    refresh,
  }), [me.data, me.isLoading, login, register, logout, changePassword, refresh]);

  useEffect(() => {
    // keep a stable mounted provider; query handles initial load
  }, []);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
