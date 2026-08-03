#!/usr/bin/env node
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/**
 * Android requires versionCode to be an integer that never decreases across
 * releases. Packing the three semver components into fixed decimal bands
 * gives that for free, as long as minor and patch stay inside their band —
 * which is checked rather than assumed, because a silent collision would
 * make an update uninstallable on every device that already has the app.
 */
export function versionCode(version) {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(version);
  if (!match) {
    throw new Error(`version must be three numeric components, got: ${JSON.stringify(version)}`);
  }
  const major = Number(match[1]);
  const minor = Number(match[2]);
  const patch = Number(match[3]);
  if (minor > 99) throw new Error(`minor must be <= 99 to fit its band, got ${minor}`);
  if (patch > 99) throw new Error(`patch must be <= 99 to fit its band, got ${patch}`);
  return major * 10000 + minor * 100 + patch;
}

export function sync({ cwd = process.cwd() } = {}) {
  const pkg = JSON.parse(readFileSync(`${cwd}/package.json`, 'utf8'));
  const version = pkg.version;
  const code = versionCode(version);

  const tauriPath = `${cwd}/src-tauri/tauri.conf.json`;
  if (existsSync(tauriPath)) {
    const conf = JSON.parse(readFileSync(tauriPath, 'utf8'));
    conf.version = version;
    writeFileSync(tauriPath, `${JSON.stringify(conf, null, 2)}\n`);
  }

  const androidPath = `${cwd}/android/version.properties`;
  if (existsSync(`${cwd}/android`)) {
    writeFileSync(androidPath, `versionName=${version}\nversionCode=${code}\n`);
  }

  return { version, code };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { version, code } = sync();
  console.log(`synced version ${version} (versionCode ${code})`);
}
