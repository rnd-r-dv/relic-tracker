import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { mkdtempSync, mkdirSync, writeFileSync, cpSync, rmSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { versionCode } from './sync-version.mjs';

// Not `new URL('./sync-version.mjs', import.meta.url)`: under the jsdom test
// environment, the global `URL` is jsdom's and resolves relative URLs against
// the document's base (http://localhost:3000) rather than the `file:` base
// passed in, so that construction silently produces an http: URL instead.
const thisDir = dirname(fileURLToPath(import.meta.url));
const scriptSource = join(thisDir, 'sync-version.mjs');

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
    // Runs against an isolated scratch copy, never the real checkout: sync()
    // has side effects (it (re)writes android/version.properties and
    // src-tauri/tauri.conf.json), and pointing this at the repo's own tree
    // would rewrite tracked files on every `npm test` the moment
    // package.json's version diverges from what's already generated there —
    // e.g. right after `npm version patch`, before the next sync runs.
    //
    // The scratch directory's name deliberately contains a space, and the
    // script is copied there (not run from its real location) so the copy's
    // own path carries that space. The bug this test guards against
    // (`file://${argv[1]}` compared against a percent-encoded
    // `import.meta.url`) only reproduces when the invoked script's path
    // needs URL-encoding. This checkout happens to live under "Local
    // Storage" today, so running the script in place would catch the bug
    // here — but CI's checkout path (`/home/runner/work/...`) has no space,
    // so without synthesizing one this test would pass under the old,
    // broken guard on CI.
    // Resolve tmpdir() to its real path *before* creating the scratch dir
    // inside it: on macOS, os.tmpdir() returns a path under /var, which is a
    // symlink to /private/var. Node's ESM loader reports import.meta.url via
    // the realpath, while process.argv[1] stays as whatever path was passed
    // on the command line — so if the scratch dir lived under the symlinked
    // path, the two would disagree for a reason unrelated to the bug this
    // test targets.
    const scratchParent = mkdtempSync(join(realpathSync(tmpdir()), 'sync-version-test-'));
    const scratchRepo = join(scratchParent, 'repo with a space');
    mkdirSync(scratchRepo);
    try {
      writeFileSync(
        join(scratchRepo, 'package.json'),
        JSON.stringify({ type: 'module', version: '9.9.9' }),
      );
      const scriptCopy = join(scratchRepo, 'sync-version.mjs');
      cpSync(scriptSource, scriptCopy);

      const stdout = execFileSync(process.execPath, [scriptCopy], {
        cwd: scratchRepo,
        encoding: 'utf8',
      });
      expect(stdout).toBe('synced version 9.9.9 (versionCode 90909)\n');
    } finally {
      rmSync(scratchParent, { recursive: true, force: true });
    }
  });
});
