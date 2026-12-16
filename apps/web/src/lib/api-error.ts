import { ApiError } from './api';

type Translate = (key: string) => string;

const errorKeys: Record<string, string> = {
  INVALID_CREDENTIALS: 'auth.invalidCredentials',
  VALIDATION_ERROR: 'error.validation',
  EMAIL_TAKEN: 'error.emailTaken',
  INVALID_PASSWORD: 'error.invalidPassword',
  SLOT_UNAVAILABLE: 'error.slotUnavailable',
  SLOT_FULL: 'error.slotFull',
  ALREADY_BOOKED: 'error.alreadyBooked',
  DOG_NOT_FOUND: 'error.dogNotFound',
  NOT_WITHDRAWABLE: 'error.notWithdrawable',
  USER_NOT_FOUND: 'error.userNotFound',
  FORBIDDEN: 'error.forbidden',
  PASSWORD_REQUIRED: 'error.passwordRequired',
  INTERNAL_ERROR: 'error.generic',
};

/** Tłumaczy znane kody błędów API; pozostałe komunikaty pozostawiamy bez zmian. */
export function apiErrorMessage(t: Translate, error: unknown): string {
  if (error instanceof ApiError) {
    const data = error.data;
    const code = data && typeof data === 'object' && 'error' in data
      ? String((data as { error?: unknown }).error ?? '')
      : '';
    const key = errorKeys[code];
    if (key) return t(key);
  }
  if (error instanceof Error && error.message && !/^API \d+$/.test(error.message)) return error.message;
  return t('error.generic');
}
