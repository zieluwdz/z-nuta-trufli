import { eq } from 'drizzle-orm';
import { createDb } from '../db';
import { integrationSettings, type BlogPost } from '../db/schema';
import type { Env } from '../env';

export interface MetaPublishResult {
  attempted: boolean;
  fbPostId?: string;
  igPostId?: string;
  error?: string;
}

function imageUrl(origin: string, key: string | null): string | null {
  if (!key) return null;
  return `${origin}/api/files/${key}`;
}

export async function publishPostToMeta(
  env: Env,
  origin: string,
  post: BlogPost,
): Promise<MetaPublishResult> {
  const db = createDb(env.DB);
  const [settings] = await db
    .select()
    .from(integrationSettings)
    .where(eq(integrationSettings.provider, 'META'))
    .limit(1);

  const token = settings?.accessToken ?? env.META_ACCESS_TOKEN;
  if (!settings?.enabled || !token) return { attempted: false };

  const version = env.META_GRAPH_VERSION ?? 'v21.0';
  const pageId = settings.pageId ?? env.META_PAGE_ID;
  const igUserId = settings.instagramUserId ?? env.META_IG_USER_ID;
  const cover = imageUrl(origin, post.coverImageKey);
  const errors: string[] = [];
  let fbPostId: string | undefined;
  let igPostId: string | undefined;

  if (pageId) {
    try {
      const url = new URL(`https://graph.facebook.com/${version}/${pageId}/photos`);
      url.searchParams.set('message', `${post.title}\n\n${post.excerpt ?? post.content.slice(0, 300)}`);
      if (cover) url.searchParams.set('url', cover);
      url.searchParams.set('access_token', token);
      const response = await fetch(url, { method: 'POST' });
      const data = (await response.json()) as { id?: string; error?: { message?: string } };
      if (!response.ok || !data.id) throw new Error(data.error?.message ?? `HTTP ${response.status}`);
      fbPostId = data.id;
    } catch (error) {
      errors.push(`FB: ${error instanceof Error ? error.message : 'unknown error'}`);
    }
  }

  if (igUserId && cover) {
    try {
      const mediaResponse = await fetch(`https://graph.facebook.com/${version}/${igUserId}/media`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          image_url: cover,
          caption: `${post.title}\n\n${post.excerpt ?? post.content.slice(0, 300)}`,
          access_token: token,
        }),
      });
      const media = (await mediaResponse.json()) as { id?: string; error?: { message?: string } };
      if (!mediaResponse.ok || !media.id) throw new Error(media.error?.message ?? `HTTP ${mediaResponse.status}`);

      const publishResponse = await fetch(`https://graph.facebook.com/${version}/${igUserId}/media_publish`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ creation_id: media.id, access_token: token }),
      });
      const published = (await publishResponse.json()) as { id?: string; error?: { message?: string } };
      if (!publishResponse.ok || !published.id) {
        throw new Error(published.error?.message ?? `HTTP ${publishResponse.status}`);
      }
      igPostId = published.id;
    } catch (error) {
      errors.push(`IG: ${error instanceof Error ? error.message : 'unknown error'}`);
    }
  }

  const result: MetaPublishResult = { attempted: true };
  if (fbPostId) result.fbPostId = fbPostId;
  if (igPostId) result.igPostId = igPostId;
  if (errors.length) result.error = errors.join(' | ');
  return result;
}
