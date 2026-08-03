import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { versionCode } from './sync-version.mjs';

// Not `new URL('./sync-version.mjs', import.meta.url)`: under the jsdom test
// environment, the global `URL` is jsdom's and resolves relative URLs against
// the document's base (http://localhost:3000) rather than the `file:` base
// passed in, so that construction silently produces an http: URL instead.
const thisDir = dirname(fileURLToPath(import.meta.url));
const scriptPath = join(thisDir, 'sync-version.mjs');
const repoRoot = join(thisDir, '..');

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

describe('CLI guard', () => {
  it('runs the sync and prints a confirmation line when invoked as a subprocess', () => {
    const stdout = execFileSync(process.execPath, [scriptPath], {
      cwd: repoRoot,
      encoding: 'utf8',
    });
    expect(stdout).toMatch(/^synced version \d+\.\d+\.\d+ \(versionCode \d+\)\n$/);
  });
});
