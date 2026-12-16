import { eq } from 'drizzle-orm';
import { users } from '../db/schema';
import { createDb } from '../db';
import { hashPassword, newId } from '../utils/crypto';

export const BOOTSTRAP_ADMIN_LOGIN = 'admin';
export const BOOTSTRAP_ADMIN_PASSWORD = 'example';

export async function ensureBootstrapAdmin(db: D1Database): Promise<void> {
  const database = createDb(db);
  const existing = await database
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, BOOTSTRAP_ADMIN_LOGIN))
    .limit(1);

  if (existing.length > 0) return;

  await database.insert(users).values({
    id: newId(),
    email: BOOTSTRAP_ADMIN_LOGIN,
    passwordHash: await hashPassword(BOOTSTRAP_ADMIN_PASSWORD),
    role: 'ADMIN',
    name: 'Behawiorystka',
    mustChangePassword: true,
  });
}
