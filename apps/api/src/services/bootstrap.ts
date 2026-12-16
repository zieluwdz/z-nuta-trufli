import { eq } from 'drizzle-orm';
import { users } from '../db/schema';
import { createDb } from '../db';
import { hashPassword, newId } from '../utils/crypto';

export const BOOTSTRAP_ADMIN_LOGIN = 'admin';
export const BOOTSTRAP_ADMIN_PASSWORD = 'example';

export async function ensureBootstrapAdmin(db: D1Database): Promise<void> {
  const database = createDb(db);
  const existing = await database
    .select({ id: users.id, mustChangePassword: users.mustChangePassword })
    .from(users)
    .where(eq(users.email, BOOTSTRAP_ADMIN_LOGIN))
    .limit(1);

  if (existing.length > 0) {
    if (existing[0]?.mustChangePassword) {
      await database
        .update(users)
        .set({ mustChangePassword: false, updatedAt: new Date() })
        .where(eq(users.id, existing[0].id));
    }
    return;
  }

  await database.insert(users).values({
    id: newId(),
    email: BOOTSTRAP_ADMIN_LOGIN,
    passwordHash: await hashPassword(BOOTSTRAP_ADMIN_PASSWORD),
    role: 'ADMIN',
    name: 'Behawiorystka',
    mustChangePassword: false,
  });
}
