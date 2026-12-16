import { describe, expect, it } from 'vitest';
import { cn, fileUrl, fromDateTimeLocalValue, toDateTimeLocalValue } from '../format';

describe('format utils', () => {
  it('joins class names truthily', () => {
    expect(cn('a', false, null, undefined, 'b')).toBe('a b');
  });

  it('builds file url only for keys', () => {
    expect(fileUrl('abc.png')).toBe('/api/files/abc.png');
    expect(fileUrl(null)).toBeNull();
    expect(fileUrl(undefined)).toBeNull();
  });

  it('round-trips datetime-local values as ISO', () => {
    const iso = fromDateTimeLocalValue('2026-12-16T10:30');
    expect(iso).toMatch(/^2026-12-16T/);
    const local = toDateTimeLocalValue(iso);
    expect(local).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
  });

  it('handles invalid date input safely', () => {
    expect(toDateTimeLocalValue('not-a-date')).toBe('');
  });
});
