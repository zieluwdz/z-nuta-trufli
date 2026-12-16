import { PageHeader } from '../../components/ui';
import { useI18n } from '../../lib/i18n-hook';

export function AdminClientsPage() {
  const { t } = useI18n();
  return (
    <div className="space-y-4">
      <PageHeader title={t('admin.clients')} />
      <p className="text-muted">{t('common.comingSoon')}</p>
    </div>
  );
}
