import { Hono } from 'hono';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { createDb } from '../db';
import { integrationSettings } from '../db/schema';
import type { AppEnv } from '../env';
import { requireAdmin, requireAuth } from '../middleware/auth';
import { newId } from '../utils/crypto';

const metaSchema = z
  .object({
    enabled: z.boolean().optional(),
    pageId: z.string().max(200).nullable().optional(),
    instagramUserId: z.string().max(200).nullable().optional(),
    accessToken: z.string().min(1).max(2000).optional(),
  })
  .strict();

export const integrationRoutes = new Hono<AppEnv>();

integrationRoutes.use('/*', requireAuth, requireAdmin);

integrationRoutes.get('/', async (c) => {
  const [settings] = await createDb(c.env.DB)
    .select()
    .from(integrationSettings)
    .where(eq(integrationSettings.provider, 'META'))
    .limit(1);

  return c.json({
    meta: settings
      ? {
          enabled: settings.enabled,
          pageId: settings.pageId,
          instagramUserId: settings.instagramUserId,
          hasAccessToken: Boolean(settings.accessToken),
          tokenTail: settings.accessToken?.slice(-4) ?? null,
          updatedAt: settings.updatedAt,
        }
      : { enabled: false, pageId: null, instagramUserId: null, hasAccessToken: false, tokenTail: null },
  });
});

integrationRoutes.put('/meta', async (c) => {
  const parsed = metaSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() }, 400);

  const db = createDb(c.env.DB);
  const [existing] = await db
    .select()
    .from(integrationSettings)
    .where(eq(integrationSettings.provider, 'META'))
    .limit(1);

  const values = {
    id: existing?.id ?? newId(),
    provider: 'META' as const,
    enabled: parsed.data.enabled ?? existing?.enabled ?? false,
    pageId: parsed.data.pageId !== undefined ? parsed.data.pageId : (existing?.pageId ?? null),
    instagramUserId:
      parsed.data.instagramUserId !== undefined
        ? parsed.data.instagramUserId
        : (existing?.instagramUserId ?? null),
    accessToken: parsed.data.accessToken ?? existing?.accessToken ?? null,
    updatedByUserId: c.get('user').id,
    updatedAt: new Date(),
  };

  await db
    .insert(integrationSettings)
    .values(values)
    .onConflictDoUpdate({
      target: integrationSettings.provider,
      set: {
        enabled: values.enabled,
        pageId: values.pageId,
        instagramUserId: values.instagramUserId,
        accessToken: values.accessToken,
        updatedByUserId: values.updatedByUserId,
        updatedAt: values.updatedAt,
      },
    });

  return c.json({
    meta: {
      enabled: values.enabled,
      pageId: values.pageId,
      instagramUserId: values.instagramUserId,
      hasAccessToken: Boolean(values.accessToken),
      tokenTail: values.accessToken?.slice(-4) ?? null,
      updatedAt: values.updatedAt,
    },
  });
});
