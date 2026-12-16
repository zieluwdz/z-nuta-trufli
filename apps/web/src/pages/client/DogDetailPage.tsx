import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Circle, Trash2, Upload } from 'lucide-react';
import { apiDelete, apiGet, apiPatch, apiPost, apiPut, apiRequest } from '../../lib/api';
import type { Dog, DogMedia, Note, SurveyResponse } from '../../lib/types';
import { useI18n } from '../../lib/i18n-hook';
import { Button, Card, Empty, ErrorText, Field, Input, PageHeader, Spinner, Textarea } from '../../components/ui';
import { formatDateTime } from '../../lib/format';
import { cleanWeightInput, formatWeightKg, normalizeWeightInput, parseWeightKg } from '../../lib/weight';

const surveyKeys = ['q1', 'q2', 'q3', 'q4', 'q5'] as const;

export function DogDetailPage() {
  const { id = '' } = useParams();
  const { t, locale } = useI18n();
  const qc = useQueryClient();
  const dog = useQuery({ queryKey: ['dog', id], queryFn: () => apiGet<{ dog: Dog }>(`/dogs/${id}`), enabled: !!id });
  const survey = useQuery({ queryKey: ['survey', id], queryFn: () => apiGet<SurveyResponse>(`/dogs/${id}/survey`), enabled: !!id });
  const notes = useQuery({ queryKey: ['notes', id], queryFn: () => apiGet<{ notes: Note[] }>(`/dogs/${id}/notes`), enabled: !!id });
  const media = useQuery({ queryKey: ['media', id], queryFn: () => apiGet<{ media: DogMedia[] }>(`/dogs/${id}/media`), enabled: !!id });

  const [edit, setEdit] = useState({ name: '', breed: '', birthDate: '', weightKg: '', behaviorIssues: '' });
  const [weightError, setWeightError] = useState<string | null>(null);
  useEffect(() => {
    const d = dog.data?.dog;
    if (!d) return;
    setEdit({ name: d.name, breed: d.breed ?? '', birthDate: d.birthDate ?? '', weightKg: formatWeightKg(d.weightKg), behaviorIssues: d.behaviorIssues ?? '' });
  }, [dog.data]);

  const [answers, setAnswers] = useState<Record<string, string>>({});
  useEffect(() => {
    setAnswers(survey.data?.survey?.answers ?? {});
  }, [survey.data]);

  const saveDog = useMutation({
    mutationFn: () => {
      const weightKg = edit.weightKg.trim() === '' ? null : parseWeightKg(edit.weightKg);
      if (edit.weightKg.trim() !== '' && weightKg === null) throw new Error('INVALID_WEIGHT');
      return apiPatch<{ dog: Dog }>(`/dogs/${id}`, {
        name: edit.name,
        breed: edit.breed || null,
        birthDate: edit.birthDate || null,
        weightKg,
        behaviorIssues: edit.behaviorIssues || null,
      });
    },
    onSuccess: async () => {
      setWeightError(null);
      await qc.invalidateQueries({ queryKey: ['dog', id] });
      await qc.invalidateQueries({ queryKey: ['dogs'] });
    },
  });

  const saveSurvey = useMutation({
    mutationFn: () => apiPut<{ ok: boolean }>(`/dogs/${id}/survey`, { answers, completed: true }),
    onSuccess: async () => { await qc.invalidateQueries({ queryKey: ['survey', id] }); },
  });

  const toggleTask = useMutation({
    mutationFn: (input: { taskId: string; isDone: boolean }) => apiPatch<{ task: unknown }>(`/tasks/${input.taskId}`, { isDone: input.isDone }),
    onSuccess: async () => { await qc.invalidateQueries({ queryKey: ['notes', id] }); },
  });

  const [file, setFile] = useState<File | null>(null);
  const [caption, setCaption] = useState('');
  const upload = useMutation({
    mutationFn: async () => {
      if (!file) throw new Error('file');
      const fd = new FormData();
      fd.append('file', file);
      if (caption) fd.append('caption', caption);
      return apiRequest<{ media: DogMedia }>('POST', `/dogs/${id}/media`, fd);
    },
    onSuccess: async () => { setFile(null); setCaption(''); await qc.invalidateQueries({ queryKey: ['media', id] }); },
  });

  const deleteMedia = useMutation({
    mutationFn: (mediaId: string) => apiDelete<{ ok: boolean }>(`/media/${mediaId}`),
    onSuccess: async () => { await qc.invalidateQueries({ queryKey: ['media', id] }); },
  });

  if (dog.isLoading) return <Spinner label={t('common.loading')} />;
  if (dog.isError || !dog.data) return <ErrorText>{t('common.error')}</ErrorText>;
  const d = dog.data.dog;

  return (
    <div className="space-y-4">
      <Link to="/dogs" className="inline-flex items-center gap-2 text-sm text-muted hover:text-text"><ArrowLeft size={16} />{t('action.back')}</Link>
      <PageHeader title={d.name} {...(d.breed ? { subtitle: d.breed } : {})} />

      <Card>
        <h2 className="mb-3 text-lg font-semibold">{t('common.details')}</h2>
        <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); saveDog.mutate(); }}>
          <Field label={t('dogs.name')}><Input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} required /></Field>
          <Field label={t('dogs.breed')}><Input value={edit.breed} onChange={(e) => setEdit({ ...edit, breed: e.target.value })} /></Field>
          <Field label={t('dogs.birthDate')}><Input type="date" value={edit.birthDate} onChange={(e) => setEdit({ ...edit, birthDate: e.target.value })} /></Field>
          <Field label={t('dogs.weight')} hint={t('dogs.weightHint')}>
            <Input
              type="text"
              inputMode="decimal"
              autoComplete="off"
              value={edit.weightKg}
              onChange={(e) => {
                setWeightError(null);
                setEdit({ ...edit, weightKg: cleanWeightInput(e.target.value) });
              }}
              onBlur={(e) => {
                const normalized = normalizeWeightInput(e.target.value);
                setWeightError(e.target.value.trim() !== '' && normalized === null ? t('dogs.weightInvalid') : null);
                if (normalized !== null) setEdit({ ...edit, weightKg: normalized });
              }}
            />
            {weightError ? <ErrorText>{weightError}</ErrorText> : null}
          </Field>
          <div className="sm:col-span-2"><Field label={t('dogs.issues')}><Textarea value={edit.behaviorIssues} onChange={(e) => setEdit({ ...edit, behaviorIssues: e.target.value })} /></Field></div>
          <div className="sm:col-span-2"><Button type="submit" disabled={saveDog.isPending}>{saveDog.isPending ? t('common.loading') : t('action.save')}</Button></div>
        </form>
      </Card>

      <Card>
        <h2 className="mb-3 text-lg font-semibold">{t('dogs.survey')}</h2>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); saveSurvey.mutate(); }}>
          {surveyKeys.map((k) => (
            <Field key={k} label={t(`survey.${k}`)}>
              <Textarea value={answers[k] ?? ''} onChange={(e) => setAnswers((a) => ({ ...a, [k]: e.target.value }))} />
            </Field>
          ))}
          <div className="flex items-center gap-3">
            <Button type="submit" disabled={saveSurvey.isPending}>{saveSurvey.isPending ? t('common.loading') : t('action.save')}</Button>
            {saveSurvey.isSuccess ? <span className="text-sm text-success">{t('dogs.surveySaved')}</span> : null}
          </div>
        </form>
      </Card>

      <Card>
        <h2 className="mb-3 text-lg font-semibold">{t('dogs.notes')}</h2>
        {notes.isLoading ? <Spinner label={t('common.loading')} /> : (notes.data?.notes.length ?? 0) === 0 ? <Empty>{t('dashboard.noNotes')}</Empty> : (
          <div className="space-y-4">
            {notes.data?.notes.map((note) => (
              <div key={note.id} className="rounded-xl border p-4">
                <div className="mb-2 flex items-center justify-between gap-2 text-sm text-muted">
                  <span>{formatDateTime(note.createdAt, locale)}</span>
                  {note.visibleToClient ? <span>{t('admin.visibleToClient')}</span> : null}
                </div>
                {note.summary ? <p className="font-medium">{note.summary}</p> : null}
                {note.recommendations ? <p className="mt-2 whitespace-pre-wrap text-sm text-muted">{note.recommendations}</p> : null}
                {note.tasks.length > 0 ? (
                  <ul className="mt-3 space-y-2">
                    {note.tasks.map((task) => (
                      <li key={task.id}>
                        <button type="button" className="flex items-start gap-2 text-left text-sm" onClick={() => toggleTask.mutate({ taskId: task.id, isDone: !task.isDone })}>
                          {task.isDone ? <CheckCircle2 size={18} className="mt-0.5 text-success" /> : <Circle size={18} className="mt-0.5 text-muted" />}
                          <span className={task.isDone ? 'text-muted line-through' : ''}>{task.description}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card>
        <h2 className="mb-3 text-lg font-semibold">{t('dogs.gallery')}</h2>
        <form className="mb-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end" onSubmit={(e) => { e.preventDefault(); if (file) upload.mutate(); }}>
          <Field label={t('dogs.uploadPhoto')}><Input type="file" accept="image/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></Field>
          <Field label={t('dogs.caption')}><Input value={caption} onChange={(e) => setCaption(e.target.value)} /></Field>
          <Button type="submit" disabled={!file || upload.isPending}><Upload size={18} />{upload.isPending ? t('common.loading') : t('action.upload')}</Button>
        </form>
        {media.isLoading ? <Spinner label={t('common.loading')} /> : (media.data?.media.length ?? 0) === 0 ? <Empty>{t('common.empty')}</Empty> : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {media.data?.media.map((m) => (
              <figure key={m.id} className="overflow-hidden rounded-xl border bg-surface-muted">
                <img src={m.url} alt={m.caption ?? d.name} className="aspect-square w-full object-cover" loading="lazy" />
                <figcaption className="flex items-center justify-between gap-2 p-2">
                  <span className="truncate text-xs text-muted">{m.caption ?? ''}</span>
                  <button type="button" className="text-muted hover:text-danger" aria-label={t('action.delete')} onClick={() => deleteMedia.mutate(m.id)}><Trash2 size={16} /></button>
                </figcaption>
              </figure>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
