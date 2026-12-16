import { Hono } from 'hono';
import { and, count, eq, gte, lte, notInArray, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { createDb } from '../db';
import { appointments, availabilitySlots, users } from '../db/schema';
import type { AppEnv } from '../env';
import { requireAdmin, requireAuth } from '../middleware/auth';
import { getDogForUser } from '../services/access';
import { newId } from '../utils/crypto';

const isoDate = z.string().datetime();

const bookSchema = z.object({
  slotId: z.string().uuid(),
  dogId: z.string().uuid().optional(),
});

const adminCreateSchema = z
  .object({
    clientId: z.string().uuid(),
    dogId: z.string().uuid().optional(),
    adminId: z.string().uuid().optional(),
    type: z.enum(['INDIVIDUAL', 'GROUP', 'WALK']).default('INDIVIDUAL'),
    startAt: isoDate,
    endAt: isoDate,
    status: z.enum(['REQUESTED', 'CONFIRMED', 'COMPLETED', 'CANCELLED', 'WITHDRAWN']).default('CONFIRMED'),
    paymentStatus: z.enum(['PAID', 'UNPAID', 'CANCELLED']).default('UNPAID'),
  })
  .refine((value) => new Date(value.endAt) > new Date(value.startAt), {
    message: 'endAt must be after startAt',
  });

const adminUpdateSchema = z
  .object({
    dogId: z.string().uuid().nullable().optional(),
    adminId: z.string().uuid().nullable().optional(),
    status: z.enum(['REQUESTED', 'CONFIRMED', 'COMPLETED', 'CANCELLED', 'WITHDRAWN']).optional(),
    paymentStatus: z.enum(['PAID', 'UNPAID', 'CANCELLED']).optional(),
  })
  .strict();

export const appointmentRoutes = new Hono<AppEnv>();
export const adminAppointmentRoutes = new Hono<AppEnv>();

appointmentRoutes.use('/*', requireAuth);
adminAppointmentRoutes.use('/*', requireAuth, requireAdmin);

appointmentRoutes.get('/', async (c) => {
  const from = c.req.query('from');
  const to = c.req.query('to');
  const conditions: SQL[] = [eq(appointments.clientId, c.get('user').id)];
  if (from && isoDate.safeParse(from).success) conditions.push(gte(appointments.startAt, new Date(from)));
  if (to && isoDate.safeParse(to).success) conditions.push(lte(appointments.endAt, new Date(to)));

  const rows = await createDb(c.env.DB)
    .select()
    .from(appointments)
    .where(and(...conditions))
    .all();
  return c.json({ appointments: rows });
});

appointmentRoutes.get('/:id', async (c) => {
  const [appointment] = await createDb(c.env.DB)
    .select()
    .from(appointments)
    .where(and(eq(appointments.id, c.req.param('id')), eq(appointments.clientId, c.get('user').id)))
    .limit(1);
  if (!appointment) return c.json({ error: 'NOT_FOUND' }, 404);
  return c.json({ appointment });
});

appointmentRoutes.post('/', async (c) => {
  const parsed = bookSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() }, 400);

  const user = c.get('user');
  if (user.role !== 'CLIENT') return c.json({ error: 'FORBIDDEN' }, 403);
  const db = createDb(c.env.DB);

  const [slot] = await db
    .select()
    .from(availabilitySlots)
    .where(eq(availabilitySlots.id, parsed.data.slotId))
    .limit(1);
  if (!slot || slot.status !== 'OPEN') {
    return c.json({ error: 'SLOT_UNAVAILABLE' }, 409);
  }

  const [bookedResult] = await db
    .select({ value: count() })
    .from(appointments)
    .where(and(eq(appointments.slotId, slot.id), notInArray(appointments.status, ['CANCELLED', 'WITHDRAWN'])));
  if ((bookedResult?.value ?? 0) >= slot.capacity) return c.json({ error: 'SLOT_FULL' }, 409);

  const duplicate = await db
    .select({ id: appointments.id })
    .from(appointments)
    .where(
      and(
        eq(appointments.slotId, slot.id),
        eq(appointments.clientId, user.id),
        notInArray(appointments.status, ['CANCELLED', 'WITHDRAWN']),
      ),
    )
    .limit(1);
  if (duplicate.length > 0) return c.json({ error: 'ALREADY_BOOKED' }, 409);

  let dogId: string | null = null;
  if (parsed.data.dogId) {
    const dog = await getDogForUser(c.env.DB, user, parsed.data.dogId);
    if (!dog) return c.json({ error: 'DOG_NOT_FOUND' }, 404);
    dogId = dog.id;
  }

  const id = newId();
  await db.insert(appointments).values({
    id,
    slotId: slot.id,
    clientId: user.id,
    dogId,
    adminId: slot.adminId,
    type: slot.type,
    startAt: slot.startAt,
    endAt: slot.endAt,
    status: 'REQUESTED',
    paymentStatus: 'UNPAID',
  });

  const [appointment] = await db.select().from(appointments).where(eq(appointments.id, id)).limit(1);
  return c.json({ appointment }, 201);
});

