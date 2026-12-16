import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiGet, apiPost } from '../../lib/api';
import { apiErrorMessage } from '../../lib/api-error';
import type { AppointmentStatus, Dog, Slot } from '../../lib/types';
import { useI18n } from '../../lib/i18n-hook';
import { Badge, Button, Card, Empty, ErrorText, Field, PageHeader, Select, Spinner } from '../../components/ui';
import { formatDateTime } from '../../lib/format';

const activeStatuses: AppointmentStatus[] = ['REQUESTED', 'CONFIRMED'];

export function CalendarPage() {
  const { t, locale } = useI18n();
  const qc = useQueryClient();
  // Pokaż również sesje rozpoczęte dzisiaj — rezerwacja w trwającej sesji jest dozwolona.
  const from = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d.toISOString();
  }, []);
  const slots = useQuery({ queryKey: ['slots', from], queryFn: () => apiGet<{ slots: Slot[] }>(`/slots?from=${encodeURIComponent(from)}`) });
  const dogs = useQuery({ queryKey: ['dogs'], queryFn: () => apiGet<{ dogs: Dog[] }>('/dogs') });
  const [dogId, setDogId] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const book = useMutation({
    mutationFn: (slotId: string) => apiPost<{ appointment: unknown }>('/appointments', { slotId, dogId: dogId || undefined }),
    onSuccess: async () => {
      setError(null);
      setMessage(t('calendar.booked'));
      await qc.invalidateQueries({ queryKey: ['slots'] });
      await qc.invalidateQueries({ queryKey: ['appointments'] });
    },
    onError: (err) => {
      setMessage(null);
      setError(apiErrorMessage(t, err));
    },
  });

  return (
    <div className="space-y-4">
      <PageHeader title={t('calendar.title')} subtitle={t('calendar.openSlots')} />
      <Card>
        <Field label={t('calendar.selectDog')}>
          <Select value={dogId} onChange={(e) => setDogId(e.target.value)}>
            <option value="">{t('common.none')}</option>
            {dogs.data?.dogs.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </Select>
        </Field>
        {message ? <p className="mt-3 text-sm text-success">{message}</p> : null}
        {error ? <div className="mt-3"><ErrorText>{error}</ErrorText></div> : null}
      </Card>

      {slots.isLoading ? <Spinner label={t('common.loading')} /> : slots.isError ? <ErrorText>{t('common.loadingError')}</ErrorText> : (slots.data?.slots.length ?? 0) === 0 ? <Card><Empty>{t('calendar.noSlots')}</Empty></Card> : (
        <div className="max-h-[65vh] space-y-3 overflow-y-auto pr-1">
          {slots.data?.slots.map((slot) => {
            const booked = slot.bookedCount ?? 0;
            const available = slot.available ?? Math.max(0, slot.capacity - booked);
            const mine = slot.mineStatus && activeStatuses.includes(slot.mineStatus) ? slot.mineStatus : null;
            const disabled = book.isPending || slot.status === 'CLOSED' || available === 0 || mine !== null;
            return (
              <Card key={slot.id} className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="font-medium">{formatDateTime(slot.startAt, locale)}</div>
                  <div className="text-sm text-muted">
                    {t(`slot.${slot.type}`)} · {t('label.capacity')}: {slot.capacity} · {t('label.booked')}: {booked} · {t('label.available')}: {available}
                  </div>
                  <div className="mt-1 text-xs text-muted">{t(`slot.${slot.status}`)}</div>
                  {mine ? (
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                      <span>{t('label.yourBooking')}:</span>
                      <Badge tone="accent">{t(`appt.${mine}`)}</Badge>
                    </div>
                  ) : null}
                </div>
                <Button onClick={() => book.mutate(slot.id)} disabled={disabled}>{t('action.book')}</Button>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
