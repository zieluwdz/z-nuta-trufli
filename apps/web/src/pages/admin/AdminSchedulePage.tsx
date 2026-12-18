import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { apiDelete, apiGet, apiPatch, apiPost } from '../../lib/api';
import type { Appointment, ClientSummary, Dog, Slot } from '../../lib/types';
import { useI18n } from '../../lib/i18n-hook';
import { Badge, Button, Card, Empty, ErrorText, Field, Input, PageHeader, Select, Spinner } from '../../components/ui';
import { formatDateTime, fromDateTimeLocalValue, toDateTimeLocalValue } from '../../lib/format';
import { calendarGridDays, dateKeyFromIso, dayRange, localDateKey, monthRange } from '../../lib/calendar';

type SlotForm = {
  type: Slot['type'];
  startAt: string;
  endAt: string;
  capacity: number;
  status: Slot['status'];
};

type ScheduleEvent = {
  key: string;
  slot: Slot | null;
  startAt: string;
  endAt: string;
  type: Appointment['type'];
  appointments: Appointment[];
  bookedCount: number;
  capacity: number | null;
};

type AppointmentUpdate = {
  id: string;
  status?: Appointment['status'];
  paymentStatus?: Appointment['paymentStatus'];
};

const defaultSlotForm = (date: Date = new Date()): SlotForm => {
  const start = new Date(date);
  start.setMinutes(0, 0, 0);
  start.setHours(start.getHours() + 1);
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  return {
    type: 'INDIVIDUAL',
    startAt: toDateTimeLocalValue(start.toISOString()),
    endAt: toDateTimeLocalValue(end.toISOString()),
    capacity: 1,
    status: 'OPEN',
  };
};

function formFromSlot(slot: Slot): SlotForm {
  return {
    type: slot.type,
    startAt: toDateTimeLocalValue(slot.startAt),
    endAt: toDateTimeLocalValue(slot.endAt),
    capacity: slot.capacity,
    status: slot.status,
  };
}

function statusTone(status: Appointment['status']) {
  if (status === 'WITHDRAWN' || status === 'CANCELLED' || status === 'REJECTED') return 'muted' as const;
  if (status === 'REQUESTED' || status === 'COMPLETED') return 'accent' as const;
  return 'success' as const;
}

function paymentTone(status: Appointment['paymentStatus']) {
  if (status === 'PAID') return 'success';
  if (status === 'CANCELLED') return 'muted';
  return 'danger';
}

function SlotFields({
  form,
  onChange,
  t,
}: {
  form: SlotForm;
  onChange: (patch: Partial<SlotForm>) => void;
  t: (key: string) => string;
}) {
  return (
    <>
      <Field label={t('calendar.type')}>
        <Select value={form.type} onChange={(e) => onChange({ type: e.target.value as Slot['type'] })}>
          <option value="INDIVIDUAL">{t('slot.INDIVIDUAL')}</option>
          <option value="GROUP">{t('slot.GROUP')}</option>
          <option value="WALK">{t('slot.WALK')}</option>
        </Select>
      </Field>
      <Field label={t('admin.capacity')}>
        <Input type="number" min={1} max={30} value={form.capacity} onChange={(e) => onChange({ capacity: Number(e.target.value) })} />
      </Field>
      <Field label={t('admin.startAt')}>
        <Input type="datetime-local" value={form.startAt} onChange={(e) => onChange({ startAt: e.target.value })} required />
      </Field>
      <Field label={t('admin.endAt')}>
        <Input type="datetime-local" value={form.endAt} onChange={(e) => onChange({ endAt: e.target.value })} required />
      </Field>
      <Field label={t('common.status')}>
        <Select value={form.status} onChange={(e) => onChange({ status: e.target.value as Slot['status'] })}>
          <option value="OPEN">{t('slot.OPEN')}</option>
          <option value="CLOSED">{t('slot.CLOSED')}</option>
        </Select>
      </Field>
    </>
  );
}

