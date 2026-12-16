import { describe, expect, it } from 'vitest';
import { productName, translate } from '../i18n';

describe('i18n', () => {
  it('returns product names', () => {
    expect(productName.pl).toBe('Z Nutą Trufli');
    expect(productName.en).toBe('With a Truffle Note');
  });

  it('translates known keys per locale', () => {
    expect(translate('pl', 'admin.schedule')).toBe('Grafik');
    expect(translate('en', 'admin.schedule')).toBe('Schedule');
    expect(translate('pl', 'action.save')).toBe('Zapisz');
  });

  it('falls back to pl then key', () => {
    expect(translate('en', 'non.existing.key')).toBe('non.existing.key');
  });

  it('has admin page keys used by new screens', () => {
    const keys = [
      'admin.slots', 'admin.slotEdit', 'admin.slotUpdated', 'admin.slotDeleted',
      'admin.noSlots', 'admin.startAt', 'admin.endAt', 'admin.capacity',
      'admin.appointmentUpdated', 'admin.clientsEmpty', 'admin.blogCreate',
      'admin.blogEdit', 'admin.blogSaved', 'admin.blogPublished', 'admin.blogDeleted',
      'admin.blogEmpty', 'admin.excerpt', 'admin.content', 'admin.publish',
      'admin.metaHint', 'common.loadingError', 'common.saved',
      'appt.REQUESTED', 'appt.CONFIRMED',
      'dogs.weightHint', 'dogs.weightInvalid', 'common.loadingError', 'action.refresh',
    ];
    for (const key of keys) {
      expect(translate('pl', key), `pl:${key}`).not.toBe(key);
      expect(translate('en', key), `en:${key}`).not.toBe(key);
    }
  });
});
