import { describe, expect, it } from 'vitest';
import { PWA_UPDATE_CHECK_MS, shouldCheckForUpdate } from '../pwa-update-check';

describe('PWA update checks', () => {
  it('checks immediately on first run', () => {
    expect(shouldCheckForUpdate(PWA_UPDATE_CHECK_MS, 0)).toBe(true);
  });

  it('throttles focus/visibility checks', () => {
    expect(shouldCheckForUpdate(30_000, 0)).toBe(false);
    expect(shouldCheckForUpdate(59_999, 0)).toBe(false);
    expect(shouldCheckForUpdate(60_000, 0)).toBe(true);
  });

  it('uses a custom interval', () => {
    expect(shouldCheckForUpdate(5_000, 0, 5_000)).toBe(true);
    expect(shouldCheckForUpdate(4_999, 0, 5_000)).toBe(false);
  });
});
