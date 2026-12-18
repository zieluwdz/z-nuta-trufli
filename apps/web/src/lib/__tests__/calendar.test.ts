import { describe, expect, it } from 'vitest';
import { calendarGridDays, dateKeyFromIso, dayRange, localDateKey, monthRange } from '../calendar';

describe('admin calendar date helpers', () => {
  it('builds a Monday-first grid with every day of the selected month', () => {
    const days = calendarGridDays(new Date(2026, 4, 1));
    const firstDay = days.find((day) => day !== null);
    expect(days.length % 7).toBe(0);
    expect(days.slice(0, 4)).toEqual([null, null, null, null]);
    expect(firstDay && localDateKey(firstDay)).toBe('2026-05-01');
    expect(days.filter((day) => day !== null)).toHaveLength(31);
  });

  it('creates local month and day query ranges', () => {
    expect(monthRange(new Date(2026, 1, 15))).toEqual({
      from: new Date(2026, 1, 1).toISOString(),
      to: new Date(2026, 2, 0, 23, 59, 59, 999).toISOString(),
    });
    expect(dayRange(new Date(2026, 1, 15))).toEqual({
      from: new Date(2026, 1, 15).toISOString(),
      to: new Date(2026, 1, 15, 23, 59, 59, 999).toISOString(),
    });
  });

  it('formats ISO session dates using the local calendar day', () => {
    const value = new Date(2026, 2, 8, 15, 30).toISOString();
    expect(dateKeyFromIso(value)).toBe(localDateKey(new Date(value)));
  });
});
