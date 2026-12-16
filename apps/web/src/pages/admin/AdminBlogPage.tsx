import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiDelete, apiGet, apiPatch, apiPost, apiRequest } from '../../lib/api';
import type { BlogPost } from '../../lib/types';
import { useI18n } from '../../lib/i18n-hook';
import { Badge, Button, Card, Empty, ErrorText, Field, Input, PageHeader, Spinner, Textarea } from '../../components/ui';
import { fileUrl, formatDate } from '../../lib/format';

type FormState = {
  title: string;
  excerpt: string;
  content: string;
  coverImageKey: string;
};

const emptyForm = (): FormState => ({ title: '', excerpt: '', content: '', coverImageKey: '' });

function formFromPost(post: BlogPost): FormState {
  return {
    title: post.title,
    excerpt: post.excerpt ?? '',
    content: post.content,
    coverImageKey: post.coverImageKey ?? '',
  };
}

export function AdminBlogPage() {
  const { t, locale } = useI18n();
  const qc = useQueryClient();
  const posts = useQuery({ queryKey: ['admin-blog'], queryFn: () => apiGet<{ posts: BlogPost[] }>('/admin/blog') });

  const [mode, setMode] = useState<'idle' | 'create' | 'edit'>('idle');
  const [editing, setEditing] = useState<BlogPost | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm());
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [socialNote, setSocialNote] = useState<string | null>(null);

  const invalidate = async () => {
    await qc.invalidateQueries({ queryKey: ['admin-blog'] });
    await qc.invalidateQueries({ queryKey: ['blog'] });
  };

  const uploadCover = useMutation({
    mutationFn: async (file: File) => {
      const fd = new FormData();
      fd.append('file', file);
      return apiRequest<{ key: string }>('POST', '/uploads', fd);
    },
    onSuccess: (data) => {
      setForm((s) => ({ ...s, coverImageKey: data.key }));
      setFeedback(t('common.saved'));
      setError(null);
    },
    onError: () => { setError(t('error.generic')); setFeedback(null); },
  });

  const createPost = useMutation({
    mutationFn: () => apiPost<{ post: BlogPost }>('/admin/blog', {
      title: form.title.trim(),
      excerpt: form.excerpt.trim() || null,
      content: form.content,
      coverImageKey: form.coverImageKey || null,
    }),
    onSuccess: async () => {
      setFeedback(t('admin.blogSaved'));
      setError(null);
      setMode('idle');
      setForm(emptyForm());
      await invalidate();
    },
    onError: () => { setError(t('error.generic')); setFeedback(null); },
  });

  const updatePost = useMutation({
    mutationFn: () => {
      if (!editing) throw new Error('no editing');
      return apiPatch<{ post: BlogPost }>(`/admin/blog/${editing.id}`, {
        title: form.title.trim(),
        excerpt: form.excerpt.trim() || null,
        content: form.content,
        coverImageKey: form.coverImageKey || null,
      });
    },
    onSuccess: async () => {
      setFeedback(t('admin.blogSaved'));
      setError(null);
      setMode('idle');
      setEditing(null);
      setForm(emptyForm());
      await invalidate();
    },
    onError: () => { setError(t('error.generic')); setFeedback(null); },
  });

  const publishPost = useMutation({
    mutationFn: (id: string) => apiPost<{ post: BlogPost; social: { attempted: boolean; error?: string; fbPostId?: string; igPostId?: string } }>(`/admin/blog/${id}/publish`, {}),
    onSuccess: async (data) => {
      setFeedback(t('admin.blogPublished'));
      if (data.social?.attempted) {
        const ok = !data.social.error;
        setSocialNote(ok ? t('admin.socialOk') : `${t('admin.socialSkipped')}${data.social.error ? `: ${data.social.error}` : ''}`);
      } else {
        setSocialNote(null);
      }
      setError(null);
      await invalidate();
    },
    onError: () => { setError(t('error.generic')); setFeedback(null); },
  });

  const deletePost = useMutation({
    mutationFn: (id: string) => apiDelete(`/admin/blog/${id}`),
    onSuccess: async () => {
      setFeedback(t('admin.blogDeleted'));
      setError(null);
      if (editing) { setEditing(null); setMode('idle'); setForm(emptyForm()); }
      await invalidate();
    },
    onError: () => { setError(t('error.generic')); setFeedback(null); },
  });

  const list = useMemo(() => posts.data?.posts ?? [], [posts.data]);

  function openCreate() {
    setMode('create');
    setEditing(null);
    setForm(emptyForm());
    setFeedback(null);
    setError(null);
    setSocialNote(null);
  }

  function openEdit(post: BlogPost) {
    setMode('edit');
    setEditing(post);
    setForm(formFromPost(post));
    setFeedback(null);
    setError(null);
    setSocialNote(null);
  }

  function closeForm() {
    setMode('idle');
    setEditing(null);
    setForm(emptyForm());
  }

  const saving = createPost.isPending || updatePost.isPending;

  return (
    <div className="space-y-4">
      <PageHeader title={t('admin.blog')} action={<Button onClick={openCreate}>{t('admin.blogCreate')}</Button>} />

      {feedback ? <p className="text-sm text-success">{feedback}</p> : null}
      {socialNote ? <p className="text-sm text-muted">{t('admin.socialStatus')}: {socialNote}</p> : null}
      {error ? <p className="text-sm text-danger">{error}</p> : null}

      {mode !== 'idle' ? (
        <Card>
          <h2 className="mb-4 text-lg font-semibold">{mode === 'create' ? t('admin.blogCreate') : t('admin.blogEdit')}</h2>
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); setFeedback(null); setSocialNote(null); mode === 'create' ? createPost.mutate() : updatePost.mutate(); }}>
            <Field label={t('admin.titlePl')}>
              <Input value={form.title} onChange={(e) => setForm((s) => ({ ...s, title: e.target.value }))} required maxLength={200} />
            </Field>
            <Field label={t('admin.excerpt')}>
              <Textarea value={form.excerpt} onChange={(e) => setForm((s) => ({ ...s, excerpt: e.target.value }))} maxLength={500} rows={2} />
            </Field>
            <Field label={t('admin.content')}>
              <Textarea value={form.content} onChange={(e) => setForm((s) => ({ ...s, content: e.target.value }))} required rows={10} />
            </Field>
            <div className="space-y-2">
              <span className="label">{t('admin.cover')}</span>
              {form.coverImageKey ? (
                <div className="flex items-start gap-3">
                  <img src={fileUrl(form.coverImageKey) ?? ''} alt="" className="h-24 w-32 rounded-xl border border-border object-cover" />
                  <Button type="button" variant="ghost" onClick={() => setForm((s) => ({ ...s, coverImageKey: '' }))}>{t('action.delete')}</Button>
                </div>
              ) : null}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="block w-full text-sm text-muted file:mr-3 file:rounded-full file:border-0 file:bg-accent-soft file:px-3 file:py-2 file:text-sm file:font-medium file:text-accent"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) uploadCover.mutate(f);
                  e.currentTarget.value = '';
                }}
                disabled={uploadCover.isPending}
              />
              {uploadCover.isPending ? <p className="text-xs text-muted">{t('common.loading')}</p> : null}
            </div>

            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={saving || !form.title.trim() || !form.content.trim()}>{t('action.save')}</Button>
              <Button type="button" variant="ghost" onClick={closeForm}>{t('action.cancel')}</Button>
            </div>
          </form>
        </Card>
      ) : null}

      <Card>
        {posts.isLoading ? <Spinner label={t('common.loading')} /> : posts.isError ? <ErrorText>{t('common.loadingError')}</ErrorText> : list.length === 0 ? <Empty>{t('admin.blogEmpty')}</Empty> : (
          <div className="space-y-3">
            {list.map((post) => (
              <div key={post.id} className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-border p-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold">{post.title}</h3>
                    <Badge tone={post.status === 'PUBLISHED' ? 'success' : 'muted'}>
                      {post.status === 'PUBLISHED' ? t('admin.published') : t('admin.draft')}
                    </Badge>
                  </div>
                  <div className="mt-1 text-sm text-muted">
                    /{post.slug}
                    {post.publishedAt ? ` · ${formatDate(post.publishedAt, locale)}` : ` · ${formatDate(post.createdAt, locale)}`}
                  </div>
                  {post.excerpt ? <p className="mt-2 line-clamp-2 text-sm text-muted">{post.excerpt}</p> : null}
                  {post.socialError ? <p className="mt-2 text-xs text-danger">{t('admin.socialStatus')}: {post.socialError}</p> : null}
                  {post.fbPostId || post.igPostId ? <p className="mt-1 text-xs text-muted">FB: {post.fbPostId ?? '—'} · IG: {post.igPostId ?? '—'}</p> : null}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button variant="ghost" onClick={() => openEdit(post)}>{t('action.edit')}</Button>
                  {post.status !== 'PUBLISHED' ? (
                    <Button onClick={() => publishPost.mutate(post.id)} disabled={publishPost.isPending}>{t('admin.publish')}</Button>
                  ) : null}
                  <Button variant="danger" onClick={() => { if (confirm(t('admin.blogDeleteConfirm'))) deletePost.mutate(post.id); }} disabled={deletePost.isPending}>
                    {t('action.delete')}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
