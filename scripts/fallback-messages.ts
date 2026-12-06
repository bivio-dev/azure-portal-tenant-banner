import { join } from 'node:path';

// Generate classic-script fallback catalogs from the shipped translations.
const extension = join(import.meta.dir, '..', 'extension');
const messages = Object.fromEntries(await Promise.all(['en', 'ja'].map(async lang =>
  [lang, await Bun.file(join(extension, '_locales', lang, 'messages.json')).json()])));
await Bun.write(join(extension, 'fallback-messages.js'),
  '// Generated from _locales/{en,ja}/messages.json. Do not edit.\n' +
  `const AzureTenantBannerFallback = ${JSON.stringify(messages)};\n`);
