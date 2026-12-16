import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiGet, apiPut } from '../../lib/api';
import { apiErrorMessage } from '../../lib/api-error';
import type { ClientSummary } from '../../lib/types';
import { useI18n } from '../../lib/i18n-hook';
import { Badge, Button, Card, Empty, ErrorText, Field, Input, PageHeader, Spinner } from '../../components/ui';
import { X, Trash2, KeyRound, UserCheck, UserX } from 'lucide-react';

interface ModalProps {
  client: ClientSummary;
  onClose: () => void;
}

function ResetPasswordModal({ client, onClose }: ModalProps) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  const reset = useMutation({
    mutationFn: () => apiPut<{ ok: boolean }>(`/admin/users/${client.id}`, { action: 'reset-password', password }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-clients'] });
      onClose();
    },
    onError: (err) => setError(apiErrorMessage(t, err)),
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-sm rounded-xl bg-surface p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">{t('admin.resetPasswordTitle')}</h2>
          <button type="button" className="text-muted hover:text-text" onClick={onClose}><X size={20} /></button>
        </div>
        <p className="mb-3 text-sm text-muted">{client.name}</p>
        <Field label={t('auth.newPassword')} hint={t('text.passwordRequirements')}>
          <Input
            type="password"
            value={password}
            onChange={(e) => { setPassword(e.target.value); setError(null); }}
            placeholder={t('auth.newPassword')}
            pattern="(?=.*[A-Z])(?=.*[0-9]).{8,}"
            minLength={8}
          />
        </Field>
        {error ? <div className="mt-2"><ErrorText>{error}</ErrorText></div> : null}
        <p className="mt-1 text-xs text-muted">{t('admin.passwordResetHint')}</p>
        <div className="mt-4 flex gap-2">
          <Button variant="ghost" onClick={onClose}>{t('action.cancel')}</Button>
          <Button disabled={reset.isPending || !/^(?=.*[A-Z])(?=.*[0-9]).{8,}$/.test(password)} onClick={() => reset.mutate()}>
            {reset.isPending ? t('common.loading') : t('admin.resetPassword')}
          </Button>
        </div>
      </div>
    </div>
  );
}

function ConfirmDeleteModal({ client, onClose, onConfirm }: ModalProps & { onConfirm: () => void }) {
  const { t } = useI18n();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-sm rounded-xl bg-surface p-6 shadow-xl">
        <h2 className="mb-2 text-lg font-semibold">{t('common.confirmDelete')}</h2>
        <p className="mb-4 text-sm text-muted">{client.name}</p>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={onClose}>{t('action.cancel')}</Button>
          <Button variant="danger" onClick={onConfirm}>{t('action.delete')}</Button>
        </div>
      </div>
    </div>
  );
}

export function AdminClientsPage() {
  const { t } = useI18n();
  const qc = useQueryClient();
  const clients = useQuery({ queryKey: ['admin-clients'], queryFn: () => apiGet<{ users: ClientSummary[] }>('/admin/clients') });
  const list = clients.data?.users ?? [];
  const [modal, setModal] = useState<{ type: 'reset' | 'delete'; client: ClientSummary } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const updateClient = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'delete' | 'deactivate' | 'activate' }) =>
      apiPut<{ ok: boolean }>(`/admin/users/${id}`, { action }),
    onSuccess: async () => {
      setError(null);
      await qc.invalidateQueries({ queryKey: ['admin-clients'] });
      await qc.invalidateQueries({ queryKey: ['admin-appointments'] });
      setModal(null);
    },
    onError: (err) => setError(apiErrorMessage(t, err)),
  });

  return (
    <div className="space-y-4">
      <PageHeader title={t('admin.clients')} />
      <Card>
        {clients.isLoading ? <Spinner label={t('common.loading')} /> : clients.isError ? <ErrorText>{t('common.loadingError')}</ErrorText> : list.length === 0 ? <Empty>{t('admin.clientsEmpty')}</Empty> : (
          <div className="max-h-[65vh] overflow-auto">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 bg-surface text-muted">
                <tr className="border-b border-border">
                  <th className="py-2 pr-4 font-medium">{t('auth.name')}</th>
                  <th className="py-2 pr-4 font-medium">{t('auth.email')}</th>
                  <th className="py-2 pr-4 font-medium">{t('auth.phone')}</th>
                  <th className="py-2 pr-4 font-medium">{t('common.status')}</th>
                  <th className="py-2 text-right">{t('common.actions')}</th>
                </tr>
              </thead>
              <tbody>
                {list.map((u) => (
                  <tr key={u.id} className="border-b border-border last:border-b-0">
                    <td className="py-3 pr-4 font-medium">{u.name}</td>
                    <td className="py-3 pr-4 text-muted">{u.email}</td>
                    <td className="py-3 pr-4 text-muted">{u.phone || '—'}</td>
                    <td className="py-3 pr-4">
                      <Badge tone={u.isActive ? 'success' : 'muted'}>
                        {t(u.isActive ? 'status.ACTIVE' : 'status.INACTIVE')}
                      </Badge>
                    </td>
                    <td className="py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          className="rounded p-1.5 text-muted hover:bg-surface-muted hover:text-text"
                          aria-label={t('admin.resetPassword')}
                          onClick={() => setModal({ type: 'reset', client: u })}
                          title={t('admin.resetPassword')}
                        >
                          <KeyRound size={16} />
                        </button>
                        <button
                          type="button"
                          className="rounded p-1.5 text-muted hover:bg-surface-muted hover:text-text"
                          aria-label={t(u.isActive ? 'action.deactivate' : 'action.activate')}
                          title={t(u.isActive ? 'action.deactivate' : 'action.activate')}
                          onClick={() => {
                            if (u.isActive && !confirm(t('text.deactivateConfirm'))) return;
                            updateClient.mutate({ id: u.id, action: u.isActive ? 'deactivate' : 'activate' });
                          }}
                          disabled={updateClient.isPending}
                        >
                          {u.isActive ? <UserX size={16} /> : <UserCheck size={16} />}
                        </button>
                        <button
                          type="button"
                          className="rounded p-1.5 text-muted hover:bg-surface-muted hover:text-danger"
                          aria-label={t('action.delete')}
                          onClick={() => setModal({ type: 'delete', client: u })}
                          title={t('action.delete')}
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {error ? <div className="mt-3"><ErrorText>{error}</ErrorText></div> : null}
      </Card>

      {modal?.type === 'reset' && <ResetPasswordModal key={modal.client.id} client={modal.client} onClose={() => setModal(null)} />}
      {modal?.type === 'delete' && (
        <ConfirmDeleteModal
          key={modal.client.id}
          client={modal.client}
          onClose={() => setModal(null)}
          onConfirm={() => updateClient.mutate({ id: modal.client.id, action: 'delete' })}
        />
      )}
    </div>
  );
}
