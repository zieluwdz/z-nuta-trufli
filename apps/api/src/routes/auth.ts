import { Hono } from 'hono';
import { deleteCookie, setCookie } from 'hono/cookie';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { createDb } from '../db';
import { users } from '../db/schema';
import type { AppEnv } from '../env';
import { requireAuth } from '../middleware/auth';
import { hashPassword, newId, verifyPassword } from '../utils/crypto';
import { isLocalRequest, issueSessionToken, sessionCookieName, sessionMaxAge } from '../utils/jwt';
import { passwordSchema } from '../utils/password';
import { publicUser } from '../utils/user';

const loginSchema = z.object({
  email: z.string().email().min(1),
  password: z.string().min(1),
});

const registerSchema = z.object({
  email: z.string().email(),
  password: passwordSchema,
  name: z.string().min(1),
  phone: z.string().max(50).optional(),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: passwordSchema,
});

export const authRoutes = new Hono<AppEnv>();

authRoutes.post('/login', async (c) => {
  const parsed = loginSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() }, 400);

  const email = parsed.data.email.trim().toLowerCase();
  const db = createDb(c.env.DB);
  const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (!user || !user.isActive || !(await verifyPassword(parsed.data.password, user.passwordHash))) {
    return c.json({ error: 'INVALID_CREDENTIALS' }, 401);
  }

  const token = await issueSessionToken(c.env, user.id, isLocalRequest(c.req.url));
  setCookie(c, sessionCookieName, token, {
    httpOnly: true,
    secure: new URL(c.req.url).protocol === 'https:',
    sameSite: 'lax',
    path: '/',
    maxAge: sessionMaxAge,
  });

  return c.json({ user: publicUser(user) });
});

authRoutes.post('/register', async (c) => {
  const parsed = registerSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() }, 400);

  const email = parsed.data.email.trim().toLowerCase();
  const db = createDb(c.env.DB);
  const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  if (existing.length > 0) return c.json({ error: 'EMAIL_TAKEN' }, 409);

  const id = newId();
  await db.insert(users).values({
    id,
    email,
    passwordHash: await hashPassword(parsed.data.password),
    role: 'CLIENT',
    name: parsed.data.name.trim(),
    phone: parsed.data.phone?.trim() ?? null,
    mustChangePassword: false,
  });

  const [user] = await db.select().from(users).where(eq(users.id, id)).limit(1);
  if (!user) return c.json({ error: 'INTERNAL_ERROR' }, 500);

  const token = await issueSessionToken(c.env, user.id, isLocalRequest(c.req.url));
  setCookie(c, sessionCookieName, token, {
    httpOnly: true,
    secure: new URL(c.req.url).protocol === 'https:',
    sameSite: 'lax',
    path: '/',
    maxAge: sessionMaxAge,
  });

  return c.json({ user: publicUser(user) }, 201);
});

authRoutes.post('/logout', (c) => {
  deleteCookie(c, sessionCookieName, { path: '/' });
  return c.json({ ok: true });
});

authRoutes.get('/me', requireAuth, (c) => c.json({ user: publicUser(c.get('user')) }));

authRoutes.post('/change-password', requireAuth, async (c) => {
  const parsed = changePasswordSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() }, 400);

  const user = c.get('user');
  if (!(await verifyPassword(parsed.data.currentPassword, user.passwordHash))) {
    return c.json({ error: 'INVALID_PASSWORD' }, 401);
  }

  const db = createDb(c.env.DB);
  await db
    .update(users)
    .set({
      passwordHash: await hashPassword(parsed.data.newPassword),
      mustChangePassword: false,
      updatedAt: new Date(),
    })
    .where(eq(users.id, user.id));

  return c.json({ ok: true });
});

