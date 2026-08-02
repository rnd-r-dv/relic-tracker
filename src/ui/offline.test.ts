/// <reference types="node" />
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

describe('offline readiness', () => {
  it('registers the PWA plugin with a manifest', () => {
    const config = readFileSync('vite.config.ts', 'utf8');
    expect(config).toContain('vite-plugin-pwa');
    expect(config).toContain('Relicfighter');
  });

  it('loads no external resources', () => {
    const html = readFileSync('index.html', 'utf8');
    expect(html).not.toMatch(/https?:\/\//);
  });

  it('ships an app icon', () => {
    expect(readFileSync('public/icon.svg', 'utf8')).toContain('<svg');
  });
});
