/// <reference types="node" />
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';

const OUT = 'dist-native';

describe('native build', () => {
  beforeAll(() => {
    rmSync(OUT, { recursive: true, force: true });
    execFileSync('npx', ['vite', 'build', '--mode', 'native', '--outDir', OUT], {
      stdio: 'pipe',
    });
  }, 180_000);

  afterAll(() => {
    rmSync(OUT, { recursive: true, force: true });
  });

  it('still emits the app', () => {
    expect(existsSync(`${OUT}/index.html`)).toBe(true);
  });

  it('emits no service worker', () => {
    expect(existsSync(`${OUT}/sw.js`)).toBe(false);
  });

  it('emits no web manifest', () => {
    expect(existsSync(`${OUT}/manifest.webmanifest`)).toBe(false);
  });
});
