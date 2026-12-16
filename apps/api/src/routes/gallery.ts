import { Hono } from 'hono';
import { eq } from 'drizzle-orm';
import { createDb } from '../db';
import { progressMedia } from '../db/schema';
import type { AppEnv } from '../env';
import { requireAuth } from '../middleware/auth';
import { getDogForUser } from '../services/access';
import { newId } from '../utils/crypto';

const MAX_FILE_BYTES = 8 * 1024 * 1024;
const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export const galleryRoutes = new Hono<AppEnv>();

galleryRoutes.get('/dogs/:id/media', requireAuth, async (c) => {
  const dog = await getDogForUser(c.env.DB, c.get('user'), c.req.param('id'));
  if (!dog) return c.json({ error: 'NOT_FOUND' }, 404);

  const media = await createDb(c.env.DB)
    .select()
    .from(progressMedia)
    .where(eq(progressMedia.dogId, dog.id))
    .all();
  return c.json({
    media: media.map((item) => ({ ...item, url: `/api/files/${item.storageKey}` })),
  });
});

galleryRoutes.post('/dogs/:id/media', requireAuth, async (c) => {
  const dog = await getDogForUser(c.env.DB, c.get('user'), c.req.param('id'));
  if (!dog) return c.json({ error: 'NOT_FOUND' }, 404);

  const form = await c.req.formData();
  const file = form.get('file');
  const captionValue = form.get('caption');
  if (!file || typeof file === 'string' || !ALLOWED_TYPES.has(file.type)) {
    return c.json({ error: 'INVALID_FILE' }, 400);
  }
  if (file.size > MAX_FILE_BYTES) return c.json({ error: 'FILE_TOO_LARGE' }, 413);

  const originalName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-60) || 'image';
  const key = `gallery/${dog.id}/${newId()}-${originalName}`;
  await c.env.FILES.put(key, await file.arrayBuffer(), { metadata: { contentType: file.type } });

  const id = newId();
  await createDb(c.env.DB).insert(progressMedia).values({
    id,
    dogId: dog.id,
    uploadedByUserId: c.get('user').id,
    storageKey: key,
    mimeType: file.type,
    caption: typeof captionValue === 'string' ? captionValue.slice(0, 500) : null,
  });

  const [item] = await createDb(c.env.DB).select().from(progressMedia).where(eq(progressMedia.id, id)).limit(1);
  return c.json({ media: { ...item, url: `/api/files/${item?.storageKey ?? key}` } }, 201);
});

galleryRoutes.delete('/media/:id', requireAuth, async (c) => {
  const user = c.get('user');
  const db = createDb(c.env.DB);
  const [item] = await db.select().from(progressMedia).where(eq(progressMedia.id, c.req.param('id'))).limit(1);
  if (!item) return c.json({ error: 'NOT_FOUND' }, 404);
  if (user.role !== 'ADMIN' && item.uploadedByUserId !== user.id) {
    return c.json({ error: 'FORBIDDEN' }, 403);
  }

  await c.env.FILES.delete(item.storageKey);
  await db.delete(progressMedia).where(eq(progressMedia.id, item.id));
  return c.json({ ok: true });
});

galleryRoutes.get('/files/*', async (c) => {
  const key = c.req.path.slice('/api/files/'.length);
  const object = await c.env.FILES.getWithMetadata<{ contentType?: string }>(key, 'arrayBuffer');
  if (!object.value) return c.json({ error: 'NOT_FOUND' }, 404);
  return new Response(object.value, {
    headers: {
      'Content-Type': object.metadata?.contentType ?? 'application/octet-stream',
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  });
});

galleryRoutes.delete('/files/*', requireAuth, async (c) => {
  const key = c.req.path.slice('/api/files/'.length);
  const user = c.get('user');
  const ownsKey = key.startsWith(`avatars/${user.id}/`) || key.startsWith(`blog/${user.id}/`);
  if (!ownsKey && user.role !== 'ADMIN') return c.json({ error: 'FORBIDDEN' }, 403);

  await c.env.FILES.delete(key);
  return c.json({ ok: true });
});
