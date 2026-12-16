import { SignJWT, jwtVerify } from 'jose';
import type { Env } from '../env';

const ISSUER = 'z-nuta-trufli';
const AUDIENCE = 'z-nuta-trufli-app';
const DEV_SECRET = 'local-dev-only-do-not-use-in-production';
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

function secretFor(env: Env, isLocal: boolean): Uint8Array {
  if (env.JWT_SECRET) return new TextEncoder().encode(env.JWT_SECRET);
  if (isLocal) return new TextEncoder().encode(DEV_SECRET);
  throw new Error('JWT_SECRET is not configured');
}

export function isLocalRequest(url: string): boolean {
  const hostname = new URL(url).hostname;
  return hostname === 'localhost' || hostname === '127.0.0.1';
}

export async function issueSessionToken(env: Env, userId: string, isLocal: boolean): Promise<string> {
  return new SignJWT({})
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE_SECONDS}s`)
    .sign(secretFor(env, isLocal));
}

export async function verifySessionToken(
  env: Env,
  token: string,
  isLocal: boolean,
): Promise<string | null> {
  try {
    const { payload } = await jwtVerify(token, secretFor(env, isLocal), {
      issuer: ISSUER,
      audience: AUDIENCE,
    });
    return payload.sub ?? null;
  } catch {
    return null;
  }
}

export const sessionCookieName = 'session';
export const sessionMaxAge = SESSION_MAX_AGE_SECONDS;
