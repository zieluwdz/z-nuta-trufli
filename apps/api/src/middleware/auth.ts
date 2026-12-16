import type { MiddlewareHandler } from 'hono';
import { getCookie } from 'hono/cookie';
import { eq } from 'drizzle-orm';
import { createDb } from '../db';
import { users } from '../db/schema';
import type { AppEnv } from '../env';
import { isLocalRequest, sessionCookieName, verifySessionToken } from '../utils/jwt';

function tokenFromRequest(c: Parameters<MiddlewareHandler<AppEnv>>[0]): string | null {
  const cookie = getCookie(c, sessionCookieName);
  if (cookie) return cookie;
  const header = c.req.header('Authorization');
  if (header?.toLowerCase().startsWith('bearer ')) return header.slice(7).trim();
  return null;
}

export const requireAuth: MiddlewareHandler<AppEnv> = async (c, next) => {
  const token = tokenFromRequest(c);
  if (!token) return c.json({ error: 'UNAUTHORIZED' }, 401);

  const userId = await verifySessionToken(c.env, token, isLocalRequest(c.req.url));
  if (!userId) return c.json({ error: 'UNAUTHORIZED' }, 401);

  const [user] = await createDb(c.env.DB)
    .select()
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (!user || !user.isActive) return c.json({ error: 'UNAUTHORIZED' }, 401);

  c.set('user', user);
  await next();
};

export const requireAdmin: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (c.get('user').role !== 'ADMIN') return c.json({ error: 'FORBIDDEN' }, 403);
  await next();
};

export async function currentUser(db: D1Database, userId: string) {
  const [user] = await createDb(db)
    .select()
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  return user ?? null;
}
