import { and, eq } from 'drizzle-orm';
import { createDb } from '../db';
import { dogs, type Dog, type User } from '../db/schema';

export async function getDogForUser(
  db: D1Database,
  user: Pick<User, 'id' | 'role'>,
  dogId: string,
): Promise<Dog | null> {
  const database = createDb(db);
  const condition =
    user.role === 'ADMIN' ? eq(dogs.id, dogId) : and(eq(dogs.id, dogId), eq(dogs.ownerId, user.id));
  const [dog] = await database.select().from(dogs).where(condition).limit(1);
  return dog ?? null;
}
