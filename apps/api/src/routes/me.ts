import { Hono } from 'hono';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { createDb } from '../db';
import { users } from '../db/schema';
import type { AppEnv } from '../env';
import { requireAuth } from '../middleware/auth';
import { publicUser } from '../utils/user';

const updateSchema = z
  .object({
    name: z.string().min(1).max(120).optional(),
    phone: z.string().max(50).nullable().optional(),
    avatarKey: z.string().max(512).nullable().optional(),
  })
  .strict();

export const meRoutes = new Hono<AppEnv>();

meRoutes.get('/', requireAuth, (c) => c.json({ user: publicUser(c.get('user')) }));

meRoutes.patch('/', requireAuth, async (c) => {
  const parsed = updateSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() }, 400);

  const set: Partial<typeof users.$inferInsert> = { updatedAt: new Date() };
  if (parsed.data.name !== undefined) set.name = parsed.data.name.trim();
  if (parsed.data.phone !== undefined) set.phone = parsed.data.phone?.trim() ?? null;
  if (parsed.data.avatarKey !== undefined) set.avatarKey = parsed.data.avatarKey;

  const db = createDb(c.env.DB);
  await db.update(users).set(set).where(eq(users.id, c.get('user').id));
  const [updated] = await db.select().from(users).where(eq(users.id, c.get('user').id)).limit(1);
  if (!updated) return c.json({ error: 'INTERNAL_ERROR' }, 500);

  return c.json({ user: publicUser(updated) });
});
