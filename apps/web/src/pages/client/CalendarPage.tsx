import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiGet, apiPost } from '../../lib/api';
import type { Dog, Slot } from '../../lib/types';
import { useI18n } from '../../lib/i18n-hook';
import { Button, Card, Empty, Field, PageHeader, Select, Spinner } from '../../components/ui';
import { formatDateTime } from '../../lib/format';

export function CalendarPage() {
  const { t, locale } = useI18n();
  const qc = useQueryClient();
  const from = useMemo(() => new Date().toISOString(), []);
  const slots = useQuery({ queryKey: ['slots', from], queryFn: () => apiGet<{ slots: Slot[] }>(`/slots?from=${encodeURIComponent(from)}`) });
  const dogs = useQuery({ queryKey: ['dogs'], queryFn: () => apiGet<{ dogs: Dog[] }>('/dogs') });
  const [dogId, setDogId] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const book = useMutation({
    mutationFn: (slotId: string) => apiPost<{ appointment: unknown }>('/appointments', { slotId, dogId: dogId || undefined }),
    onSuccess: async () => {
      setMessage(t('calendar.booked'));
      await qc.invalidateQueries({ queryKey: ['slots'] });
      await qc.invalidateQueries({ queryKey: ['appointments'] });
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
      </Card>

      {slots.isLoading ? <Spinner label={t('common.loading')} /> : (slots.data?.slots.length ?? 0) === 0 ? <Card><Empty>{t('calendar.noSlots')}</Empty></Card> : (
        <div className="space-y-3">
          {slots.data?.slots.map((slot) => (
            <Card key={slot.id} className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="font-medium">{formatDateTime(slot.startAt, locale)}</div>
                <div className="text-sm text-muted">{t(`slot.${slot.type}`)} · {t('calendar.capacity')}: {slot.capacity}</div>
              </div>
              <Button onClick={() => book.mutate(slot.id)} disabled={book.isPending}>{t('action.book')}</Button>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
