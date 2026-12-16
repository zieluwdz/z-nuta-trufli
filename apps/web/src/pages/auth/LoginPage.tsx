import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../lib/auth';
import { useI18n } from '../../lib/i18n-hook';
import { apiErrorMessage } from '../../lib/api-error';
import { Button, Card, ErrorText, Field, Input, PageHeader } from '../../components/ui';

export function LoginPage() {
  const { login } = useAuth();
  const { t, productName } = useI18n();
  const nav = useNavigate();
  const location = useLocation();
  const [emailValue, setEmailValue] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setPending(true);
    try {
      const user = await login({ email: emailValue.trim().toLowerCase(), password });
      const from = (location.state as { from?: string } | null)?.from;
      const fallback = user.role === 'ADMIN' ? '/admin' : '/dashboard';
      nav(from && from !== '/login' ? from : fallback, { replace: true });
    } catch (err) {
      setError(apiErrorMessage(t, err));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-noir-50 px-4">
      <PageHeader title={productName} subtitle={t('action.login')} />
      <Card className="w-full max-w-sm">
        <form onSubmit={onSubmit} className="space-y-4">
          <Field label={t('auth.email')}>
            <Input
              type="email"
              autoComplete="email"
              value={emailValue}
              onChange={(e) => setEmailValue(e.target.value)}
              placeholder="jan@example.com"
              disabled={pending}
              required
            />
          </Field>
          <Field label={t('auth.password')}>
            <Input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={pending}
              required
            />
          </Field>
          {error && <ErrorText>{error}</ErrorText>}
          <Button type="submit" className="w-full" disabled={pending}>
            {t('action.login')}
          </Button>
        </form>
        <div className="mt-4 text-center text-sm">
          {t('auth.noAccount')}{' '}
          <Link to="/register" className="text-accent hover:underline">
            {t('action.register')}
          </Link>
        </div>
      </Card>
    </div>
  );
}
