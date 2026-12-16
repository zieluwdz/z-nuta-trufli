import { Hono } from 'hono';
import { asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { createDb } from '../db';
import {
  appointments,
  consultationNotes,
  dogs,
  noteTasks,
  pushSubscriptions,
  users,
} from '../db/schema';
import type { AppEnv } from '../env';
import { requireAdmin, requireAuth } from '../middleware/auth';
import { hashPassword } from '../utils/crypto';
import { passwordSchema } from '../utils/password';

export const adminUserRoutes = new Hono<AppEnv>();

adminUserRoutes.use('/*', requireAuth, requireAdmin);

const updateUserSchema = z
  .object({
    action: z.enum(['reset-password', 'deactivate', 'activate', 'delete']),
    password: passwordSchema.optional(),
  })
  .strict();

adminUserRoutes.get('/clients', async (c) => {
  const clients = await createDb(c.env.DB)
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      phone: users.phone,
      isActive: users.isActive,
    })
    .from(users)
    .where(eq(users.role, 'CLIENT'))
    .orderBy(asc(users.name))
    .all();

  return c.json({ users: clients });
});

adminUserRoutes.put('/users/:id', async (c) => {
  const parsed = updateUserSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() }, 400);

  const db = createDb(c.env.DB);
  const userId = c.req.param('id');
  const [target] = await db.select({ id: users.id, role: users.role }).from(users).where(eq(users.id, userId)).limit(1);
  if (!target) return c.json({ error: 'USER_NOT_FOUND' }, 404);
  if (target.role !== 'CLIENT' || (userId === c.get('user').id && parsed.data.action !== 'reset-password')) {
    return c.json({ error: 'FORBIDDEN' }, 403);
  }

  switch (parsed.data.action) {
    case 'deactivate':
      await db.update(users).set({ isActive: false, updatedAt: new Date() }).where(eq(users.id, userId));
      return c.json({ ok: true });
    case 'activate':
      await db.update(users).set({ isActive: true, updatedAt: new Date() }).where(eq(users.id, userId));
      return c.json({ ok: true });
    case 'reset-password': {
      if (!parsed.data.password) return c.json({ error: 'PASSWORD_REQUIRED' }, 400);
      await db
        .update(users)
        .set({
          passwordHash: await hashPassword(parsed.data.password),
          mustChangePassword: true,
          updatedAt: new Date(),
        })
        .where(eq(users.id, userId));
      return c.json({ ok: true });
    }
    case 'delete': {
      // FK client_id ma NO ACTION — najpierw usuwamy dane zależne, wszystko w jednej transakcji D1.
      const [clientAppointments, clientDogs] = await Promise.all([
        db.select({ id: appointments.id }).from(appointments).where(eq(appointments.clientId, userId)).all(),
        db.select({ id: dogs.id }).from(dogs).where(eq(dogs.ownerId, userId)).all(),
      ]);
      const appointmentIds = clientAppointments.map((row) => row.id);
      const dogIds = clientDogs.map((row) => row.id);

      const noteRows: string[] = [];
      for (const id of appointmentIds) {
        const rows = await db.select({ id: consultationNotes.id }).from(consultationNotes).where(eq(consultationNotes.appointmentId, id)).all();
        noteRows.push(...rows.map((row) => row.id));
      }
      for (const id of dogIds) {
        const rows = await db.select({ id: consultationNotes.id }).from(consultationNotes).where(eq(consultationNotes.dogId, id)).all();
        noteRows.push(...rows.map((row) => row.id));
      }
      const noteIds = [...new Set(noteRows)];

      await db.batch([
        db.delete(pushSubscriptions).where(eq(pushSubscriptions.userId, userId)),
        ...noteIds.map((id) => db.delete(noteTasks).where(eq(noteTasks.noteId, id))),
        ...noteIds.map((id) => db.delete(consultationNotes).where(eq(consultationNotes.id, id))),
        ...appointmentIds.map((id) => db.delete(appointments).where(eq(appointments.id, id))),
        ...dogIds.map((id) => db.delete(dogs).where(eq(dogs.id, id))),
        db.delete(users).where(eq(users.id, userId)),
      ]);
      return c.json({ ok: true });
    }
  }
});
