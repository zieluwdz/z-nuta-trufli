import { describe, expect, it } from 'vitest';
import { ApiError } from '../api';
import { apiErrorMessage } from '../api-error';
import { translate } from '../i18n';

const t = (key: string) => translate('pl', key);

describe('apiErrorMessage', () => {
  it('translates known API error codes', () => {
    const error = new ApiError(401, 'INVALID_CREDENTIALS', { error: 'INVALID_CREDENTIALS' });
    expect(apiErrorMessage(t, error)).toBe('Nieprawidłowe dane logowania.');
  });

  it('does not expose unknown raw codes', () => {
    const error = new ApiError(500, 'INTERNAL_ERROR', { error: 'INTERNAL_ERROR' });
    expect(apiErrorMessage(t, error)).toBe('Wystąpił błąd. Spróbuj ponownie.');
  });
});
