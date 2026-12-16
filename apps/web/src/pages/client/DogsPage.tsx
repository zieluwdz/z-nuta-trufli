import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { apiGet, apiPost } from '../../lib/api';
import type { Dog } from '../../lib/types';
import { useI18n } from '../../lib/i18n-hook';
import { Button, Card, Empty, ErrorText, Field, Input, PageHeader, Spinner, Textarea } from '../../components/ui';
import { cleanWeightInput, formatWeightKg, normalizeWeightInput, parseWeightKg } from '../../lib/weight';

export function DogsPage() {
  const { t } = useI18n();
  const qc = useQueryClient();
  const dogs = useQuery({ queryKey: ['dogs'], queryFn: () => apiGet<{ dogs: Dog[] }>('/dogs') });
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: '', breed: '', birthDate: '', weightKg: '', behaviorIssues: '' });
  const [weightError, setWeightError] = useState<string | null>(null);
  const create = useMutation({
    mutationFn: () => {
      const weightKg = form.weightKg.trim() === '' ? undefined : parseWeightKg(form.weightKg);
      if (form.weightKg.trim() !== '' && weightKg === null) throw new Error('INVALID_WEIGHT');
      return apiPost<{ dog: Dog }>('/dogs', {
        name: form.name,
        breed: form.breed || undefined,
        birthDate: form.birthDate || undefined,
        weightKg,
        behaviorIssues: form.behaviorIssues || undefined,
      });
    },
    onSuccess: async () => {
      setForm({ name: '', breed: '', birthDate: '', weightKg: '', behaviorIssues: '' });
      setWeightError(null);
      setOpen(false);
      await qc.invalidateQueries({ queryKey: ['dogs'] });
    },
  });

  return (
    <div className="space-y-4">
      <PageHeader title={t('dogs.title')} action={<Button onClick={() => setOpen((v) => !v)}><Plus size={18} />{t('dogs.add')}</Button>} />
      {open ? (
        <Card>
          <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); create.mutate(); }}>
            <Field label={t('dogs.name')}><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></Field>
            <Field label={t('dogs.breed')}><Input value={form.breed} onChange={(e) => setForm({ ...form, breed: e.target.value })} /></Field>
            <Field label={t('dogs.birthDate')}><Input type="date" value={form.birthDate} onChange={(e) => setForm({ ...form, birthDate: e.target.value })} /></Field>
            <Field label={t('dogs.weight')} hint={t('dogs.weightHint')}>
              <Input
                type="text"
                inputMode="decimal"
                autoComplete="off"
                value={form.weightKg}
                onChange={(e) => {
                  setWeightError(null);
                  setForm({ ...form, weightKg: cleanWeightInput(e.target.value) });
                }}
                onBlur={(e) => {
                  const normalized = normalizeWeightInput(e.target.value);
                  setWeightError(e.target.value.trim() !== '' && normalized === null ? t('dogs.weightInvalid') : null);
                  if (normalized !== null) setForm({ ...form, weightKg: normalized });
                }}
              />
              {weightError ? <ErrorText>{weightError}</ErrorText> : null}
            </Field>
            <div className="sm:col-span-2"><Field label={t('dogs.issues')}><Textarea value={form.behaviorIssues} onChange={(e) => setForm({ ...form, behaviorIssues: e.target.value })} /></Field></div>
            <div className="sm:col-span-2 flex gap-2">
              <Button type="submit" disabled={create.isPending}>{create.isPending ? t('common.loading') : t('action.save')}</Button>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>{t('action.cancel')}</Button>
            </div>
          </form>
        </Card>
      ) : null}

      {dogs.isLoading ? <Spinner label={t('common.loading')} /> : (dogs.data?.dogs.length ?? 0) === 0 ? <Card><Empty>{t('dogs.empty')}</Empty></Card> : (
        <div className="grid gap-4 sm:grid-cols-2">
          {dogs.data?.dogs.map((dog) => (
            <Link key={dog.id} to={`/dogs/${dog.id}`} className="card block hover:bg-surface-muted">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-lg font-semibold">{dog.name}</div>
                  <div className="text-sm text-muted">{dog.breed || t('common.none')}</div>
                </div>
                <span className="text-sm text-muted">{dog.weightKg !== null ? `${formatWeightKg(dog.weightKg)} kg` : ''}</span>
              </div>
              {dog.behaviorIssues ? <p className="mt-3 line-clamp-2 text-sm text-muted">{dog.behaviorIssues}</p> : null}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
