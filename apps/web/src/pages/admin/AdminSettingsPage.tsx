import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiGet, apiPut } from '../../lib/api';
import type { MetaIntegration } from '../../lib/types';
import { useI18n } from '../../lib/i18n-hook';
import { Button, Card, ErrorText, Field, Input, PageHeader, Spinner } from '../../components/ui';

type FormState = {
  enabled: boolean;
  pageId: string;
  instagramUserId: string;
  accessToken: string;
};

export function AdminSettingsPage() {
  const { t } = useI18n();
  const qc = useQueryClient();
  const settings = useQuery({ queryKey: ['admin-integrations'], queryFn: () => apiGet<{ meta: MetaIntegration }>('/admin/integrations') });
  const [form, setForm] = useState<FormState>({ enabled: false, pageId: '', instagramUserId: '', accessToken: '' });
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!settings.data) return;
    const meta = settings.data.meta;
    setForm((s) => ({
      ...s,
      enabled: meta.enabled,
      pageId: meta.pageId ?? '',
      instagramUserId: meta.instagramUserId ?? '',
      // accessToken intentionally left blank; server never returns it
    }));
  }, [settings.data]);

  const save = useMutation({
    mutationFn: () => {
      const payload: Record<string, unknown> = {
        enabled: form.enabled,
        pageId: form.pageId.trim() || null,
        instagramUserId: form.instagramUserId.trim() || null,
      };
      if (form.accessToken.trim()) payload.accessToken = form.accessToken.trim();
      return apiPut('/admin/integrations/meta', payload);
    },
    onSuccess: async () => {
      setFeedback(t('admin.integrationSaved'));
      setError(null);
      setForm((s) => ({ ...s, accessToken: '' }));
      await qc.invalidateQueries({ queryKey: ['admin-integrations'] });
    },
    onError: () => {
      setError(t('error.generic'));
      setFeedback(null);
    },
  });

  const meta = settings.data?.meta;

  return (
    <div className="space-y-4">
      <PageHeader title={t('admin.settings')} />
      <Card>
        <h2 className="mb-1 text-lg font-semibold">{t('admin.metaTitle')}</h2>
        <p className="mb-4 text-sm text-muted">{t('admin.metaHint')}</p>

        {settings.isLoading ? <Spinner label={t('common.loading')} /> : settings.isError ? <ErrorText>{t('common.loadingError')}</ErrorText> : (
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); setFeedback(null); save.mutate(); }}>
            <label className="flex items-center gap-3 text-sm font-medium">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-border"
                checked={form.enabled}
                onChange={(e) => setForm((s) => ({ ...s, enabled: e.target.checked }))}
              />
              {t('admin.metaEnabled')}
            </label>

            <Field label={t('admin.pageId')}>
              <Input value={form.pageId} onChange={(e) => setForm((s) => ({ ...s, pageId: e.target.value }))} placeholder="1234567890" />
            </Field>

            <Field label={t('admin.igUserId')}>
              <Input value={form.instagramUserId} onChange={(e) => setForm((s) => ({ ...s, instagramUserId: e.target.value }))} placeholder="1784..." />
            </Field>

            <Field label={t('admin.accessToken')} hint={meta?.hasAccessToken ? `${t('admin.tokenSaved')}: ****${meta.tokenTail ?? ''}` : t('admin.noToken')}>
              <Input
                type="password"
                value={form.accessToken}
                onChange={(e) => setForm((s) => ({ ...s, accessToken: e.target.value }))}
                placeholder={meta?.hasAccessToken ? '••••••••' : ''}
                autoComplete="new-password"
              />
            </Field>

            <div className="flex items-center gap-3">
              <Button type="submit" disabled={save.isPending}>{t('action.save')}</Button>
              {feedback ? <span className="text-sm text-success">{feedback}</span> : null}
              {error ? <span className="text-sm text-danger">{error}</span> : null}
            </div>
          </form>
        )}
      </Card>
    </div>
  );
}
