import { Hono } from 'hono';
import { eq, gte, inArray, lte, and, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { createDb } from '../db';
import { appointments, availabilitySlots } from '../db/schema';
import type { AppEnv } from '../env';
import { requireAdmin, requireAuth } from '../middleware/auth';
import { newId } from '../utils/crypto';

const isoDate = z.string().datetime();

const slotBase = z.object({
  type: z.enum(['INDIVIDUAL', 'GROUP', 'WALK']).default('INDIVIDUAL'),
  startAt: isoDate,
  endAt: isoDate,
  capacity: z.number().int().min(1).max(30).default(1),
  status: z.enum(['OPEN', 'CLOSED']).default('OPEN'),
});

const createSchema = slotBase.refine((value) => new Date(value.endAt) > new Date(value.startAt), {
  message: 'endAt must be after startAt',
});

const updateSchema = slotBase.partial().refine(
  (value) => !value.startAt || !value.endAt || new Date(value.endAt) > new Date(value.startAt),
  { message: 'endAt must be after startAt' },
);

export const slotRoutes = new Hono<AppEnv>();

slotRoutes.get('/', requireAuth, async (c) => {
  const from = c.req.query('from');
  const to = c.req.query('to');
  const conditions: SQL[] = [];
  if (from && isoDate.safeParse(from).success) conditions.push(gte(availabilitySlots.startAt, new Date(from)));
  if (to && isoDate.safeParse(to).success) conditions.push(lte(availabilitySlots.endAt, new Date(to)));
  if (c.get('user').role !== 'ADMIN') conditions.push(eq(availabilitySlots.status, 'OPEN'));

  const db = createDb(c.env.DB);
  const rows = conditions.length
    ? await db.select().from(availabilitySlots).where(and(...conditions)).all()
    : await db.select().from(availabilitySlots).all();

  const user = c.get('user');
  const slotIds = rows.map((slot) => slot.id);
  const related = slotIds.length
    ? await db
        .select({
          id: appointments.id,
          slotId: appointments.slotId,
          clientId: appointments.clientId,
          status: appointments.status,
        })
        .from(appointments)
        .where(inArray(appointments.slotId, slotIds))
        .all()
    : [];

  const slots = rows.map((slot) => {
    const slotAppointments = related.filter((a) => a.slotId === slot.id);
    const bookedCount = slotAppointments.filter((a) => a.status !== 'CANCELLED' && a.status !== 'WITHDRAWN' && a.status !== 'REJECTED').length;
    return {
      ...slot,
      bookedCount,
      available: Math.max(0, slot.capacity - bookedCount),
      mineStatus: user.role === 'CLIENT'
        ? (slotAppointments.find((a) => a.clientId === user.id && a.status !== 'CANCELLED' && a.status !== 'WITHDRAWN' && a.status !== 'REJECTED')?.status
            ?? slotAppointments.find((a) => a.clientId === user.id)?.status
            ?? null)
        : null,
      ...(user.role === 'ADMIN'
        ? { participants: slotAppointments.map((a) => ({ clientId: a.clientId, status: a.status })) }
        : {}),
    };
  });

  return c.json({ slots });
});

slotRoutes.post('/', requireAuth, requireAdmin, async (c) => {
  const parsed = createSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() }, 400);

  const id = newId();
  await createDb(c.env.DB).insert(availabilitySlots).values({
    id,
    adminId: c.get('user').id,
    type: parsed.data.type,
    startAt: new Date(parsed.data.startAt),
    endAt: new Date(parsed.data.endAt),
    capacity: parsed.data.capacity,
    status: parsed.data.status,
  });

  const [slot] = await createDb(c.env.DB)
    .select()
    .from(availabilitySlots)
    .where(eq(availabilitySlots.id, id))
    .limit(1);
  return c.json({ slot }, 201);
});

slotRoutes.patch('/:id', requireAuth, requireAdmin, async (c) => {
  const parsed = updateSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() }, 400);

  const db = createDb(c.env.DB);
  const [existing] = await db
    .select()
    .from(availabilitySlots)
    .where(eq(availabilitySlots.id, c.req.param('id')))
    .limit(1);
  if (!existing) return c.json({ error: 'NOT_FOUND' }, 404);

  const set: Partial<typeof availabilitySlots.$inferInsert> = { updatedAt: new Date() };
  if (parsed.data.type !== undefined) set.type = parsed.data.type;
  if (parsed.data.startAt !== undefined) set.startAt = new Date(parsed.data.startAt);
  if (parsed.data.endAt !== undefined) set.endAt = new Date(parsed.data.endAt);
  if (parsed.data.capacity !== undefined) set.capacity = parsed.data.capacity;
  if (parsed.data.status !== undefined) set.status = parsed.data.status;
  if (new Date(parsed.data.endAt ?? existing.endAt) <= new Date(parsed.data.startAt ?? existing.startAt)) {
    return c.json({ error: 'INVALID_RANGE' }, 400);
  }

  await db.update(availabilitySlots).set(set).where(eq(availabilitySlots.id, existing.id));
  const [updated] = await db.select().from(availabilitySlots).where(eq(availabilitySlots.id, existing.id)).limit(1);
  return c.json({ slot: updated });
});

slotRoutes.delete('/:id', requireAuth, requireAdmin, async (c) => {
  const db = createDb(c.env.DB);
  const [slot] = await db
    .select({ id: availabilitySlots.id })
    .from(availabilitySlots)
    .where(eq(availabilitySlots.id, c.req.param('id')))
    .limit(1);
  if (!slot) return c.json({ error: 'NOT_FOUND' }, 404);
  await db.delete(availabilitySlots).where(eq(availabilitySlots.id, slot.id));
  return c.json({ ok: true });
});