appointmentRoutes.patch('/:id/cancel', async (c) => {
  const db = createDb(c.env.DB);
  const [appointment] = await db
    .select()
    .from(appointments)
    .where(and(eq(appointments.id, c.req.param('id')), eq(appointments.clientId, c.get('user').id)))
    .limit(1);
  if (!appointment) return c.json({ error: 'NOT_FOUND' }, 404);
  if (
    appointment.status !== 'REQUESTED' &&
    appointment.status !== 'CONFIRMED'
  ) {
    return c.json({ error: 'NOT_WITHDRAWABLE' }, 409);
  }

  await db
    .update(appointments)
    .set({ status: 'CANCELLED', updatedAt: new Date() })
    .where(eq(appointments.id, appointment.id));
  return c.json({ ok: true });
});

appointmentRoutes.patch('/:id/withdraw', async (c) => {
  const db = createDb(c.env.DB);
  const [appointment] = await db
    .select()
    .from(appointments)
    .where(and(eq(appointments.id, c.req.param('id')), eq(appointments.clientId, c.get('user').id)))
    .limit(1);
  if (!appointment) return c.json({ error: 'NOT_FOUND' }, 404);
  if (
    appointment.status !== 'REQUESTED' &&
    appointment.status !== 'CONFIRMED'
  ) {
    return c.json({ error: 'NOT_WITHDRAWABLE' }, 409);
  }

  await db
    .update(appointments)
    .set({ status: 'WITHDRAWN', updatedAt: new Date() })
    .where(eq(appointments.id, appointment.id));
  return c.json({ ok: true });
});

adminAppointmentRoutes.get('/', async (c) => {
  const from = c.req.query('from');
  const to = c.req.query('to');
  const conditions: SQL[] = [];
  if (from && isoDate.safeParse(from).success) conditions.push(gte(appointments.startAt, new Date(from)));
  if (to && isoDate.safeParse(to).success) conditions.push(lte(appointments.endAt, new Date(to)));

  const db = createDb(c.env.DB);
  const rows = conditions.length
    ? await db.select().from(appointments).where(and(...conditions)).all()
    : await db.select().from(appointments).all();
  return c.json({ appointments: rows });
});

adminAppointmentRoutes.post('/', async (c) => {
  const parsed = adminCreateSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() }, 400);

  const db = createDb(c.env.DB);
  const [client] = await db.select({ id: users.id }).from(users).where(eq(users.id, parsed.data.clientId)).limit(1);
  if (!client) return c.json({ error: 'CLIENT_NOT_FOUND' }, 404);

  const id = newId();
  await db.insert(appointments).values({
    id,
    slotId: null,
    clientId: parsed.data.clientId,
    dogId: parsed.data.dogId ?? null,
    adminId: parsed.data.adminId ?? c.get('user').id,
    type: parsed.data.type,
    startAt: new Date(parsed.data.startAt),
    endAt: new Date(parsed.data.endAt),
    status: parsed.data.status,
    paymentStatus: parsed.data.paymentStatus,
  });

  const [appointment] = await db.select().from(appointments).where(eq(appointments.id, id)).limit(1);
  return c.json({ appointment }, 201);
});

adminAppointmentRoutes.patch('/:id', async (c) => {
  const parsed = adminUpdateSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() }, 400);

  const db = createDb(c.env.DB);
  const [appointment] = await db
    .select()
    .from(appointments)
    .where(eq(appointments.id, c.req.param('id')))
    .limit(1);
  if (!appointment) return c.json({ error: 'NOT_FOUND' }, 404);

  const set: Partial<typeof appointments.$inferInsert> = { updatedAt: new Date() };
  if (parsed.data.dogId !== undefined) set.dogId = parsed.data.dogId;
  if (parsed.data.adminId !== undefined) set.adminId = parsed.data.adminId;
  if (parsed.data.status !== undefined) set.status = parsed.data.status;
  if (parsed.data.paymentStatus !== undefined) set.paymentStatus = parsed.data.paymentStatus;

  await db.update(appointments).set(set).where(eq(appointments.id, appointment.id));
  const [updated] = await db.select().from(appointments).where(eq(appointments.id, appointment.id)).limit(1);
  return c.json({ appointment: updated });
});
