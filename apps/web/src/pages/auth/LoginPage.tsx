import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../lib/auth';
import { useI18n } from '../../lib/i18n-hook';
import { ApiError } from '../../lib/api';
import { Button, Card, ErrorText, Field, Input, PageHeader } from '../../components/ui';

export function LoginPage() {
  const { login } = useAuth();
  const { t, productName } = useI18n();
  const nav = useNavigate();
  const location = useLocation();
  const [loginValue, setLoginValue] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setPending(true);
    try {
      const user = await login({ login: loginValue, password });
      const from = (location.state as { from?: string } | null)?.from;
      nav(user.role === 'ADMIN' ? '/admin' : from || '/', { replace: true });
    } catch (err) {
      setError(err instanceof ApiError && err.status === 401 ? t('auth.invalidCredentials') : t('error.generic'));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-md items-center px-4 py-8">
      <Card className="w-full">
        <PageHeader title={productName} subtitle={t('action.login')} />
        <form className="space-y-4" onSubmit={onSubmit}>
          <Field label={t('auth.login')}>
            <Input value={loginValue} onChange={(e) => setLoginValue(e.target.value)} autoComplete="username" required />
          </Field>
          <Field label={t('auth.password')}>
            <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
          </Field>
          {error ? <ErrorText>{error}</ErrorText> : null}
          <Button type="submit" className="w-full" disabled={pending}>{pending ? t('common.loading') : t('action.login')}</Button>
        </form>
        <p className="mt-4 text-sm text-muted">
          {t('auth.noAccount')} <Link className="text-accent underline" to="/register">{t('action.register')}</Link>
        </p>
      </Card>
    </div>
  );
}
