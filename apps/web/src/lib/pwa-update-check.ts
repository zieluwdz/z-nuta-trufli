export const PWA_UPDATE_CHECK_MS = 60_000;

/** Throttles update checks triggered by focus/visibility events. */
export function shouldCheckForUpdate(now: number, lastCheck: number, intervalMs = PWA_UPDATE_CHECK_MS): boolean {
  return now - lastCheck >= intervalMs;
}
