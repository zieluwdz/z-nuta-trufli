import type { AppointmentStatus } from './types';

export function isUpcomingAppointment(status: AppointmentStatus): boolean {
  return status !== 'CANCELLED' && status !== 'COMPLETED' && status !== 'WITHDRAWN' && status !== 'REJECTED';
}
