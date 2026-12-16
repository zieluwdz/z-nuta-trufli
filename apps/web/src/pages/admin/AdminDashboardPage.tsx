import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { CalendarDays, Newspaper, Settings, Users } from 'lucide-react';
import { apiGet } from '../../lib/api';
import type { Appointment, ClientSummary, Slot } from '../../lib/types';
import { useI18n } from '../../lib/i18n-hook';
import { Card, PageHeader, Spinner } from '../../components/ui';

export function AdminDashboardPage() {
  const { t } = useI18n();
  const from = new Date().toISOString();
  const appts = useQuery({ queryKey: ['admin-appts', from], queryFn: () => apiGet<{ appointments: Appointment[] }>(`/admin/appointments?from=${encodeURIComponent(from)}`) });
  const clients = useQuery({ queryKey: ['admin-clients'], queryFn: () => apiGet<{ users: ClientSummary[] }>('/admin/clients') });
  const slots = useQuery({ queryKey: ['slots', from], queryFn: () => apiGet<{ slots: Slot[] }>(`/slots?from=${encodeURIComponent(from)}`) });

  const cards = [
    { label: t('admin.appointments'), value: appts.data?.appointments.length ?? 0, icon: CalendarDays, to: '/admin/schedule' },
    { label: t('admin.clients'), value: clients.data?.users.length ?? 0, icon: Users, to: '/admin/clients' },
    { label: t('calendar.openSlots'), value: slots.data?.slots.length ?? 0, icon: CalendarDays, to: '/admin/schedule' },
    { label: t('admin.blog'), value: '—', icon: Newspaper, to: '/admin/blog' },
  ];

  return (
    <div className="space-y-4">
      <PageHeader title={t('admin.dashboard')} />
      {appts.isLoading || clients.isLoading ? <Spinner label={t('common.loading')} /> : null}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <Link key={c.label} to={c.to} className="card hover:bg-surface-muted">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm text-muted">{c.label}</div>
                  <div className="mt-2 text-3xl font-semibold">{c.value}</div>
                </div>
                <Icon className="text-accent" />
              </div>
            </Link>
          );
        })}
      </div>
      <Card>
        <h2 className="mb-3 text-lg font-semibold">{t('dashboard.quickLinks')}</h2>
        <div className="grid gap-2 sm:grid-cols-2">
          <Link className="btn-ghost justify-start" to="/admin/schedule"><CalendarDays size={18} />{t('admin.schedule')}</Link>
          <Link className="btn-ghost justify-start" to="/admin/clients"><Users size={18} />{t('admin.clients')}</Link>
          <Link className="btn-ghost justify-start" to="/admin/blog"><Newspaper size={18} />{t('admin.blog')}</Link>
          <Link className="btn-ghost justify-start" to="/admin/settings"><Settings size={18} />{t('admin.settings')}</Link>
        </div>
      </Card>
    </div>
  );
}
