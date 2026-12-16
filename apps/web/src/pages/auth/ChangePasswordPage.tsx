import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../../lib/auth';
import { useI18n } from '../../lib/i18n-hook';
import { apiErrorMessage } from '../../lib/api-error';
import { Button, Card, ErrorText, Field, Input, PageHeader } from '../../components/ui';

export function ChangePasswordPage() {
  const { user, isLoading, changePassword } = useAuth();
  const { t } = useI18n();
  const nav = useNavigate();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  if (!isLoading && !user) return <Navigate to="/login" replace />;
  if (!isLoading && user && !user.mustChangePassword) return <Navigate to={user.role === 'ADMIN' ? '/admin' : '/'} replace />;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (newPassword !== confirmPassword) {
      setError(t('error.passwordsNoMatch'));
      return;
    }
    setPending(true);
    try {
      await changePassword({ currentPassword, newPassword });
      nav(user?.role === 'ADMIN' ? '/admin' : '/', { replace: true });
    } catch (err) {
      setError(apiErrorMessage(t, err));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-noir-50 px-4">
      <PageHeader title={t('auth.changePassword')} subtitle={t('auth.forceChange')} />
      <Card className="w-full max-w-sm">
        <div className="mb-4 p-3 rounded-lg bg-amber-50 text-amber-800 text-sm">
          <p className="font-medium">{t('text.passwordRequirements')}</p>
          <ul className="mt-1 list-disc list-inside text-xs space-y-0.5">
            <li>{t('text.passwordMinLength')}</li>
            <li>{t('text.passwordOneUppercase')}</li>
            <li>{t('text.passwordOneNumber')}</li>
          </ul>
        </div>
        <form onSubmit={onSubmit} className="space-y-4">
          <Field label={t('auth.currentPassword')}>
            <Input
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              disabled={pending}
              required
            />
          </Field>
          <Field label={t('auth.newPassword')}>
            <Input
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              disabled={pending}
              required
            />
          </Field>
          <Field label={t('auth.confirmPassword')}>
            <Input
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              disabled={pending}
              required
            />
          </Field>
          {error && <ErrorText>{error}</ErrorText>}
          <Button type="submit" className="w-full" disabled={pending}>
            {t('action.save')}
          </Button>
        </form>
      </Card>
    </div>
  );
}
