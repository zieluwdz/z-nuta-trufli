const REMINDER_ELIGIBLE_STATUSES = ['REQUESTED', 'CONFIRMED'] as const;

type ReminderEligibleStatus = (typeof REMINDER_ELIGIBLE_STATUSES)[number];

export function isReminderEligibleStatus(status: string): status is ReminderEligibleStatus {
  return REMINDER_ELIGIBLE_STATUSES.includes(status as ReminderEligibleStatus);
}

export { REMINDER_ELIGIBLE_STATUSES };
