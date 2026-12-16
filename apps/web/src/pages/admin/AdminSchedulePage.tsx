import { PageHeader } from '../../components/ui';
import { useI18n } from '../../lib/i18n-hook';

export function AdminSchedulePage() {
  const { t } = useI18n();
  return (
    <div className="space-y-4">
      <PageHeader title={t('admin.schedule')} />
      <p className="text-muted">{t('common.comingSoon')}</p>
    </div>
  );
}
