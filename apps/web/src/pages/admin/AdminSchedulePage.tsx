import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiDelete, apiGet, apiPatch, apiPost } from '../../lib/api';
import type { Appointment, ClientSummary, Slot } from '../../lib/types';
import { useI18n } from '../../lib/i18n-hook';
import { Badge, Button, Card, Empty, ErrorText, Field, Input, PageHeader, Select, Spinner } from '../../components/ui';
import { formatDateTime, fromDateTimeLocalValue, toDateTimeLocalValue } from '../../lib/format';

type SlotForm = {
  type: Slot['type'];
  startAt: string;
  endAt: string;
  capacity: number;
  status: Slot['status'];
};

const defaultSlotForm = (): SlotForm => {
  const start = new Date();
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

function slotTone(status: Slot['status']) {
  return status === 'OPEN' ? 'success' : 'muted';
}

function paymentTone(status: Appointment['paymentStatus']) {
  if (status === 'PAID') return 'success';
  if (status === 'CANCELLED') return 'muted';
  return 'danger';
}

function appointmentTone(status: Appointment['status']) {
  if (status === 'WITHDRAWN' || status === 'CANCELLED') return 'muted' as const;
  if (status === 'REQUESTED' || status === 'COMPLETED') return 'accent' as const;
  return 'success' as const;
}

export function AdminSchedulePage() {
  const { t, locale } = useI18n();
  const qc = useQueryClient();
  const from = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 14);
    return d.toISOString();
  }, []);

  const slots = useQuery({ queryKey: ['admin-slots', from], queryFn: () => apiGet<{ slots: Slot[] }>(`/slots?from=${encodeURIComponent(from)}`) });
  const appointments = useQuery({ queryKey: ['admin-appointments', from], queryFn: () => apiGet<{ appointments: Appointment[] }>(`/admin/appointments?from=${encodeURIComponent(from)}`) });
  const clients = useQuery({ queryKey: ['admin-clients'], queryFn: () => apiGet<{ users: ClientSummary[] }>('/admin/clients') });

  const [form, setForm] = useState<SlotForm>(defaultSlotForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<SlotForm | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const createSlot = useMutation({
    mutationFn: () => apiPost('/slots', {
      type: form.type,
      startAt: fromDateTimeLocalValue(form.startAt),
      endAt: fromDateTimeLocalValue(form.endAt),
      capacity: Number(form.capacity),
      status: form.status,
    }),
    onSuccess: async () => {
      setFeedback(t('admin.slotCreated'));
      setError(null);
      setForm(defaultSlotForm());
      await qc.invalidateQueries({ queryKey: ['admin-slots'] });
      await qc.invalidateQueries({ queryKey: ['slots'] });
    },
    onError: () => { setError(t('error.generic')); setFeedback(null); },
  });

  const updateSlot = useMutation({
    mutationFn: (id: string) => {
      if (!editForm) throw new Error('no form');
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
      setEditingId(null);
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
      await qc.invalidateQueries({ queryKey: ['admin-slots'] });
      await qc.invalidateQueries({ queryKey: ['slots'] });
    },
    onError: () => { setError(t('error.generic')); setFeedback(null); },
  });

  const updateAppointment = useMutation({
    mutationFn: (payload: { id: string; status?: Appointment['status']; paymentStatus?: Appointment['paymentStatus'] }) =>
      apiPatch(`/admin/appointments/${payload.id}`, {
        ...(payload.status ? { status: payload.status } : {}),
        ...(payload.paymentStatus ? { paymentStatus: payload.paymentStatus } : {}),
      }),
    onSuccess: async () => {
      setFeedback(t('admin.appointmentUpdated'));
      setError(null);
      await qc.invalidateQueries({ queryKey: ['admin-appointments'] });
      await qc.invalidateQueries({ queryKey: ['appointments'] });
    },
    onError: () => { setError(t('error.generic')); setFeedback(null); },
  });

  const sortedSlots = useMemo(() => (slots.data?.slots ?? []).slice().sort((a, b) => a.startAt.localeCompare(b.startAt)), [slots.data]);
  const sortedAppointments = useMemo(() => (appointments.data?.appointments ?? []).slice().sort((a, b) => b.startAt.localeCompare(a.startAt)), [appointments.data]);
  const clientName = (id: string) => clients.data?.users.find((u) => u.id === id)?.name ?? id.slice(0, 8);

  function startEdit(slot: Slot) {
    setEditingId(slot.id);
    setEditForm({
      type: slot.type,
      startAt: toDateTimeLocalValue(slot.startAt),
      endAt: toDateTimeLocalValue(slot.endAt),
      capacity: slot.capacity,
      status: slot.status,
    });
  }

  return (
    <div className="space-y-4">
      <PageHeader title={t('admin.schedule')} />

      <Card>
        <h2 className="mb-3 text-lg font-semibold">{t('admin.createSlot')}</h2>
        <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); setFeedback(null); createSlot.mutate(); }}>
          <Field label={t('calendar.type')}>
            <Select value={form.type} onChange={(e) => setForm((s) => ({ ...s, type: e.target.value as Slot['type'] }))}>
              <option value="INDIVIDUAL">{t('slot.INDIVIDUAL')}</option>
              <option value="GROUP">{t('slot.GROUP')}</option>
              <option value="WALK">{t('slot.WALK')}</option>
            </Select>
          </Field>
          <Field label={t('admin.capacity')}>
            <Input type="number" min={1} max={30} value={form.capacity} onChange={(e) => setForm((s) => ({ ...s, capacity: Number(e.target.value) }))} />
          </Field>
          <Field label={t('admin.startAt')}>
            <Input type="datetime-local" value={form.startAt} onChange={(e) => setForm((s) => ({ ...s, startAt: e.target.value }))} required />
          </Field>
          <Field label={t('admin.endAt')}>
            <Input type="datetime-local" value={form.endAt} onChange={(e) => setForm((s) => ({ ...s, endAt: e.target.value }))} required />
          </Field>
          <Field label={t('common.status')}>
            <Select value={form.status} onChange={(e) => setForm((s) => ({ ...s, status: e.target.value as Slot['status'] }))}>
              <option value="OPEN">{t('slot.OPEN')}</option>
              <option value="CLOSED">{t('slot.CLOSED')}</option>
            </Select>
          </Field>
          <div className="flex items-end">
            <Button type="submit" disabled={createSlot.isPending}>{t('action.create')}</Button>
          </div>
        </form>
        {feedback ? <p className="mt-3 text-sm text-success">{feedback}</p> : null}
        {error ? <p className="mt-3 text-sm text-danger">{error}</p> : null}
      </Card>

      <Card>
        <h2 className="mb-3 text-lg font-semibold">{t('admin.slots')}</h2>
        {slots.isLoading ? <Spinner label={t('common.loading')} /> : slots.isError ? <ErrorText>{t('common.loadingError')}</ErrorText> : sortedSlots.length === 0 ? <Empty>{t('admin.noSlots')}</Empty> : (
          <div className="max-h-[55vh] space-y-3 overflow-y-auto pr-1">
            {sortedSlots.map((slot) => {
              const isEditing = editingId === slot.id && editForm;
              return (
                <div key={slot.id} className="rounded-2xl border border-border p-4">
                  {!isEditing ? (
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="font-medium">{formatDateTime(slot.startAt, locale)}</div>
                        <div className="text-sm text-muted">
                          {t(`slot.${slot.type}`)} · {formatDateTime(slot.endAt, locale)} · {t('admin.capacity')}: {slot.capacity}
                        </div>
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <Badge tone={slotTone(slot.status)}>{t(`slot.${slot.status}`)}</Badge>
                          <span className="text-xs text-muted">
                            {t('label.capacity')}: {slot.capacity} · {t('label.booked')}: {slot.bookedCount ?? 0} · {t('label.available')}: {slot.available ?? 0}
                          </span>
                        </div>
                        {slot.capacity > 1 && (slot.participants?.length ?? 0) > 0 ? (
                          <div className="mt-2">
                            <div className="text-xs font-medium text-muted">{t('label.participants')}</div>
                            <ul className="mt-1 flex flex-wrap gap-2">
                              {slot.participants?.map((p, index) => (
                                <li key={`${p.clientId}-${index}`} className="flex items-center gap-1 text-xs">
                                  <span>{clientName(p.clientId)}</span>
                                  <Badge tone={appointmentTone(p.status)}>{t(`appt.${p.status}`)}</Badge>
                                </li>
                              ))}
                            </ul>
                          </div>
                        ) : null}
                      </div>
                      <div className="flex gap-2">
                        <Button variant="ghost" onClick={() => startEdit(slot)}>{t('action.edit')}</Button>
                        <Button variant="danger" onClick={() => { if (confirm(t('admin.slotDeleteConfirm'))) deleteSlot.mutate(slot.id); }} disabled={deleteSlot.isPending}>
                          {t('action.delete')}
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="text-sm font-medium">{t('admin.slotEdit')}</div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <Field label={t('calendar.type')}>
                          <Select value={editForm.type} onChange={(e) => setEditForm((s) => s ? ({ ...s, type: e.target.value as Slot['type'] }) : s)}>
                            <option value="INDIVIDUAL">{t('slot.INDIVIDUAL')}</option>
                            <option value="GROUP">{t('slot.GROUP')}</option>
                            <option value="WALK">{t('slot.WALK')}</option>
                          </Select>
                        </Field>
                        <Field label={t('admin.capacity')}>
                          <Input type="number" min={1} max={30} value={editForm.capacity} onChange={(e) => setEditForm((s) => s ? ({ ...s, capacity: Number(e.target.value) }) : s)} />
                        </Field>
                        <Field label={t('admin.startAt')}>
                          <Input type="datetime-local" value={editForm.startAt} onChange={(e) => setEditForm((s) => s ? ({ ...s, startAt: e.target.value }) : s)} />
                        </Field>
                        <Field label={t('admin.endAt')}>
                          <Input type="datetime-local" value={editForm.endAt} onChange={(e) => setEditForm((s) => s ? ({ ...s, endAt: e.target.value }) : s)} />
                        </Field>
                        <Field label={t('common.status')}>
                          <Select value={editForm.status} onChange={(e) => setEditForm((s) => s ? ({ ...s, status: e.target.value as Slot['status'] }) : s)}>
                            <option value="OPEN">{t('slot.OPEN')}</option>
                            <option value="CLOSED">{t('slot.CLOSED')}</option>
                          </Select>
                        </Field>
                      </div>
                      <div className="flex gap-2">
                        <Button onClick={() => updateSlot.mutate(slot.id)} disabled={updateSlot.isPending}>{t('action.save')}</Button>
                        <Button variant="ghost" onClick={() => { setEditingId(null); setEditForm(null); }}>{t('action.cancel')}</Button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <Card>
        <h2 className="mb-3 text-lg font-semibold">{t('admin.appointments')}</h2>
        {appointments.isLoading ? <Spinner label={t('common.loading')} /> : appointments.isError ? <ErrorText>{t('common.loadingError')}</ErrorText> : sortedAppointments.length === 0 ? <Empty>{t('admin.noAppointments')}</Empty> : (
          <div className="max-h-[55vh] space-y-3 overflow-y-auto pr-1">
            {sortedAppointments.map((a) => (
              <div key={a.id} className="rounded-2xl border border-border p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="font-medium">{formatDateTime(a.startAt, locale)}</div>
                    <div className="text-sm text-muted">
                      {t(`slot.${a.type}`)} · {t('admin.client')}: {clientName(a.clientId)}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <Badge tone={appointmentTone(a.status)}>{t(`appt.${a.status}`)}</Badge>
                      <Badge tone={paymentTone(a.paymentStatus)}>{t(`payment.${a.paymentStatus}`)}</Badge>
                    </div>
                  </div>
                  <div className="grid gap-2 sm:min-w-[260px]">
                    <label className="block">
                      <span className="label">{t('common.status')}</span>
                      <Select value={a.status} onChange={(e) => updateAppointment.mutate({ id: a.id, status: e.target.value as Appointment['status'] })}>
                        <option value="REQUESTED">{t('appt.REQUESTED')}</option>
                        <option value="CONFIRMED">{t('appt.CONFIRMED')}</option>
                        <option value="COMPLETED">{t('appt.COMPLETED')}</option>
                        <option value="CANCELLED">{t('appt.CANCELLED')}</option>
                        <option value="WITHDRAWN">{t('appt.WITHDRAWN')}</option>
                      </Select>
                    </label>
                    <label className="block">
                      <span className="label">{t('admin.payment')}</span>
                      <Select value={a.paymentStatus} onChange={(e) => updateAppointment.mutate({ id: a.id, paymentStatus: e.target.value as Appointment['paymentStatus'] })}>
                        <option value="UNPAID">{t('payment.UNPAID')}</option>
                        <option value="PAID">{t('payment.PAID')}</option>
                        <option value="CANCELLED">{t('payment.CANCELLED')}</option>
                      </Select>
                    </label>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
