import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../env';
import { requireAuth } from '../middleware/auth';
import { newId } from '../utils/crypto';

const MAX_FILE_BYTES = 8 * 1024 * 1024;
const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

const querySchema = z.object({ folder: z.enum(['avatars', 'blog']).default('avatars') });

export const uploadRoutes = new Hono<AppEnv>();

uploadRoutes.post('/', requireAuth, async (c) => {
  const parsed = querySchema.safeParse({ folder: c.req.query('folder') ?? 'avatars' });
  if (!parsed.success) return c.json({ error: 'VALIDATION_ERROR' }, 400);

  const form = await c.req.formData();
  const file = form.get('file');
  if (!file || typeof file === 'string' || !ALLOWED_TYPES.has(file.type)) {
    return c.json({ error: 'INVALID_FILE' }, 400);
  }
  if (file.size > MAX_FILE_BYTES) return c.json({ error: 'FILE_TOO_LARGE' }, 413);

  const name = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-60) || 'image';
  const key = `${parsed.data.folder}/${c.get('user').id}/${newId()}-${name}`;
  await c.env.FILES.put(key, await file.arrayBuffer(), { metadata: { contentType: file.type } });

  return c.json({ key, url: `/api/files/${key}` }, 201);
});
