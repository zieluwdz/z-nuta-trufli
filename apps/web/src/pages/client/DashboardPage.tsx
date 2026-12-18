import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { CalendarDays, Dog, Newspaper } from 'lucide-react';
import { apiGet, apiPatch } from '../../lib/api';
import { apiErrorMessage } from '../../lib/api-error';
import type { Appointment, Note } from '../../lib/types';
import { isUpcomingAppointment } from '../../lib/appointment-status';
import { useI18n } from '../../lib/i18n-hook';
import { Badge, Button, Card, Empty, ErrorText, PageHeader, Spinner } from '../../components/ui';
import { formatDateTime } from '../../lib/format';

const withdrawable = (status: Appointment['status']) => status === 'REQUESTED' || status === 'CONFIRMED';

function statusTone(status: Appointment['status']) {
  if (status === 'WITHDRAWN' || status === 'CANCELLED' || status === 'REJECTED') return 'muted' as const;
  if (status === 'REQUESTED') return 'accent' as const;
  if (status === 'COMPLETED') return 'accent' as const;
  return 'success' as const;
}

export function DashboardPage() {
  const { t, locale } = useI18n();
  const qc = useQueryClient();
  const now = useMemo(() => new Date().toISOString(), []);
  const [error, setError] = useState<string | null>(null);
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

  const withdraw = useMutation({
    mutationFn: (id: string) => apiPatch(`/appointments/${id}/withdraw`),
    onSuccess: async () => {
      setError(null);
      await qc.invalidateQueries({ queryKey: ['appointments'] });
      await qc.invalidateQueries({ queryKey: ['slots'] });
    },
    onError: (err) => setError(apiErrorMessage(t, err)),
  });

  const upcoming = (appts.data?.appointments ?? [])
    .filter((a) => isUpcomingAppointment(a.status))
    .sort((a, b) => a.startAt.localeCompare(b.startAt));

  return (
    <div className="space-y-4">
      <PageHeader title={t('dashboard.title')} />
      <div className="grid gap-4 md:grid-cols-3">
        <Link to="/dogs" className="card flex items-center gap-3 hover:bg-surface-muted"><Dog className="text-accent" /> <span className="font-medium">{t('nav.dogs')}</span></Link>
        <Link to="/calendar" className="card flex items-center gap-3 hover:bg-surface-muted"><CalendarDays className="text-accent" /> <span className="font-medium">{t('nav.calendar')}</span></Link>
        <Link to="/" className="card flex items-center gap-3 hover:bg-surface-muted"><Newspaper className="text-accent" /> <span className="font-medium">{t('nav.blog')}</span></Link>
      </div>

      <Card>
        <h2 className="mb-3 text-lg font-semibold">{t('dashboard.upcoming')}</h2>
        {appts.isLoading ? <Spinner label={t('common.loading')} /> : upcoming.length === 0 ? <Empty>{t('dashboard.noAppointments')}</Empty> : (
          <ul className="max-h-[45vh] space-y-3 overflow-y-auto pr-1">
            {upcoming.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 border-b pb-3 last:border-b-0 last:pb-0">
                <div className="min-w-0 flex-1">
                  <div className="font-medium">{formatDateTime(a.startAt, locale)}</div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted">
                    <span>{t(`slot.${a.type}`)}</span>
                    <Badge tone={statusTone(a.status)}>{t(`appt.${a.status}`)}</Badge>
                    {dogs.data?.dogs.find((d) => d.id === a.dogId)?.name ? (
                      <span>{dogs.data?.dogs.find((d) => d.id === a.dogId)?.name}</span>
                    ) : null}
                  </div>
                </div>
                {withdrawable(a.status) ? (
                  <Button
                    variant="ghost"
                    disabled={withdraw.isPending}
                    onClick={() => { if (confirm(t('text.withdrawConfirm'))) withdraw.mutate(a.id); }}
                  >
                    {t('action.withdraw')}
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        {error ? <div className="mt-3"><ErrorText>{error}</ErrorText></div> : null}
      </Card>

      <Card>
        <h2 className="mb-3 text-lg font-semibold">{t('dashboard.recentNotes')}</h2>
        {notes.isLoading ? <Spinner label={t('common.loading')} /> : (notes.data?.length ?? 0) === 0 ? <Empty>{t('dashboard.noNotes')}</Empty> : (
          <ul className="max-h-[45vh] space-y-3 overflow-y-auto pr-1">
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
