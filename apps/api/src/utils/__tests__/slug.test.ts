import { describe, expect, it } from 'vitest';
import { slugify } from '../slug';

describe('slugify', () => {
  it('normalizes polish chars, spaces and punctuation', () => {
    expect(slugify('  Zażółć gęślą jaźń!  ')).toBe('zazolc-gesla-jazn');
  });

  it('falls back when input has no slug chars', () => {
    expect(slugify('!!!')).toBe('wpis');
  });

  it('keeps numbers', () => {
    expect(slugify('Trening 2 psy')).toBe('trening-2-psy');
  });
});