export function AdminSchedulePage() {
  const { t, locale } = useI18n();
  const qc = useQueryClient();
  const [month, setMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedDay, setSelectedDay] = useState(() => localDateKey(new Date()));
  const [selectedEventKey, setSelectedEventKey] = useState<string | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [createForm, setCreateForm] = useState<SlotForm>(defaultSlotForm);
  const [editingSlotId, setEditingSlotId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<SlotForm | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const range = useMemo(() => monthRange(month), [month]);
  const slots = useQuery({
    queryKey: ['admin-slots', range.from, range.to],
    queryFn: () => apiGet<{ slots: Slot[] }>(`/slots?from=${encodeURIComponent(range.from)}&to=${encodeURIComponent(range.to)}`),
  });
  const appointments = useQuery({
    queryKey: ['admin-appointments', range.from, range.to],
    queryFn: () => apiGet<{ appointments: Appointment[] }>(`/admin/appointments?from=${encodeURIComponent(range.from)}&to=${encodeURIComponent(range.to)}`),
  });
  const clients = useQuery({ queryKey: ['admin-clients'], queryFn: () => apiGet<{ users: ClientSummary[] }>('/admin/clients') });
  const dogs = useQuery({ queryKey: ['admin-dogs'], queryFn: () => apiGet<{ dogs: Dog[] }>('/dogs') });

  const createSlot = useMutation({
    mutationFn: () => apiPost('/slots', {
      type: createForm.type,
      startAt: fromDateTimeLocalValue(createForm.startAt),
      endAt: fromDateTimeLocalValue(createForm.endAt),
      capacity: Number(createForm.capacity),
      status: createForm.status,
    }),
    onSuccess: async () => {
      setFeedback(t('admin.slotCreated'));
      setError(null);
      setShowCreateForm(false);
      await qc.invalidateQueries({ queryKey: ['admin-slots'] });
      await qc.invalidateQueries({ queryKey: ['slots'] });
    },
    onError: () => { setError(t('error.generic')); setFeedback(null); },
  });

  const updateSlot = useMutation({
    mutationFn: (id: string) => {
      if (!editForm) throw new Error('Missing slot form');
      return apiPatch(`/slots/${id}`, {
        type: editForm.type,
        startAt: fromDateTimeLocalValue(editForm.startAt),
        endAt: fromDateTimeLocalValue(editForm.endAt),
        capacity: Number(editForm.capacity),
        status: editForm.status,
      });
    },
    onSuccess: async () => {
      setFeedback(t('admin.slotUpdated'));
      setError(null);
      setEditingSlotId(null);
      setEditForm(null);
      await qc.invalidateQueries({ queryKey: ['admin-slots'] });
      await qc.invalidateQueries({ queryKey: ['slots'] });
    },
    onError: () => { setError(t('error.generic')); setFeedback(null); },
  });

  const deleteSlot = useMutation({
    mutationFn: (id: string) => apiDelete(`/slots/${id}`),
    onSuccess: async () => {
      setFeedback(t('admin.slotDeleted'));
      setError(null);
      setSelectedEventKey(null);
      setEditingSlotId(null);
      setEditForm(null);
      await qc.invalidateQueries({ queryKey: ['admin-slots'] });
      await qc.invalidateQueries({ queryKey: ['admin-appointments'] });
      await qc.invalidateQueries({ queryKey: ['slots'] });
    },
    onError: () => { setError(t('error.generic')); setFeedback(null); },
  });

  const updateAppointment = useMutation({
    mutationFn: (payload: AppointmentUpdate) => apiPatch(`/admin/appointments/${payload.id}`, {
      ...(payload.status ? { status: payload.status } : {}),
      ...(payload.paymentStatus ? { paymentStatus: payload.paymentStatus } : {}),
    }),
    onSuccess: async () => {
      setFeedback(t('admin.appointmentUpdated'));
      setError(null);
      await qc.invalidateQueries({ queryKey: ['admin-appointments'] });
      await qc.invalidateQueries({ queryKey: ['admin-slots'] });
      await qc.invalidateQueries({ queryKey: ['appointments'] });
      await qc.invalidateQueries({ queryKey: ['slots'] });
    },
    onError: () => { setError(t('error.generic')); setFeedback(null); },
  });

  const clientById = useMemo(() => new Map((clients.data?.users ?? []).map((client) => [client.id, client])), [clients.data]);
  const dogById = useMemo(() => new Map((dogs.data?.dogs ?? []).map((dog) => [dog.id, dog])), [dogs.data]);
  const allAppointments = appointments.data?.appointments ?? [];
  const allSlots = slots.data?.slots ?? [];

  const events = useMemo<ScheduleEvent[]>(() => {
    const slotEvents: ScheduleEvent[] = allSlots.map((slot) => {
      const slotAppointments = allAppointments.filter((appointment) => appointment.slotId === slot.id);
      return {
        key: `slot:${slot.id}`,
        slot,
        startAt: slot.startAt,
        endAt: slot.endAt,
        type: slot.type,
        appointments: slotAppointments,
        bookedCount: slot.bookedCount ?? slotAppointments.filter((appointment) => !['CANCELLED', 'WITHDRAWN', 'REJECTED'].includes(appointment.status)).length,
        capacity: slot.capacity,
      };
    });
    const standaloneEvents: ScheduleEvent[] = allAppointments
      .filter((appointment) => !appointment.slotId)
      .map((appointment) => ({
        key: `appointment:${appointment.id}`,
        slot: null,
        startAt: appointment.startAt,
        endAt: appointment.endAt,
        type: appointment.type,
        appointments: [appointment],
        bookedCount: appointment.status === 'CANCELLED' || appointment.status === 'WITHDRAWN' || appointment.status === 'REJECTED' ? 0 : 1,
        capacity: null,
      }));
    return [...slotEvents, ...standaloneEvents].sort((a, b) => a.startAt.localeCompare(b.startAt));
  }, [allAppointments, allSlots]);

  const gridDays = useMemo(() => calendarGridDays(month), [month]);
  const eventsByDay = useMemo(() => {
    const result = new Map<string, ScheduleEvent[]>();
    for (const event of events) {
      const key = dateKeyFromIso(event.startAt);
      const current = result.get(key) ?? [];
      current.push(event);
      result.set(key, current);
    }
    return result;
  }, [events]);
  const dayEvents = eventsByDay.get(selectedDay) ?? [];
  const selectedEvent = dayEvents.find((event) => event.key === selectedEventKey) ?? dayEvents[0] ?? null;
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
  const isLoading = slots.isLoading || appointments.isLoading || clients.isLoading || dogs.isLoading;
  const hasError = slots.isError || appointments.isError || clients.isError || dogs.isError;

  function changeMonth(offset: number) {
    const nextMonth = new Date(month.getFullYear(), month.getMonth() + offset, 1);
    setMonth(nextMonth);
    setSelectedDay(localDateKey(nextMonth));
    setSelectedEventKey(null);
    setEditingSlotId(null);
    setEditForm(null);
  }

  function goToToday() {
    const today = new Date();
    setMonth(new Date(today.getFullYear(), today.getMonth(), 1));
    setSelectedDay(localDateKey(today));
    setSelectedEventKey(null);
  }

  function selectDay(date: Date) {
    setSelectedDay(localDateKey(date));
    setSelectedEventKey(null);
    setEditingSlotId(null);
    setEditForm(null);
  }

  function beginEdit(slot: Slot) {
    setEditingSlotId(slot.id);
    setEditForm(formFromSlot(slot));
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('admin.schedule')}
        action={<Button onClick={() => {
          const willOpen = !showCreateForm;
          setShowCreateForm(willOpen);
          setError(null);
          if (willOpen) setCreateForm(defaultSlotForm(selectedDate));
        }}>{showCreateForm ? t('action.cancel') : t('admin.createSlot')}</Button>}
      />

      {feedback ? <p className="text-sm text-success" role="status">{feedback}</p> : null}
      {error ? <ErrorText>{error}</ErrorText> : null}

      {showCreateForm ? (
        <Card>
          <h2 className="mb-3 text-lg font-semibold">{t('admin.createSlot')}</h2>
          <form className="grid gap-3 sm:grid-cols-2" onSubmit={(event) => { event.preventDefault(); setFeedback(null); createSlot.mutate(); }}>
            <SlotFields form={createForm} onChange={(patch) => setCreateForm((current) => ({ ...current, ...patch }))} t={t} />
            <div className="flex items-end gap-2">
              <Button type="submit" disabled={createSlot.isPending}>{createSlot.isPending ? t('common.loading') : t('action.create')}</Button>
              <Button type="button" variant="ghost" onClick={() => setShowCreateForm(false)}>{t('action.cancel')}</Button>
            </div>
          </form>
        </Card>
      ) : null}

      <Card>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Button type="button" variant="ghost" onClick={() => changeMonth(-1)} aria-label={t('calendar.previousMonth')}>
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
            const dayEventsForDate = eventsByDay.get(key) ?? [];
            const pendingCount = dayEventsForDate.reduce((total, event) => total + event.appointments.filter((appointment) => appointment.status === 'REQUESTED').length, 0);
            const isSelected = key === selectedDay;
            const isToday = key === localDateKey(new Date());
            return (
              <div key={key} className="min-h-16 sm:min-h-20" role="gridcell">
                <button
                  type="button"
                  onClick={() => selectDay(date)}
                  aria-pressed={isSelected}
                  aria-label={`${new Intl.DateTimeFormat(localeName, { dateStyle: 'full' }).format(date)}${dayEventsForDate.length ? `, ${dayEventsForDate.length}` : ''}`}
                  className={`flex h-full min-h-16 w-full flex-col items-center rounded-xl border p-1.5 text-sm transition-colors sm:min-h-20 sm:p-2 ${isSelected ? 'border-accent bg-accent-soft text-accent' : 'border-transparent hover:border-border hover:bg-surface-muted'} ${isToday ? 'font-bold' : ''}`}
                >
                  <span>{date.getDate()}</span>
                  {dayEventsForDate.length > 0 ? (
                    <span className="mt-1 flex flex-wrap items-center justify-center gap-1" aria-hidden="true">
                      <span className="h-1.5 w-1.5 rounded-full bg-accent" />
                      <span className="text-[10px] font-medium">{dayEventsForDate.length}</span>
                      {pendingCount > 0 ? <span className="rounded-full bg-danger px-1 text-[9px] leading-4 text-white">{pendingCount}</span> : null}
                    </span>
                  ) : null}
                </button>
              </div>
            );
          })}
        </div>
      </Card>

      {isLoading ? <Spinner label={t('common.loading')} /> : hasError ? (
        <Card><ErrorText>{t('common.loadingError')}</ErrorText></Card>
      ) : (
        <div className="grid items-start gap-4 xl:grid-cols-[minmax(280px,0.8fr)_minmax(0,1.2fr)]">
          <Card>
            <h2 className="mb-3 text-lg font-semibold">{t('calendar.daySessions')}</h2>
            <p className="mb-3 text-sm text-muted capitalize">{selectedDateTitle}</p>
            {dayEvents.length === 0 ? <Empty>{t('calendar.noSessionsDay')}</Empty> : (
              <div className="max-h-[65vh] space-y-2 overflow-y-auto pr-1">
                {dayEvents.map((event) => {
                  const pendingCount = event.appointments.filter((appointment) => appointment.status === 'REQUESTED').length;
                  const activeCount = event.appointments.filter((appointment) => !['CANCELLED', 'WITHDRAWN', 'REJECTED'].includes(appointment.status)).length;
                  return (
                    <button
                      key={event.key}
                      type="button"
                      onClick={() => { setSelectedEventKey(event.key); setEditingSlotId(null); setEditForm(null); }}
                      aria-pressed={selectedEvent?.key === event.key}
                      className={`w-full rounded-xl border p-3 text-left transition-colors ${selectedEvent?.key === event.key ? 'border-accent bg-accent-soft' : 'border-border hover:bg-surface-muted'}`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="font-semibold">{formatDateTime(event.startAt, locale)}–{new Intl.DateTimeFormat(localeName, { timeStyle: 'short' }).format(new Date(event.endAt))}</div>
                          <div className="mt-1 text-sm text-muted">{t(`slot.${event.type}`)}</div>
                        </div>
                        {pendingCount > 0 ? <Badge tone="danger">{pendingCount} · {t('admin.pendingRequests')}</Badge> : null}
                      </div>
                      <div className="mt-2 text-xs text-muted">
                        {event.capacity === null
                          ? `${t('label.participants')}: ${activeCount}`
                          : `${t('label.booked')}: ${event.bookedCount}/${event.capacity} · ${t('label.available')}: ${Math.max(0, event.capacity - event.bookedCount)}`}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </Card>

          <Card>
            {!selectedEvent ? (
              <div className="space-y-2">
                <h2 className="text-lg font-semibold">{t('label.participants')}</h2>
                <Empty>{t('calendar.selectSessionHint')}</Empty>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-semibold">{formatDateTime(selectedEvent.startAt, locale)}</h2>
                    <p className="text-sm text-muted">{t(`slot.${selectedEvent.type}`)} · {formatDateTime(selectedEvent.endAt, locale)}</p>
                    {selectedEvent.slot ? (
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <Badge tone={selectedEvent.slot.status === 'OPEN' ? 'success' : 'muted'}>{t(`slot.${selectedEvent.slot.status}`)}</Badge>
                        <span className="text-xs text-muted">{t('label.booked')}: {selectedEvent.bookedCount}/{selectedEvent.capacity}</span>
                      </div>
                    ) : null}
                  </div>
                  {selectedEvent.slot ? (
                    <div className="flex gap-2">
                      <Button type="button" variant="ghost" onClick={() => beginEdit(selectedEvent.slot!)}>{t('action.edit')}</Button>
                      <Button
                        type="button"
                        variant="danger"
                        onClick={() => { if (confirm(t('admin.slotDeleteConfirm'))) deleteSlot.mutate(selectedEvent.slot!.id); }}
                        disabled={deleteSlot.isPending}
                      >{t('action.delete')}</Button>
                    </div>
                  ) : null}
                </div>

                {editingSlotId && editForm && selectedEvent.slot?.id === editingSlotId ? (
                  <div className="rounded-xl border border-border p-3">
                    <h3 className="mb-3 font-semibold">{t('admin.slotEdit')}</h3>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <SlotFields form={editForm} onChange={(patch) => setEditForm((current) => current ? { ...current, ...patch } : current)} t={t} />
                    </div>
                    <div className="mt-3 flex gap-2">
                      <Button type="button" onClick={() => updateSlot.mutate(editingSlotId)} disabled={updateSlot.isPending}>{t('action.save')}</Button>
                      <Button type="button" variant="ghost" onClick={() => { setEditingSlotId(null); setEditForm(null); }}>{t('action.cancel')}</Button>
                    </div>
                  </div>
                ) : null}

                <div>
                  <h3 className="mb-3 font-semibold">{t('label.participants')} ({selectedEvent.appointments.length})</h3>
                  {selectedEvent.appointments.length === 0 ? <Empty>{t('admin.noAppointments')}</Empty> : (
                    <div className="space-y-3">
                      {selectedEvent.appointments.map((appointment) => {
                        const client = clientById.get(appointment.clientId);
                        const dog = appointment.dogId ? dogById.get(appointment.dogId) : undefined;
                        const pending = updateAppointment.isPending;
                        return (
                          <article key={appointment.id} className="rounded-xl border border-border p-3 sm:p-4">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="min-w-0">
                                <h4 className="font-semibold">{client?.name ?? appointment.clientId.slice(0, 8)}</h4>
                                <p className="break-all text-xs text-muted">{client?.email ?? ''}</p>
                                <p className="mt-1 text-sm">{t('admin.dog')}: {dog?.name ?? t('common.none')}</p>
                              </div>
                              <Badge tone={statusTone(appointment.status)}>{t(`appt.${appointment.status}`)}</Badge>
                            </div>

                            <div className="mt-3 grid gap-3 sm:grid-cols-2">
                              <section className="rounded-lg bg-surface-muted/40 p-3" aria-label={t('admin.payment')}>
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="label">{t('admin.payment')}</span>
                                  <Badge tone={paymentTone(appointment.paymentStatus)}>{t(`payment.${appointment.paymentStatus}`)}</Badge>
                                </div>
                                <div className="mt-2 grid grid-cols-2 gap-2">
                                  <Button
                                    type="button"
                                    variant={appointment.paymentStatus === 'PAID' ? 'primary' : 'ghost'}
                                    className="!min-h-10 !px-2 text-xs"
                                    aria-pressed={appointment.paymentStatus === 'PAID'}
                                    disabled={pending || appointment.paymentStatus === 'PAID'}
                                    onClick={() => updateAppointment.mutate({ id: appointment.id, paymentStatus: 'PAID' })}
                                  >{t('payment.PAID')}</Button>
                                  <Button
                                    type="button"
                                    variant={appointment.paymentStatus === 'UNPAID' ? 'primary' : 'ghost'}
                                    className="!min-h-10 !px-2 text-xs"
                                    aria-pressed={appointment.paymentStatus === 'UNPAID'}
                                    disabled={pending || appointment.paymentStatus === 'UNPAID'}
                                    onClick={() => updateAppointment.mutate({ id: appointment.id, paymentStatus: 'UNPAID' })}
                                  >{t('payment.UNPAID')}</Button>
                                </div>
                              </section>

                              <section className="rounded-lg bg-surface-muted/40 p-3" aria-label={t('common.status')}>
                                <span className="label">{t('common.status')}</span>
                                {appointment.status === 'REQUESTED' ? (
                                  <div className="mt-2 grid grid-cols-2 gap-2">
                                    <Button
                                      type="button"
                                      className="!min-h-10 !px-2 text-xs"
                                      disabled={pending}
                                      onClick={() => updateAppointment.mutate({ id: appointment.id, status: 'CONFIRMED' })}
                                    >{t('admin.accept')}</Button>
                                    <Button
                                      type="button"
                                      variant="danger"
                                      className="!min-h-10 !px-2 text-xs"
                                      disabled={pending}
                                      onClick={() => { if (confirm(t('admin.rejectConfirm'))) updateAppointment.mutate({ id: appointment.id, status: 'REJECTED' }); }}
                                    >{t('admin.reject')}</Button>
                                  </div>
                                ) : appointment.status === 'CONFIRMED' ? (
                                  <div className="mt-2 grid grid-cols-2 gap-2">
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      className="!min-h-10 !px-2 text-xs"
                                      disabled={pending}
                                      onClick={() => updateAppointment.mutate({ id: appointment.id, status: 'COMPLETED' })}
                                    >{t('admin.markComplete')}</Button>
                                    <Button
                                      type="button"
                                      variant="danger"
                                      className="!min-h-10 !px-2 text-xs"
                                      disabled={pending}
                                      onClick={() => { if (confirm(t('admin.cancelBookingConfirm'))) updateAppointment.mutate({ id: appointment.id, status: 'CANCELLED' }); }}
                                    >{t('admin.cancelBooking')}</Button>
                                  </div>
                                ) : (
                                  <p className="mt-2 text-sm text-muted">{t(`appt.${appointment.status}`)}</p>
                                )}
                              </section>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
