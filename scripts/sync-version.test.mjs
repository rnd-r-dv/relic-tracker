import { describe, it, expect } from 'vitest';
import { versionCode } from './sync-version.mjs';

describe('versionCode', () => {
  it('encodes each component into its own decimal band', () => {
    expect(versionCode('1.0.0')).toBe(10000);
    expect(versionCode('0.1.0')).toBe(100);
    expect(versionCode('0.0.1')).toBe(1);
    expect(versionCode('0.9.99')).toBe(999);
    expect(versionCode('1.10.0')).toBe(11000);
    expect(versionCode('2.3.4')).toBe(20304);
  });

  it('increases monotonically across a release series', () => {
    const series = ['0.1.0', '0.1.1', '0.2.0', '0.9.99', '1.0.0', '1.0.1', '1.10.0', '2.0.0'];
    const codes = series.map(versionCode);
    for (let i = 1; i < codes.length; i++) {
      expect(codes[i]).toBeGreaterThan(codes[i - 1]);
    }
  });

  it('rejects a version it cannot encode without collision', () => {
    expect(() => versionCode('1.0.100')).toThrow(/patch/);
    expect(() => versionCode('1.100.0')).toThrow(/minor/);
  });

  it('rejects anything that is not three numeric components', () => {
    expect(() => versionCode('1.0')).toThrow(/three/);
    expect(() => versionCode('1.0.0-beta.1')).toThrow(/three/);
    expect(() => versionCode('')).toThrow(/three/);
  });
});
