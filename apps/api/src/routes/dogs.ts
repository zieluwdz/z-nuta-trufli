import { Hono } from 'hono';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { createDb } from '../db';
import { dogs, surveys, users } from '../db/schema';
import type { AppEnv } from '../env';
import { requireAuth } from '../middleware/auth';
import { getDogForUser } from '../services/access';
import { newId } from '../utils/crypto';

const weightKgSchema = z
  .number()
  .positive()
  .max(200)
  .refine((value) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-6, {
    error: 'Weight must have at most 2 decimal places',
  });

const dogCreateSchema = z.object({
  ownerId: z.string().uuid().optional(),
  name: z.string().min(1).max(100),
  breed: z.string().max(100).nullable().optional(),
  birthDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
  weightKg: weightKgSchema.nullable().optional(),
  avatarKey: z.string().max(512).nullable().optional(),
  behaviorIssues: z.string().max(2000).nullable().optional(),
  tags: z.array(z.string().max(50)).max(20).optional(),
});

const surveySchema = z.object({
  answers: z.record(z.string(), z.unknown()),
  completed: z.boolean().optional(),
});

export const dogRoutes = new Hono<AppEnv>();

dogRoutes.use('/*', requireAuth);

dogRoutes.get('/', async (c) => {
  const db = createDb(c.env.DB);
  const user = c.get('user');
  const rows =
    user.role === 'ADMIN'
      ? await db.select().from(dogs).all()
      : await db.select().from(dogs).where(eq(dogs.ownerId, user.id)).all();
  return c.json({ dogs: rows });
});

dogRoutes.post('/', async (c) => {
  const parsed = dogCreateSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() }, 400);

  const user = c.get('user');
  const ownerId = user.role === 'ADMIN' && parsed.data.ownerId ? parsed.data.ownerId : user.id;
  const db = createDb(c.env.DB);
  const [owner] = await db.select({ id: users.id }).from(users).where(eq(users.id, ownerId)).limit(1);
  if (!owner) return c.json({ error: 'OWNER_NOT_FOUND' }, 404);

  const id = newId();
  await db.insert(dogs).values({
    id,
    ownerId,
    name: parsed.data.name.trim(),
    breed: parsed.data.breed?.trim() ?? null,
    birthDate: parsed.data.birthDate ?? null,
    weightKg: parsed.data.weightKg ?? null,
    avatarKey: parsed.data.avatarKey ?? null,
    behaviorIssues: parsed.data.behaviorIssues?.trim() ?? null,
    tagsJson: JSON.stringify(parsed.data.tags ?? []),
  });

  const [dog] = await db.select().from(dogs).where(eq(dogs.id, id)).limit(1);
  return c.json({ dog }, 201);
});

dogRoutes.get('/:id', async (c) => {
  const dog = await getDogForUser(c.env.DB, c.get('user'), c.req.param('id'));
  if (!dog) return c.json({ error: 'NOT_FOUND' }, 404);
  return c.json({ dog });
});

dogRoutes.patch('/:id', async (c) => {
  const dog = await getDogForUser(c.env.DB, c.get('user'), c.req.param('id'));
  if (!dog) return c.json({ error: 'NOT_FOUND' }, 404);

  const parsed = dogCreateSchema.partial().safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() }, 400);

  const set: Partial<typeof dogs.$inferInsert> = { updatedAt: new Date() };
  if (parsed.data.name !== undefined) set.name = parsed.data.name.trim();
  if (parsed.data.breed !== undefined) set.breed = parsed.data.breed?.trim() ?? null;
  if (parsed.data.birthDate !== undefined) set.birthDate = parsed.data.birthDate;
  if (parsed.data.weightKg !== undefined) set.weightKg = parsed.data.weightKg;
  if (parsed.data.avatarKey !== undefined) set.avatarKey = parsed.data.avatarKey;
  if (parsed.data.behaviorIssues !== undefined) set.behaviorIssues = parsed.data.behaviorIssues?.trim() ?? null;
  if (parsed.data.tags !== undefined) set.tagsJson = JSON.stringify(parsed.data.tags);
  if (parsed.data.ownerId !== undefined && c.get('user').role === 'ADMIN') set.ownerId = parsed.data.ownerId;

  const db = createDb(c.env.DB);
  await db.update(dogs).set(set).where(eq(dogs.id, dog.id));
  const [updated] = await db.select().from(dogs).where(eq(dogs.id, dog.id)).limit(1);
  return c.json({ dog: updated });
});

dogRoutes.get('/:id/survey', async (c) => {
  const dog = await getDogForUser(c.env.DB, c.get('user'), c.req.param('id'));
  if (!dog) return c.json({ error: 'NOT_FOUND' }, 404);

  const [survey] = await createDb(c.env.DB)
    .select()
    .from(surveys)
    .where(eq(surveys.dogId, dog.id))
    .limit(1);

  return c.json({
    survey: survey
      ? {
          answers: JSON.parse(survey.answersJson) as Record<string, unknown>,
          completedAt: survey.completedAt,
        }
      : null,
  });
});

dogRoutes.put('/:id/survey', async (c) => {
  const dog = await getDogForUser(c.env.DB, c.get('user'), c.req.param('id'));
  if (!dog) return c.json({ error: 'NOT_FOUND' }, 404);

  const parsed = surveySchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() }, 400);

  const db = createDb(c.env.DB);
  const [existing] = await db.select().from(surveys).where(eq(surveys.dogId, dog.id)).limit(1);
  const completedAt = parsed.data.completed ? new Date() : (existing?.completedAt ?? null);

  await db
    .insert(surveys)
    .values({
      id: existing?.id ?? newId(),
      dogId: dog.id,
      ownerId: dog.ownerId,
      answersJson: JSON.stringify(parsed.data.answers),
      completedAt,
    })
    .onConflictDoUpdate({
      target: surveys.dogId,
      set: {
        answersJson: JSON.stringify(parsed.data.answers),
        completedAt,
        updatedAt: new Date(),
      },
    });

  return c.json({ ok: true });
});
