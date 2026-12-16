import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { useI18n } from '../lib/i18n-hook';
import { Spinner } from './ui';

export function ProtectedRoute({ role }: { role?: 'ADMIN' | 'CLIENT' }) {
  const { user, isLoading } = useAuth();
  const { t } = useI18n();
  const location = useLocation();
  if (isLoading) return <div className="p-6"><Spinner label={t('common.loading')} /></div>;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (user.mustChangePassword) return <Navigate to="/change-password" replace />;
  if (role && user.role !== role) return <Navigate to={user.role === 'ADMIN' ? '/admin' : '/'} replace />;
  return <Outlet />;
}

export function PublicOnlyRoute() {
  const { user, isLoading } = useAuth();
  const { t } = useI18n();
  if (isLoading) return <div className="p-6"><Spinner label={t('common.loading')} /></div>;
  if (user) {
    if (user.mustChangePassword) return <Navigate to="/change-password" replace />;
    return <Navigate to={user.role === 'ADMIN' ? '/admin' : '/'} replace />;
  }
  return <Outlet />;
}
