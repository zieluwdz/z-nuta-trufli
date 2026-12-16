import { Hono } from 'hono';
import { asc, eq } from 'drizzle-orm';
import { createDb } from '../db';
import { users } from '../db/schema';
import type { AppEnv } from '../env';
import { requireAdmin, requireAuth } from '../middleware/auth';

export const adminUserRoutes = new Hono<AppEnv>();

adminUserRoutes.use('/*', requireAuth, requireAdmin);

adminUserRoutes.get('/clients', async (c) => {
  const clients = await createDb(c.env.DB)
    .select({ id: users.id, name: users.name, email: users.email, phone: users.phone })
    .from(users)
    .where(eq(users.role, 'CLIENT'))
    .orderBy(asc(users.name))
    .all();

  return c.json({ users: clients });
});
