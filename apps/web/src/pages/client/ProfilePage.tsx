import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, BellOff, Upload } from 'lucide-react';
import { apiGet, apiPost, apiRequest } from '../../lib/api';
import type { AuthResponse, User } from '../../lib/types';
import { profileQueryKey } from '../../lib/query-keys';
import { useAuth } from '../../lib/auth';
import { useI18n } from '../../lib/i18n-hook';
import { Button, Card, ErrorText, Field, Input, PageHeader, Spinner } from '../../components/ui';
import { fileUrl } from '../../lib/format';

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
  return out;
}

export function ProfilePage() {
  const { t } = useI18n();
  const { refresh } = useAuth();
  const qc = useQueryClient();
  const me = useQuery({ queryKey: profileQueryKey, queryFn: () => apiGet<AuthResponse>('/auth/me') });
  const vapid = useQuery({ queryKey: ['vapid'], queryFn: () => apiGet<{ publicKey: string | null }>('/push/vapid-public-key') });
  const user = me.data?.user;
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [avatarKey, setAvatarKey] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pushError, setPushError] = useState<string | null>(null);
  const [pushBusy, setPushBusy] = useState(false);

  useEffect(() => {
    if (!user) return;
    setName(user.name);
    setPhone(user.phone ?? '');
    setAvatarKey(user.avatarKey);
  }, [user]);

  const save = useMutation({
    mutationFn: () => apiRequest<AuthResponse>('PATCH', '/me', { name, phone: phone || null, avatarKey }),
    onSuccess: async () => {
      setMessage(t('profile.saved'));
      await qc.invalidateQueries({ queryKey: profileQueryKey });
      await refresh();
    },
  });

  const uploadAvatar = useMutation({
    mutationFn: async (file: File) => {
      const fd = new FormData();
      fd.append('file', file);
      return apiRequest<{ key: string; url: string }>('POST', '/uploads?folder=avatars', fd);
    },
    onSuccess: (res) => { setAvatarKey(res.key); },
  });

  const pushSupported = typeof window !== 'undefined' && 'Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window;

  async function enablePush() {
    setPushError(null);
    setMessage(null);
    if (!pushSupported) { setPushError(t('profile.pushUnsupported')); return; }
    const publicKey = vapid.data?.publicKey;
    if (!publicKey) { setPushError(t('profile.pushUnconfigured')); return; }
    setPushBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') { setPushError(t('error.generic')); return; }
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(publicKey) as BufferSource });
      const json = sub.toJSON();
      const p256dh = json.keys?.p256dh;
      const auth = json.keys?.auth;
      if (!p256dh || !auth) throw new Error('missing keys');
      await apiPost('/push/subscribe', { endpoint: sub.endpoint, keys: { p256dh, auth } });
      setMessage(t('profile.pushEnabled'));
    } catch {
      setPushError(t('error.generic'));
    } finally {
      setPushBusy(false);
    }
  }

  async function disablePush() {
    setPushError(null);
    setMessage(null);
    if (!pushSupported) { setPushError(t('profile.pushUnsupported')); return; }
    setPushBusy(true);
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await apiRequest('DELETE', '/push/subscribe', { endpoint: sub.endpoint });
        await sub.unsubscribe();
      }
      setMessage(t('profile.pushDisabled'));
    } catch {
      setPushError(t('error.generic'));
    } finally {
      setPushBusy(false);
    }
  }

  if (me.isLoading) return <Spinner label={t('common.loading')} />;
  if (me.isError || !user) return (
    <Card>
      <ErrorText>{t('common.loadingError')}</ErrorText>
      <Button type="button" variant="ghost" className="mt-3" onClick={() => void me.refetch()}>{t('action.refresh')}</Button>
    </Card>
  );
  const avatarUrl = fileUrl(avatarKey);

  return (
    <div className="space-y-4">
      <PageHeader title={t('profile.title')} />
      <Card>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); setMessage(null); save.mutate(); }}>
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-full bg-surface-muted text-lg font-semibold text-muted">
              {avatarUrl ? <img src={avatarUrl} alt={user.name} className="h-full w-full object-cover" /> : user.name.slice(0, 1).toUpperCase()}
            </div>
            <div>
              <div className="label">{t('profile.avatar')}</div>
              <label className="btn-ghost cursor-pointer !min-h-10 !px-3 text-sm">
                <Upload size={16} /> {t('action.upload')}
                <input type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadAvatar.mutate(f); }} />
              </label>
            </div>
          </div>
          <Field label={t('auth.name')}><Input value={name} onChange={(e) => setName(e.target.value)} required /></Field>
          <Field label={t('auth.email')}><Input value={user.email} disabled /></Field>
          <Field label={t('auth.phone')}><Input value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
          {message ? <p className="text-sm text-success">{message}</p> : null}
          <Button type="submit" disabled={save.isPending || uploadAvatar.isPending}>{save.isPending ? t('common.loading') : t('action.save')}</Button>
        </form>
      </Card>

      <Card>
        <h2 className="mb-2 text-lg font-semibold">{t('profile.push')}</h2>
        <p className="mb-4 text-sm text-muted">{pushSupported ? (vapid.data?.publicKey ? t('calendar.openSlots') : t('profile.pushUnconfigured')) : t('profile.pushUnsupported')}</p>
        <div className="flex flex-wrap gap-2">
          <Button type="button" onClick={() => void enablePush()} disabled={pushBusy}><Bell size={18} />{t('profile.pushEnable')}</Button>
          <Button type="button" variant="ghost" onClick={() => void disablePush()} disabled={pushBusy}><BellOff size={18} />{t('profile.pushDisable')}</Button>
        </div>
        {pushError ? <p className="mt-3 text-sm text-danger">{pushError}</p> : null}
      </Card>
    </div>
  );
}
