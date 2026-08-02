import { describe, it, expect } from 'vitest';
import { SCHEMA_VERSION } from './version';

describe('schema version', () => {
  it('is a positive integer', () => {
    expect(Number.isInteger(SCHEMA_VERSION)).toBe(true);
    expect(SCHEMA_VERSION).toBeGreaterThan(0);
  });
});
