import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { apiGet } from '../../lib/api';
import type { BlogPost } from '../../lib/types';
import { useI18n } from '../../lib/i18n-hook';
import { Card, ErrorText, Spinner } from '../../components/ui';
import { fileUrl, formatDate } from '../../lib/format';

export function BlogPostPage() {
  const { slug = '' } = useParams();
  const { t, locale } = useI18n();
  const post = useQuery({ queryKey: ['blog', slug], queryFn: () => apiGet<{ post: BlogPost }>(`/blog/${slug}`), enabled: !!slug });
  if (post.isLoading) return <Spinner label={t('common.loading')} />;
  if (post.isError || !post.data) return <ErrorText>{t('common.error')}</ErrorText>;
  const p = post.data.post;
  const title = locale === 'en' ? p.titleEn || p.titlePl : p.titlePl;
  const body = locale === 'en' ? p.bodyEn || p.bodyPl : p.bodyPl;
  const cover = fileUrl(p.coverKey);
  return (
    <div className="space-y-4">
      <Link to="/blog" className="inline-flex items-center gap-2 text-sm text-muted hover:text-text"><ArrowLeft size={16} />{t('action.back')}</Link>
      <Card className="overflow-hidden p-0">
        {cover ? <img src={cover} alt={title} className="max-h-96 w-full object-cover" /> : null}
        <div className="p-5 sm:p-6">
          <div className="text-sm text-muted">{p.publishedAt ? formatDate(p.publishedAt, locale) : ''}</div>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">{title}</h1>
          <div className="mt-5 whitespace-pre-wrap leading-7 text-text">{body}</div>
        </div>
      </Card>
    </div>
  );
}
