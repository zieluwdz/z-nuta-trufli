import { Hono } from 'hono';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { createDb } from '../db';
import { appointments, consultationNotes, noteTasks } from '../db/schema';
import type { AppEnv } from '../env';
import { requireAdmin, requireAuth } from '../middleware/auth';
import { getDogForUser } from '../services/access';
import { newId } from '../utils/crypto';

const createNoteSchema = z.object({
  dogId: z.string().uuid().optional(),
  summary: z.string().max(5000).default(''),
  recommendations: z.string().max(5000).default(''),
  visibleToClient: z.boolean().default(true),
  tasks: z.array(z.string().min(1).max(300)).max(30).default([]),
});

const updateNoteSchema = z
  .object({
    summary: z.string().max(5000).optional(),
    recommendations: z.string().max(5000).optional(),
    visibleToClient: z.boolean().optional(),
  })
  .strict();

const addTaskSchema = z.object({ description: z.string().min(1).max(300) });

const toggleTaskSchema = z.object({ isDone: z.boolean().optional() }).strict();

export const noteRoutes = new Hono<AppEnv>();

noteRoutes.get('/dogs/:id/notes', requireAuth, async (c) => {
  const user = c.get('user');
  const dog = await getDogForUser(c.env.DB, user, c.req.param('id'));
  if (!dog) return c.json({ error: 'NOT_FOUND' }, 404);

  const db = createDb(c.env.DB);
  const condition =
    user.role === 'ADMIN'
      ? eq(consultationNotes.dogId, dog.id)
      : and(eq(consultationNotes.dogId, dog.id), eq(consultationNotes.visibleToClient, true));
  const notes = await db.select().from(consultationNotes).where(condition).all();

  const noteIds = notes.map((note) => note.id);
  const allTasks = noteIds.length
    ? (await Promise.all(noteIds.map((id) => db.select().from(noteTasks).where(eq(noteTasks.noteId, id)).all()))).flat()
    : [];

  return c.json({ notes: notes.map((note) => ({ ...note, tasks: allTasks.filter((task) => task.noteId === note.id) })) });
});

noteRoutes.post('/admin/appointments/:id/notes', requireAuth, requireAdmin, async (c) => {
  const parsed = createNoteSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() }, 400);

  const db = createDb(c.env.DB);
  const [appointment] = await db
    .select()
    .from(appointments)
    .where(eq(appointments.id, c.req.param('id')))
    .limit(1);
  if (!appointment) return c.json({ error: 'APPOINTMENT_NOT_FOUND' }, 404);

  const dogId = appointment.dogId ?? parsed.data.dogId ?? null;
  if (!dogId) return c.json({ error: 'DOG_REQUIRED' }, 400);

  const id = newId();
  await db.insert(consultationNotes).values({
    id,
    appointmentId: appointment.id,
    dogId,
    adminId: c.get('user').id,
    summary: parsed.data.summary,
    recommendations: parsed.data.recommendations,
    visibleToClient: parsed.data.visibleToClient,
  });

  for (const description of parsed.data.tasks) {
    await db.insert(noteTasks).values({ id: newId(), noteId: id, description });
  }

  const [note] = await db.select().from(consultationNotes).where(eq(consultationNotes.id, id)).limit(1);
  const tasks = await db.select().from(noteTasks).where(eq(noteTasks.noteId, id)).all();
  return c.json({ note: { ...note, tasks } }, 201);
});

noteRoutes.patch('/admin/notes/:id', requireAuth, requireAdmin, async (c) => {
  const parsed = updateNoteSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() }, 400);

  const db = createDb(c.env.DB);
  const [note] = await db
    .select()
    .from(consultationNotes)
    .where(eq(consultationNotes.id, c.req.param('id')))
    .limit(1);
  if (!note) return c.json({ error: 'NOT_FOUND' }, 404);

  const set: Partial<typeof consultationNotes.$inferInsert> = { updatedAt: new Date() };
  if (parsed.data.summary !== undefined) set.summary = parsed.data.summary;
  if (parsed.data.recommendations !== undefined) set.recommendations = parsed.data.recommendations;
  if (parsed.data.visibleToClient !== undefined) set.visibleToClient = parsed.data.visibleToClient;

  await db.update(consultationNotes).set(set).where(eq(consultationNotes.id, note.id));
  const [updated] = await db.select().from(consultationNotes).where(eq(consultationNotes.id, note.id)).limit(1);
  return c.json({ note: updated });
});

noteRoutes.post('/admin/notes/:id/tasks', requireAuth, requireAdmin, async (c) => {
  const parsed = addTaskSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() }, 400);

  const db = createDb(c.env.DB);
  const [note] = await db
    .select({ id: consultationNotes.id })
    .from(consultationNotes)
    .where(eq(consultationNotes.id, c.req.param('id')))
    .limit(1);
  if (!note) return c.json({ error: 'NOT_FOUND' }, 404);

  const id = newId();
  await db.insert(noteTasks).values({ id, noteId: note.id, description: parsed.data.description });
  const [task] = await db.select().from(noteTasks).where(eq(noteTasks.id, id)).limit(1);
  return c.json({ task }, 201);
});

noteRoutes.patch('/tasks/:id', requireAuth, async (c) => {
  const parsed = toggleTaskSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() }, 400);

  const db = createDb(c.env.DB);
  const [task] = await db.select().from(noteTasks).where(eq(noteTasks.id, c.req.param('id'))).limit(1);
  if (!task) return c.json({ error: 'NOT_FOUND' }, 404);

  const [note] = await db
    .select()
    .from(consultationNotes)
    .where(eq(consultationNotes.id, task.noteId))
    .limit(1);
  if (!note) return c.json({ error: 'NOT_FOUND' }, 404);

  const user = c.get('user');
  if (note.dogId) {
    const dog = await getDogForUser(c.env.DB, user, note.dogId);
    if (!dog) return c.json({ error: 'FORBIDDEN' }, 403);
  } else if (user.role !== 'ADMIN') {
    return c.json({ error: 'FORBIDDEN' }, 403);
  }

  const isDone = parsed.data.isDone ?? !task.isDone;
  await db
    .update(noteTasks)
    .set({
      isDone,
      doneAt: isDone ? new Date() : null,
      doneByUserId: isDone ? user.id : null,
    })
    .where(eq(noteTasks.id, task.id));

  const [updated] = await db.select().from(noteTasks).where(eq(noteTasks.id, task.id)).limit(1);
  return c.json({ task: updated });
});
