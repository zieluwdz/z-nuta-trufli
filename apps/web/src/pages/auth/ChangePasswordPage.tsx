import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../../lib/auth';
import { useI18n } from '../../lib/i18n-hook';
import { Button, Card, ErrorText, Field, Input, PageHeader } from '../../components/ui';

export function ChangePasswordPage() {
  const { user, isLoading, changePassword } = useAuth();
  const { t } = useI18n();
  const nav = useNavigate();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  if (!isLoading && !user) return <Navigate to="/login" replace />;
  if (!isLoading && user && !user.mustChangePassword) return <Navigate to={user.role === 'ADMIN' ? '/admin' : '/'} replace />;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setPending(true);
    try {
      await changePassword({ currentPassword, newPassword });
      nav(user?.role === 'ADMIN' ? '/admin' : '/', { replace: true });
    } catch {
      setError(t('error.generic'));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-md items-center px-4 py-8">
      <Card className="w-full">
        <PageHeader title={t('auth.changePassword')} subtitle={t('auth.forceChange')} />
        <form className="space-y-4" onSubmit={onSubmit}>
          <Field label={t('auth.currentPassword')}><Input type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} required /></Field>
          <Field label={t('auth.newPassword')}><Input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} minLength={8} required /></Field>
          {error ? <ErrorText>{error}</ErrorText> : null}
          <Button type="submit" className="w-full" disabled={pending}>{pending ? t('common.loading') : t('action.save')}</Button>
        </form>
      </Card>
    </div>
  );
}
