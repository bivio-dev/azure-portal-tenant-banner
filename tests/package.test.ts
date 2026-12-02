import { expect, test } from 'bun:test';
import { tagFor } from '../scripts/package';

test('Chrome version maps to the exact SemVer tag', () => {
  expect(tagFor('0.0.1', undefined)).toBe('v0.0.1');
  expect(tagFor('1.2.3', 'v1.2.3')).toBe('v1.2.3');
  expect(() => tagFor('1.2.3', 'v1.2.4')).toThrow('Git tag must match');
});

test('prerelease, leading zero, all zero and out-of-range components are rejected', () => {
  for (const v of ['0.0.0', '0.0.01', '0.0.1-beta.1', '0.0.1.2', '0.0.65536', 'v0.0.1', null]) {
    expect(() => tagFor(v, undefined)).toThrow('MAJOR.MINOR.PATCH');
  }
});

test('release ZIP keeps the locale folders beside the manifest, with English as the default', async () => {
  const { mkdtempSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { pack, files, iconSizes } = await import('../scripts/package');
  const dir = mkdtempSync(join(tmpdir(), 'tenant-banner-zip-'));
  try {
    const { file } = await pack(dir);
    const read = (entry: string) => Bun.spawnSync(['unzip', '-p', file, entry]).stdout.toString();
    const entries = Bun.spawnSync(['unzip', '-Z1', file]).stdout.toString().trim().split('\n').sort();
    expect(entries).toEqual([...files, 'LICENSE'].sort());
    const manifest = JSON.parse(read('manifest.json'));
    expect(manifest.default_locale).toBe('en');
    expect(Object.keys(manifest.icons).map(Number)).toEqual([...iconSizes]);
    for (const size of iconSizes) {
      const name = `icons/icon${size}.png`;
      expect(manifest.icons[size]).toBe(name);
      const png = Bun.spawnSync(['unzip', '-p', file, name]).stdout;
      expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
      expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([size, size]);
      expect(png[25]).toBe(6); // RGBA
    }
    for (const lang of ['en', 'ja']) {
      const messages = JSON.parse(read(`_locales/${lang}/messages.json`));
      for (const field of [manifest.name, manifest.description]) {
        expect(messages[field.match(/^__MSG_(\w+)__$/)[1]].message.length).toBeGreaterThan(0);
      }
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
