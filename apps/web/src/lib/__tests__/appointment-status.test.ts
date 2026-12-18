import { describe, expect, it } from 'vitest';
import { isUpcomingAppointment } from '../appointment-status';

describe('upcoming appointment status', () => {
  it('only includes bookings that remain active', () => {
    expect(isUpcomingAppointment('REQUESTED')).toBe(true);
    expect(isUpcomingAppointment('CONFIRMED')).toBe(true);
    expect(isUpcomingAppointment('WITHDRAWN')).toBe(false);
    expect(isUpcomingAppointment('REJECTED')).toBe(false);
    expect(isUpcomingAppointment('CANCELLED')).toBe(false);
    expect(isUpcomingAppointment('COMPLETED')).toBe(false);
  });
});
