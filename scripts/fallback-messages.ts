import { join } from 'node:path';

// Content scripts cannot import JSON, so banner.js gets the default_locale catalog as a classic-script global
// for when chrome.i18n returns nothing. _locales/en/messages.json stays the only source.
const extension = join(import.meta.dir, '..', 'extension');
const messages = await Bun.file(join(extension, '_locales', 'en', 'messages.json')).json();
await Bun.write(join(extension, 'fallback-messages.js'),
  '// Generated from _locales/en/messages.json by scripts/fallback-messages.ts. Do not edit.\n' +
  `const AzureTenantBannerFallback = ${JSON.stringify(messages)};\n`);
