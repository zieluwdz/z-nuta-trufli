import { describe, expect, it } from 'vitest';
import { isReminderEligibleStatus } from '../reminder-status';

describe('reminder appointment eligibility', () => {
  it('allows active bookings and excludes withdrawn or finished bookings', () => {
    expect(isReminderEligibleStatus('REQUESTED')).toBe(true);
    expect(isReminderEligibleStatus('CONFIRMED')).toBe(true);
    expect(isReminderEligibleStatus('WITHDRAWN')).toBe(false);
    expect(isReminderEligibleStatus('CANCELLED')).toBe(false);
    expect(isReminderEligibleStatus('COMPLETED')).toBe(false);
  });
});
