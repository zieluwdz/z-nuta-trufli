import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { CalendarDays, Dog, Newspaper } from 'lucide-react';
import { apiGet } from '../../lib/api';
import type { Appointment, Note } from '../../lib/types';
import { useI18n } from '../../lib/i18n-hook';
import { Card, Empty, PageHeader, Spinner } from '../../components/ui';
import { formatDateTime } from '../../lib/format';

export function DashboardPage() {
  const { t, locale } = useI18n();
  const now = useMemo(() => new Date().toISOString(), []);
  const appts = useQuery({
    queryKey: ['appointments', { from: now }],
    queryFn: () => apiGet<{ appointments: Appointment[] }>(`/appointments?from=${encodeURIComponent(now)}`),
  });
  const dogs = useQuery({ queryKey: ['dogs'], queryFn: () => apiGet<{ dogs: { id: string; name: string }[] }>('/dogs') });
  const notes = useQuery({
    queryKey: ['dashboard-notes'],
    queryFn: async () => {
      const dogsRes = await apiGet<{ dogs: { id: string; name: string }[] }>('/dogs');
      const first = dogsRes.dogs.slice(0, 3);
      const all = await Promise.all(first.map(async (d) => {
        const r = await apiGet<{ notes: Note[] }>(`/dogs/${d.id}/notes`);
        return r.notes.map((n) => ({ ...n, dogName: d.name }));
      }));
      return all.flat().sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 5);
    },
  });

  const upcoming = (appts.data?.appointments ?? []).slice(0, 5);

  return (
    <div className="space-y-4">
      <PageHeader title={t('dashboard.title')} />
      <div className="grid gap-4 md:grid-cols-3">
        <Link to="/dogs" className="card flex items-center gap-3 hover:bg-surface-muted"><Dog className="text-accent" /> <span className="font-medium">{t('nav.dogs')}</span></Link>
        <Link to="/calendar" className="card flex items-center gap-3 hover:bg-surface-muted"><CalendarDays className="text-accent" /> <span className="font-medium">{t('nav.calendar')}</span></Link>
        <Link to="/blog" className="card flex items-center gap-3 hover:bg-surface-muted"><Newspaper className="text-accent" /> <span className="font-medium">{t('nav.blog')}</span></Link>
      </div>

      <Card>
        <h2 className="mb-3 text-lg font-semibold">{t('dashboard.upcoming')}</h2>
        {appts.isLoading ? <Spinner label={t('common.loading')} /> : upcoming.length === 0 ? <Empty>{t('dashboard.noAppointments')}</Empty> : (
          <ul className="space-y-3">
            {upcoming.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 border-b pb-3 last:border-b-0 last:pb-0">
                <div>
                  <div className="font-medium">{formatDateTime(a.startAt, locale)}</div>
                  <div className="text-sm text-muted">{t(`slot.${a.type}`)} · {t(`appt.${a.status}`)}</div>
                </div>
                <span className="text-xs text-muted">{dogs.data?.dogs.find((d) => d.id === a.dogId)?.name ?? ''}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <h2 className="mb-3 text-lg font-semibold">{t('dashboard.recentNotes')}</h2>
        {notes.isLoading ? <Spinner label={t('common.loading')} /> : (notes.data?.length ?? 0) === 0 ? <Empty>{t('dashboard.noNotes')}</Empty> : (
          <ul className="space-y-3">
            {notes.data?.map((n) => (
              <li key={n.id} className="border-b pb-3 last:border-b-0 last:pb-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">{(n as Note & { dogName?: string }).dogName ?? t('common.details')}</span>
                  <span className="text-xs text-muted">{formatDateTime(n.createdAt, locale)}</span>
                </div>
                {n.summary ? <p className="mt-1 text-sm text-muted">{n.summary}</p> : null}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
