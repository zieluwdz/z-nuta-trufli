import { Hono } from 'hono';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { createDb } from '../db';
import { pushSubscriptions } from '../db/schema';
import type { AppEnv } from '../env';
import { requireAuth } from '../middleware/auth';
import { newId } from '../utils/crypto';

const subscribeSchema = z.object({
  endpoint: z.string().url(),
  keys: z.object({
    p256dh: z.string().min(1).max(512),
    auth: z.string().min(1).max(512),
  }),
});

export const pushRoutes = new Hono<AppEnv>();

pushRoutes.get('/vapid-public-key', (c) => {
  return c.json({ publicKey: c.env.VAPID_PUBLIC_KEY ?? null });
});

pushRoutes.post('/subscribe', requireAuth, async (c) => {
  const parsed = subscribeSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() }, 400);

  const user = c.get('user');
  const db = createDb(c.env.DB);
  const [existing] = await db
    .select({ id: pushSubscriptions.id })
    .from(pushSubscriptions)
    .where(eq(pushSubscriptions.endpoint, parsed.data.endpoint))
    .limit(1);

  await db
    .insert(pushSubscriptions)
    .values({
      id: existing?.id ?? newId(),
      userId: user.id,
      endpoint: parsed.data.endpoint,
      p256dh: parsed.data.keys.p256dh,
      auth: parsed.data.keys.auth,
      userAgent: c.req.header('user-agent') ?? null,
      lastSeenAt: new Date(),
    })
    .onConflictDoUpdate({
      target: pushSubscriptions.endpoint,
      set: {
        userId: user.id,
        p256dh: parsed.data.keys.p256dh,
        auth: parsed.data.keys.auth,
        userAgent: c.req.header('user-agent') ?? null,
        lastSeenAt: new Date(),
      },
    });

  return c.json({ ok: true });
});

pushRoutes.delete('/subscribe', requireAuth, async (c) => {
  const parsed = z.object({ endpoint: z.string().url() }).safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'VALIDATION_ERROR' }, 400);

  await createDb(c.env.DB)
    .delete(pushSubscriptions)
    .where(
      and(
        eq(pushSubscriptions.endpoint, parsed.data.endpoint),
        eq(pushSubscriptions.userId, c.get('user').id),
      ),
    );

  return c.json({ ok: true });
});
