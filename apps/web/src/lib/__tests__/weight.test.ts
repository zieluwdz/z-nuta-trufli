import { describe, expect, it } from 'vitest';
import { cleanWeightInput, formatWeightKg, normalizeWeightInput, parseWeightKg } from '../weight';

describe('weight input', () => {
  it('accepts decimal weights like 11.5 and 11,5', () => {
    expect(parseWeightKg('11.5')).toBe(11.5);
    expect(parseWeightKg('11,5')).toBe(11.5);
    expect(normalizeWeightInput('11,5')).toBe('11.5');
  });

  it('cleans input while typing', () => {
    expect(cleanWeightInput('11,5')).toBe('11.5');
    expect(cleanWeightInput('11.5kg')).toBe('11.5');
    expect(cleanWeightInput('1a1.5')).toBe('11.5');
    expect(cleanWeightInput('11..5')).toBe('11.5');
  });

  it('autoformats to at most 2 decimal places', () => {
    expect(normalizeWeightInput('11.567')).toBe('11.57');
    expect(parseWeightKg('11.567')).toBe(11.57);
    expect(normalizeWeightInput('12')).toBe('12');
  });

  it('rejects invalid and out-of-range values', () => {
    expect(parseWeightKg('')).toBeNull();
    expect(parseWeightKg('   ')).toBeNull();
    expect(parseWeightKg('abc')).toBeNull();
    expect(parseWeightKg('0')).toBeNull();
    expect(parseWeightKg('-1')).toBeNull();
    expect(parseWeightKg('201')).toBeNull();
    expect(normalizeWeightInput('201')).toBeNull();
  });

  it('formats stored values without trailing zeros', () => {
    expect(formatWeightKg(11.5)).toBe('11.5');
    expect(formatWeightKg(12)).toBe('12');
    expect(formatWeightKg(11.505)).toBe('11.51');
    expect(formatWeightKg(null)).toBe('');
  });
});
