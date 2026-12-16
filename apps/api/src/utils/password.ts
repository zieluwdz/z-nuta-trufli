import { z } from 'zod';

/** Hasło: min. 8 znaków, co najmniej jedna wielka litera i jedna cyfra. */
export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .regex(/[A-Z]/, 'Password must contain an uppercase letter')
  .regex(/[0-9]/, 'Password must contain a digit');
