import { describe, expect, it } from 'vitest';
import { hashPassword, newId, verifyPassword } from '../crypto';

describe('crypto utils', () => {
  it('generates uuid-like ids', () => {
    const id = newId();
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
    expect(newId()).not.toBe(id);
  });

  it('hashes and verifies password', async () => {
    const hash = await hashPassword('sekret-123');
    expect(hash).toMatch(/^pbkdf2\$\d+\$/);
    await expect(verifyPassword('sekret-123', hash)).resolves.toBe(true);
    await expect(verifyPassword('zle-haslo', hash)).resolves.toBe(false);
  });

  it('rejects malformed hashes', async () => {
    await expect(verifyPassword('x', 'plain-text')).resolves.toBe(false);
    await expect(verifyPassword('x', 'pbkdf2$1000$$')).resolves.toBe(false);
  });
});
