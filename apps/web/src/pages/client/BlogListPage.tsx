import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { LogIn } from 'lucide-react';
import { apiGet } from '../../lib/api';
import type { BlogPost } from '../../lib/types';
import { useAuth } from '../../lib/auth';
import { useI18n } from '../../lib/i18n-hook';
import { Button, Card, Empty, ErrorText, PageHeader, Spinner } from '../../components/ui';
import { fileUrl, formatDate } from '../../lib/format';

export function BlogListPage() {
  const { t, locale } = useI18n();
  const { user } = useAuth();
  const posts = useQuery({ queryKey: ['blog'], queryFn: () => apiGet<{ posts: BlogPost[] }>('/blog') });
  return (
    <div className="space-y-4">
      <PageHeader
        title={t('blog.title')}
        action={!user ? (
          <Link to="/login" className="btn-primary !min-h-10 !px-4">
            <LogIn size={18} /> {t('action.login')}
          </Link>
        ) : undefined}
      />
      {posts.isLoading ? <Spinner label={t('common.loading')} /> : posts.isError ? (
        <Card>
          <ErrorText>{t('common.loadingError')}</ErrorText>
          <Button type="button" variant="ghost" className="mt-3" onClick={() => void posts.refetch()}>{t('action.refresh')}</Button>
        </Card>
      ) : (posts.data?.posts.length ?? 0) === 0 ? <Card><Empty>{t('blog.empty')}</Empty></Card> : (
        <div className="grid gap-4 sm:grid-cols-2">
          {posts.data?.posts.map((post) => {
            const cover = fileUrl(post.coverImageKey);
            return (
              <Link key={post.id} to={`/blog/${post.slug}`} className="card block overflow-hidden p-0 hover:bg-surface-muted">
                {cover ? <img src={cover} alt={post.title} className="h-44 w-full object-cover" loading="lazy" /> : null}
                <div className="p-5">
                  <div className="text-xs text-muted">{post.publishedAt ? formatDate(post.publishedAt, locale) : ''}</div>
                  <h2 className="mt-1 text-lg font-semibold">{post.title}</h2>
                  <p className="mt-2 line-clamp-3 text-sm text-muted">{post.excerpt || post.content}</p>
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
