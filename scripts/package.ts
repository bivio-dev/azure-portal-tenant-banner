import { appendFileSync, mkdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dir, '..');
// Paths are kept inside the ZIP: Chrome requires _locales/<lang>/messages.json beside manifest.json.
export const iconSizes = [16, 32, 48, 128] as const;
export const files = ['manifest.json', 'tenant.js', 'fallback-messages.js', 'banner.js', '_locales/en/messages.json', '_locales/ja/messages.json', ...iconSizes.map(size => `icons/icon${size}.png`)] as const;

export function tagFor(version: unknown, releaseTag: string | undefined) {
  if (
    typeof version !== 'string' ||
    !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(version) ||
    version === '0.0.0' ||
    version.split('.').some(part => Number(part) > 65535)
  ) {
    throw new Error('manifest.version must be a Chrome-compatible MAJOR.MINOR.PATCH');
  }
  const tag = 'v' + version;
  if (releaseTag && releaseTag !== tag) {
    throw new Error('Git tag must match manifest.version: expected ' + tag);
  }
  return tag;
}

export async function pack(dir = join(root, 'artifacts')) {
  const extension = join(root, 'extension');
  const manifest = await Bun.file(join(extension, files[0])).json();
  const tag = tagFor(manifest.version, process.env.RELEASE_TAG);
  for (const name of files) {
    if (!(await Bun.file(join(extension, name)).exists())) {
      throw new Error('Build the extension before packaging: missing ' + name);
    }
  }

  const license = join(root, 'LICENSE');
  if (!(await Bun.file(license).exists())) throw new Error('Missing release LICENSE');
  mkdirSync(dir, { recursive: true });
  const name = 'azure-portal-tenant-banner-' + tag + '.zip';
  const file = join(dir, name);
  rmSync(file, { force: true });
  const zipped = Bun.spawnSync(['zip', '-Xq', file, ...files], { cwd: extension, stderr: 'inherit' });
  const licensed = zipped.exitCode === 0 && Bun.spawnSync(['zip', '-Xjq', file, license], { stderr: 'inherit' }).exitCode === 0;
  if (!licensed) throw new Error('Could not create the release ZIP');
  const check = Bun.spawnSync(['unzip', '-tq', file], { stderr: 'inherit' });
  if (check.exitCode !== 0) throw new Error('Release ZIP failed integrity check');

  return { name, file, tag };
}

if (import.meta.main) {
  const { name, tag } = await pack();
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, `path=artifacts/${name}\ntag=${tag}\n`);
  }
  console.log('artifacts/' + name);
}
