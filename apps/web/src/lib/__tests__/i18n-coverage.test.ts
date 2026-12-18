import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { translate } from '../i18n';

const srcDir = fileURLToPath(new URL('../../', import.meta.url));

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx)$/.test(entry.name) && !/__tests__/.test(path) ? [path] : [];
  });
}

const sources = sourceFiles(srcDir).map((path) => ({ path, text: readFileSync(path, 'utf8') }));

describe('i18n coverage', () => {
  it('has every statically used key in both locales', () => {
    const missing: string[] = [];
    for (const { path, text } of sources) {
      for (const match of text.matchAll(/\bt\(\s*'([^']+)'/g)) {
        const key = match[1]!;
        for (const locale of ['pl', 'en'] as const) {
          if (translate(locale, key) === key) missing.push(`${locale}:${key} (${path})`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it('has all values for dynamically translated enums', () => {
    const values: Record<string, string[]> = {
      'slot.': ['INDIVIDUAL', 'GROUP', 'WALK', 'OTHER', 'OPEN', 'CLOSED'],
      'appt.': ['REQUESTED', 'CONFIRMED', 'REJECTED', 'CANCELLED', 'COMPLETED', 'WITHDRAWN'],
      'payment.': ['PAID', 'UNPAID', 'CANCELLED'],
      'survey.': ['q1', 'q2', 'q3', 'q4', 'q5'],
    };
    const missing: string[] = [];
    for (const [prefix, keys] of Object.entries(values)) {
      for (const key of keys) {
        for (const locale of ['pl', 'en'] as const) {
          if (translate(locale, `${prefix}${key}`) === `${prefix}${key}`) missing.push(`${locale}:${prefix}${key}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });
});
