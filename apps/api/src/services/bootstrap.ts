import { eq } from 'drizzle-orm';
import { users } from '../db/schema';
import { createDb } from '../db';
import { hashPassword, newId, verifyPassword } from '../utils/crypto';

export const BOOTSTRAP_ADMIN_EMAIL = 'admin@z-nuta-trufli.pl';
const LEGACY_ADMIN_EMAIL = 'admin';
export const BOOTSTRAP_ADMIN_PASSWORD = 'example';

export async function ensureBootstrapAdmin(db: D1Database): Promise<void> {
  const database = createDb(db);
  const [existing] = await database
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, BOOTSTRAP_ADMIN_EMAIL))
    .limit(1);

  // Nie modyfikujemy istniejącego konta — w przeciwnym razie każde żądanie API
  // robiłoby kosztowną weryfikację hasła i mogło cofnąć już wykonaną zmianę.
  if (existing) return;

  // Migracja starego konta bootstrapskiego: "admin" nie jest poprawnym adresem e-mail.
  const [legacy] = await database
    .select({ id: users.id, passwordHash: users.passwordHash })
    .from(users)
    .where(eq(users.email, LEGACY_ADMIN_EMAIL))
    .limit(1);
  if (legacy) {
    await database
      .update(users)
      .set({
        email: BOOTSTRAP_ADMIN_EMAIL,
        mustChangePassword: await verifyPassword(BOOTSTRAP_ADMIN_PASSWORD, legacy.passwordHash),
        updatedAt: new Date(),
      })
      .where(eq(users.id, legacy.id));
    return;
  }

  await database
    .insert(users)
    .values({
      id: newId(),
      email: BOOTSTRAP_ADMIN_EMAIL,
      passwordHash: await hashPassword(BOOTSTRAP_ADMIN_PASSWORD),
      role: 'ADMIN',
      name: 'Behawiorystka',
      mustChangePassword: true,
    })
    .onConflictDoNothing({ target: users.email });
}
