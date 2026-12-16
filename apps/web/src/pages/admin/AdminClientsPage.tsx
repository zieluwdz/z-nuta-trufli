import { useQuery } from '@tanstack/react-query';
import { apiGet } from '../../lib/api';
import type { ClientSummary } from '../../lib/types';
import { useI18n } from '../../lib/i18n-hook';
import { Card, Empty, ErrorText, PageHeader, Spinner } from '../../components/ui';

export function AdminClientsPage() {
  const { t } = useI18n();
  const clients = useQuery({ queryKey: ['admin-clients'], queryFn: () => apiGet<{ users: ClientSummary[] }>('/admin/clients') });
  const list = clients.data?.users ?? [];

  return (
    <div className="space-y-4">
      <PageHeader title={t('admin.clients')} />
      <Card>
        {clients.isLoading ? <Spinner label={t('common.loading')} /> : clients.isError ? <ErrorText>{t('common.loadingError')}</ErrorText> : list.length === 0 ? <Empty>{t('admin.clientsEmpty')}</Empty> : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-muted">
                <tr className="border-b border-border">
                  <th className="py-2 pr-4 font-medium">{t('auth.name')}</th>
                  <th className="py-2 pr-4 font-medium">{t('auth.email')}</th>
                  <th className="py-2 font-medium">{t('auth.phone')}</th>
                </tr>
              </thead>
              <tbody>
                {list.map((u) => (
                  <tr key={u.id} className="border-b border-border last:border-b-0">
                    <td className="py-3 pr-4 font-medium">{u.name}</td>
                    <td className="py-3 pr-4 text-muted">{u.email}</td>
                    <td className="py-3 text-muted">{u.phone || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
