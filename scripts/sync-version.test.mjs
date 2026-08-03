import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  cpSync,
  rmSync,
  realpathSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { versionCode, sync } from './sync-version.mjs';

// Not `new URL('./sync-version.mjs', import.meta.url)`: under the jsdom test
// environment, the global `URL` is jsdom's and resolves relative URLs against
// the document's base (http://localhost:3000) rather than the `file:` base
// passed in, so that construction silently produces an http: URL instead.
const thisDir = dirname(fileURLToPath(import.meta.url));
const scriptSource = join(thisDir, 'sync-version.mjs');

// Shared by every test that needs a disposable repo to run sync() against:
// resolve tmpdir() to its real path *before* creating anything inside it (on
// macOS, os.tmpdir() is under /var, a symlink to /private/var, which matters
// for the CLI-guard test below), then create `<dirName>` inside a fresh
// mkdtemp parent so cleanup is a single rmSync of the parent.
function makeScratchRepo(dirName) {
  const scratchParent = mkdtempSync(join(realpathSync(tmpdir()), 'sync-version-test-'));
  const scratchRepo = join(scratchParent, dirName);
  mkdirSync(scratchRepo);
  return { scratchParent, scratchRepo };
}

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
    const { scratchParent, scratchRepo } = makeScratchRepo('repo with a space');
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

describe('sync() file writes', () => {
  // Task 3's smoke test could not cover these branches: neither android/ nor
  // src-tauri/ existed in the repo until later tasks created them, so both
  // existsSync guards in sync() were false and the CLI-guard test above only
  // ever exercised the no-op path. This is the coverage that was deferred.
  it('writes android/version.properties with exactly the keys build.gradle reads, and rewrites tauri.conf.json without disturbing its other keys', () => {
    const { scratchParent, scratchRepo } = makeScratchRepo('repo');
    try {
      writeFileSync(
        join(scratchRepo, 'package.json'),
        JSON.stringify({ type: 'module', version: '1.2.3' }),
      );
      mkdirSync(join(scratchRepo, 'android'));
      mkdirSync(join(scratchRepo, 'src-tauri'));

      // A minimal but realistic tauri.conf.json — enough sibling keys of
      // varying shape (string, nested object) to catch a rewrite that
      // clobbers anything beyond `.version`.
      const tauriConfPath = join(scratchRepo, 'src-tauri', 'tauri.conf.json');
      const originalConf = {
        $schema: 'https://schema.tauri.app/config/2',
        productName: 'Relicfighter',
        version: '0.0.0',
        identifier: 'com.rndrdv.relicfighter',
        build: {
          frontendDist: '../dist',
        },
      };
      writeFileSync(tauriConfPath, `${JSON.stringify(originalConf, null, 2)}\n`);

      const result = sync({ cwd: scratchRepo });
      expect(result).toEqual({ version: '1.2.3', code: versionCode('1.2.3') });

      // android/app/build.gradle reads these two exact property names via
      // `versionProps.getProperty('versionCode' | 'versionName')` — pin the
      // literal file contents so a future rename of either key is caught
      // here rather than as a broken Gradle build.
      const propsContent = readFileSync(join(scratchRepo, 'android', 'version.properties'), 'utf8');
      expect(propsContent).toBe(`versionName=1.2.3\nversionCode=${versionCode('1.2.3')}\n`);

      // tauri.conf.json must still be valid JSON, with .version updated —
      // and, the case that actually matters, every sibling key untouched.
      // Asserting only `.version` would pass even if the rewrite replaced
      // the whole file with `{"version": "1.2.3"}`.
      const conf = JSON.parse(readFileSync(tauriConfPath, 'utf8'));
      expect(conf.version).toBe('1.2.3');
      expect(conf.$schema).toBe(originalConf.$schema);
      expect(conf.productName).toBe(originalConf.productName);
      expect(conf.identifier).toBe(originalConf.identifier);
      expect(conf.build).toEqual(originalConf.build);
    } finally {
      rmSync(scratchParent, { recursive: true, force: true });
    }
  });
});
