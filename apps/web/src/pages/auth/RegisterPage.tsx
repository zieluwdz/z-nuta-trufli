import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../lib/auth';
import { useI18n } from '../../lib/i18n-hook';
import { apiErrorMessage } from '../../lib/api-error';
import { Button, Card, ErrorText, Field, Input, PageHeader } from '../../components/ui';

export function RegisterPage() {
  const { register } = useAuth();
  const { t, productName } = useI18n();
  const nav = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setPending(true);
    try {
      await register({ name, email, ...(phone ? { phone } : {}), password });
      nav('/dashboard', { replace: true });
    } catch (err) {
      setError(apiErrorMessage(t, err));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-md items-center px-4 py-8">
      <Card className="w-full">
        <PageHeader title={productName} subtitle={t('action.register')} />
        <form className="space-y-4" onSubmit={onSubmit}>
          <Field label={t('auth.name')}><Input value={name} onChange={(e) => setName(e.target.value)} required /></Field>
          <Field label={t('auth.email')}><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required /></Field>
          <Field label={t('auth.phone')}><Input value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" /></Field>
          <Field label={t('auth.password')} hint={t('text.passwordRequirements')}>
            <Input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
              minLength={8}
              pattern="(?=.*[A-Z])(?=.*[0-9]).{8,}"
              required
            />
          </Field>
          {error ? <ErrorText>{error}</ErrorText> : null}
          <Button type="submit" className="w-full" disabled={pending}>{pending ? t('common.loading') : t('action.register')}</Button>
        </form>
        <p className="mt-4 text-sm text-muted">
          {t('auth.haveAccount')} <Link className="text-accent underline" to="/login">{t('action.login')}</Link>
        </p>
      </Card>
    </div>
  );
}
