import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { apiGet, apiPost } from '../../lib/api';
import { apiErrorMessage } from '../../lib/api-error';
import type { AppointmentStatus, Dog, Slot } from '../../lib/types';
import { useI18n } from '../../lib/i18n-hook';
import { Badge, Button, Card, Empty, ErrorText, Field, PageHeader, Select, Spinner } from '../../components/ui';
import { formatDateTime } from '../../lib/format';
import { calendarGridDays, dateKeyFromIso, localDateKey, monthRange } from '../../lib/calendar';

const activeStatuses: AppointmentStatus[] = ['REQUESTED', 'CONFIRMED'];

export function CalendarPage() {
  const { t, locale } = useI18n();
  const qc = useQueryClient();
  const [month, setMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedDay, setSelectedDay] = useState(() => localDateKey(new Date()));
  const [dogId, setDogId] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const range = useMemo(() => monthRange(month), [month]);
  const slots = useQuery({
    queryKey: ['slots', range.from, range.to],
    queryFn: () => apiGet<{ slots: Slot[] }>(`/slots?from=${encodeURIComponent(range.from)}&to=${encodeURIComponent(range.to)}`),
  });
  const dogs = useQuery({ queryKey: ['dogs'], queryFn: () => apiGet<{ dogs: Dog[] }>('/dogs') });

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

  const gridDays = useMemo(() => calendarGridDays(month), [month]);
  const today = new Date();
  const todayKey = localDateKey(today);
  const currentMonthStart = new Date(today.getFullYear(), today.getMonth(), 1);
  const isCurrentMonth = month.getFullYear() === currentMonthStart.getFullYear() && month.getMonth() === currentMonthStart.getMonth();
  const slotsByDay = useMemo(() => {
    const result = new Map<string, Slot[]>();
    for (const slot of slots.data?.slots ?? []) {
      if (new Date(slot.endAt).getTime() <= Date.now()) continue;
      const key = dateKeyFromIso(slot.startAt);
      const current = result.get(key) ?? [];
      current.push(slot);
      result.set(key, current);
    }
    for (const daySlots of result.values()) daySlots.sort((a, b) => a.startAt.localeCompare(b.startAt));
    return result;
  }, [slots.data]);
  const daySlots = slotsByDay.get(selectedDay) ?? [];
  const selectedDate = useMemo(() => {
    const [year, monthNumber, day] = selectedDay.split('-').map(Number);
    return new Date(year ?? 0, (monthNumber ?? 1) - 1, day ?? 1, 12);
  }, [selectedDay]);
  const localeName = locale === 'pl' ? 'pl-PL' : 'en-GB';
  const monthTitle = new Intl.DateTimeFormat(localeName, { month: 'long', year: 'numeric' }).format(month);
  const selectedDateTitle = new Intl.DateTimeFormat(localeName, { dateStyle: 'full' }).format(selectedDate);
  const weekdays = Array.from({ length: 7 }, (_, index) => {
    const monday = new Date(2024, 0, 1 + index, 12);
    return new Intl.DateTimeFormat(localeName, { weekday: 'short' }).format(monday);
  });

  function changeMonth(offset: number) {
    const nextMonth = new Date(month.getFullYear(), month.getMonth() + offset, 1);
    setMonth(nextMonth);
    setSelectedDay(localDateKey(nextMonth));
    setMessage(null);
    setError(null);
  }

  function goToToday() {
    const today = new Date();
    setMonth(new Date(today.getFullYear(), today.getMonth(), 1));
    setSelectedDay(localDateKey(today));
    setMessage(null);
    setError(null);
  }

  function selectDay(date: Date) {
    setSelectedDay(localDateKey(date));
    setMessage(null);
    setError(null);
  }

  return (
    <div className="space-y-4">
      <PageHeader title={t('calendar.title')} subtitle={t('calendar.openSlots')} />

      <Card>
        <Field label={t('calendar.selectDog')}>
          <Select value={dogId} onChange={(event) => setDogId(event.target.value)}>
            <option value="">{t('common.none')}</option>
            {dogs.data?.dogs.map((dog) => <option key={dog.id} value={dog.id}>{dog.name}</option>)}
          </Select>
        </Field>
        {dogs.isError ? <div className="mt-2"><ErrorText>{t('common.loadingError')}</ErrorText></div> : null}
        {message ? <p className="mt-3 text-sm text-success" role="status">{message}</p> : null}
        {error ? <div className="mt-3"><ErrorText>{error}</ErrorText></div> : null}
      </Card>

      <Card>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Button type="button" variant="ghost" onClick={() => changeMonth(-1)} aria-label={t('calendar.previousMonth')} disabled={isCurrentMonth}>
              <ChevronLeft size={18} />
            </Button>
            <h2 className="min-w-40 text-center text-lg font-semibold capitalize">{monthTitle}</h2>
            <Button type="button" variant="ghost" onClick={() => changeMonth(1)} aria-label={t('calendar.nextMonth')}>
              <ChevronRight size={18} />
            </Button>
          </div>
          <Button type="button" variant="ghost" onClick={goToToday}>{t('calendar.today')}</Button>
        </div>

        <div className="grid grid-cols-7 gap-1" role="grid" aria-label={monthTitle}>
          {weekdays.map((weekday, index) => (
            <div key={`${weekday}-${index}`} className="px-1 py-2 text-center text-xs font-medium capitalize text-muted" role="columnheader">{weekday}</div>
          ))}
          {gridDays.map((date, index) => {
            if (!date) return <div key={`empty-${index}`} className="min-h-16 rounded-xl sm:min-h-20" role="gridcell" aria-hidden="true" />;
            const key = localDateKey(date);
            const dateSlots = slotsByDay.get(key) ?? [];
            const isSelected = key === selectedDay;
            const isToday = key === todayKey;
            const isPast = key < todayKey;
            return (
              <div key={key} className="min-h-16 sm:min-h-20" role="gridcell">
                <button
                  type="button"
                  onClick={() => selectDay(date)}
                  aria-pressed={isSelected}
                  aria-label={`${new Intl.DateTimeFormat(localeName, { dateStyle: 'full' }).format(date)}${dateSlots.length ? `, ${dateSlots.length}` : ''}`}
                  disabled={isPast}
                  className={`flex h-full min-h-16 w-full flex-col items-center rounded-xl border p-1.5 text-sm transition-colors sm:min-h-20 sm:p-2 ${isSelected ? 'border-accent bg-accent-soft text-accent' : 'border-transparent hover:border-border hover:bg-surface-muted'} ${isToday ? 'font-bold' : ''} ${isPast ? 'cursor-not-allowed opacity-40' : ''}`}
                >
                  <span>{date.getDate()}</span>
                  {dateSlots.length > 0 ? (
                    <span className="mt-1 flex items-center justify-center gap-1" aria-hidden="true">
                      <span className="h-1.5 w-1.5 rounded-full bg-accent" />
                      <span className="text-[10px] font-medium">{dateSlots.length}</span>
                    </span>
                  ) : null}
                </button>
              </div>
            );
          })}
        </div>
      </Card>

      <Card>
        <h2 className="mb-3 text-lg font-semibold">{t('calendar.daySessions')}</h2>
        <p className="mb-3 text-sm text-muted capitalize">{selectedDateTitle}</p>
        {slots.isLoading ? <Spinner label={t('common.loading')} /> : slots.isError ? <ErrorText>{t('common.loadingError')}</ErrorText> : daySlots.length === 0 ? <Empty>{t('calendar.noSessionsDay')}</Empty> : (
          <div className="max-h-[65vh] space-y-3 overflow-y-auto pr-1">
            {daySlots.map((slot) => {
              const booked = slot.bookedCount ?? 0;
              const available = slot.available ?? Math.max(0, slot.capacity - booked);
              const mine = slot.mineStatus ?? null;
              const hasActiveBooking = mine !== null && activeStatuses.includes(mine);
              const disabled = book.isPending || slot.status === 'CLOSED' || available === 0 || hasActiveBooking;
              return (
                <div key={slot.id} className="rounded-2xl border border-border p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="font-medium">{formatDateTime(slot.startAt, locale)}</div>
                      <div className="text-sm text-muted">
                        {t(`slot.${slot.type}`)} · {t('label.capacity')}: {slot.capacity} · {t('label.booked')}: {booked} · {t('label.available')}: {available}
                      </div>
                      <div className="mt-1 text-xs text-muted">{t(`slot.${slot.status}`)}</div>
                      {mine ? (
                        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                          <span>{t('label.yourBooking')}:</span>
                          <Badge tone={mine === 'REQUESTED' ? 'accent' : mine === 'CONFIRMED' ? 'success' : 'muted'}>{t(`appt.${mine}`)}</Badge>
                        </div>
                      ) : null}
                    </div>
                    <Button onClick={() => book.mutate(slot.id)} disabled={disabled}>{t('action.book')}</Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
