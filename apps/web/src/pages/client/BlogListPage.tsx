import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { apiGet } from '../../lib/api';
import type { BlogPost } from '../../lib/types';
import { useI18n } from '../../lib/i18n-hook';
import { Card, Empty, PageHeader, Spinner } from '../../components/ui';
import { fileUrl, formatDate } from '../../lib/format';

export function BlogListPage() {
  const { t, locale } = useI18n();
  const posts = useQuery({ queryKey: ['blog'], queryFn: () => apiGet<{ posts: BlogPost[] }>('/blog') });
  return (
    <div className="space-y-4">
      <PageHeader title={t('blog.title')} />
      {posts.isLoading ? <Spinner label={t('common.loading')} /> : (posts.data?.posts.length ?? 0) === 0 ? <Card><Empty>{t('blog.empty')}</Empty></Card> : (
        <div className="grid gap-4 sm:grid-cols-2">
          {posts.data?.posts.map((post) => {
            const title = locale === 'en' ? post.titleEn || post.titlePl : post.titlePl;
            const body = locale === 'en' ? post.bodyEn || post.bodyPl : post.bodyPl;
            const cover = fileUrl(post.coverKey);
            return (
              <Link key={post.id} to={`/blog/${post.slug}`} className="card block overflow-hidden p-0 hover:bg-surface-muted">
                {cover ? <img src={cover} alt={title} className="h-44 w-full object-cover" loading="lazy" /> : null}
                <div className="p-5">
                  <div className="text-xs text-muted">{post.publishedAt ? formatDate(post.publishedAt, locale) : ''}</div>
                  <h2 className="mt-1 text-lg font-semibold">{title}</h2>
                  <p className="mt-2 line-clamp-3 text-sm text-muted">{body}</p>
                  <span className="mt-3 inline-block text-sm font-medium text-accent">{t('blog.readMore')}</span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
