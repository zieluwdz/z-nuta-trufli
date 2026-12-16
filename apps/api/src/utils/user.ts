import type { User } from '../db/schema';

export function publicUser(user: User) {
  return {
    id: user.id,
    email: user.email,
    role: user.role,
    name: user.name,
    phone: user.phone,
    avatarKey: user.avatarKey,
    mustChangePassword: user.mustChangePassword,
    isActive: user.isActive,
  };
}
