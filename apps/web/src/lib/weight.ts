const MAX_WEIGHT_KG = 200;

/** Lightweight cleanup while the user is typing: comma -> dot, drop junk, keep one dot. */
export function cleanWeightInput(raw: string): string {
  const normalized = raw.replace(',', '.').replace(/[^\d.]/g, '');
  const [whole = '', ...rest] = normalized.split('.');
  if (rest.length === 0) return whole;
  return `${whole}.${rest.join('')}`;
}

/** Parses a user-entered weight into kg, auto-rounding to 2 decimals. Empty/invalid -> null. */
export function parseWeightKg(raw: string): number | null {
  const cleaned = raw.trim().replace(',', '.').replace(/\s/g, '');
  if (cleaned === '') return null;
  if (!/^\d+(?:\.\d+)?$/.test(cleaned)) return null;

  const value = Number(cleaned);
  if (!Number.isFinite(value) || value <= 0 || value > MAX_WEIGHT_KG) return null;
  return Math.round(value * 100) / 100;
}

/** Canonical string for an input on blur/submit, or null when empty/invalid. */
export function normalizeWeightInput(raw: string): string | null {
  const value = parseWeightKg(raw);
  return value === null ? null : formatWeightKg(value);
}

/** Displays a stored weight without trailing zeros (e.g. 11.5, 12). */
export function formatWeightKg(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '';
  return String(Math.round(value * 100) / 100);
}
