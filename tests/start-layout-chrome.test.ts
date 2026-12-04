import { expect, test } from 'bun:test';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DevToolsConnectionError, readDevToolsTargets, startLayoutChrome, withDevToolsRetry } from '../scripts/start-layout-chrome';

async function withFakeChrome(mode: string, run: (command: string[], attempts: string) => Promise<void>) {
  const dir = mkdtempSync(join(tmpdir(), 'fake-layout-chrome-'));
  try {
    const script = join(dir, 'chrome.js');
    const attempts = join(dir, 'attempts');
    writeFileSync(script, `
      import { appendFileSync, existsSync, writeFileSync } from 'node:fs';
      const [, , mode, attempts, ...flags] = process.argv;
      const profile = flags.find(flag => flag.startsWith('--user-data-dir=')).split('=')[1];
      const startedBefore = existsSync(attempts);
      appendFileSync(attempts, profile + '\\n');
      if (mode === 'exit') { console.error('fixture startup error'); process.exit(7); }
      if (mode === 'timeout-then-ready' && startedBefore) {
        writeFileSync(profile + '/DevToolsActivePort', '45678\\n/devtools/browser/example');
      }
      setInterval(() => {}, 1000);
    `);
    await run([process.execPath, script, mode, attempts], attempts);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('startup timeout retries once with a fresh profile and cleans up both profiles', async () => {
  await withFakeChrome('timeout-then-ready', async (command, attempts) => {
    const browser = await startLayoutChrome(command, 400);
    try {
      expect(browser.port).toBe('45678');
      const profiles = readFileSync(attempts, 'utf8').trim().split('\n');
      expect(new Set(profiles).size).toBe(2);
      expect(existsSync(profiles[0]!)).toBe(false);
      expect(existsSync(profiles[1]!)).toBe(true);
      await browser.close();
      expect(existsSync(profiles[1]!)).toBe(false);
    } finally {
      await browser.close();
    }
  });
});

test('persistent startup timeout is a failure after the second attempt', async () => {
  await withFakeChrome('timeout', async (command, attempts) => {
    await expect(startLayoutChrome(command, 400)).rejects.toThrow('attempt 2/2');
    const profiles = readFileSync(attempts, 'utf8').trim().split('\n');
    expect(profiles).toHaveLength(2);
    expect(profiles.every(profile => !existsSync(profile))).toBe(true);
  });
});

test('an early Chrome exit fails without a retry and includes stderr', async () => {
  await withFakeChrome('exit', async (command, attempts) => {
    await expect(startLayoutChrome(command, 400)).rejects.toThrow('fixture startup error');
    const profiles = readFileSync(attempts, 'utf8').trim().split('\n');
    expect(profiles).toHaveLength(1);
    expect(existsSync(profiles[0]!)).toBe(false);
  });
});

test('a DevTools transport failure retries the fixture once and can recover', async () => {
  let attempts = 0;
  const result = await withDevToolsRetry(async () => {
    if (++attempts === 1) throw new DevToolsConnectionError('target discovery timed out');
    return 'pass';
  });
  expect(result).toBe('pass');
  expect(attempts).toBe(2);
});

test('a persistent DevTools failure stops after one retry', async () => {
  let attempts = 0;
  await expect(withDevToolsRetry(async () => {
    throw new DevToolsConnectionError('disconnected on attempt ' + ++attempts);
  })).rejects.toThrow('disconnected on attempt 2');
  expect(attempts).toBe(2);
});

test('fixture assertion and result timeout errors are not retried', async () => {
  for (const reason of ['wrong banner color', 'fixture did not report a result']) {
    let attempts = 0;
    await expect(withDevToolsRetry(async () => {
      attempts++;
      throw new Error(reason);
    })).rejects.toThrow(reason);
    expect(attempts).toBe(1);
  }
});

test('target response interrupted after headers is retried with a fresh run', async () => {
  let attempts = 0;
  const request = Object.assign(async () => {
    if (++attempts === 1) return new Response(new ReadableStream({
      pull(controller) { controller.error(new Error('connection reset')); },
    }));
    return Response.json([{type: 'page', webSocketDebuggerUrl: 'ws://127.0.0.1:45678/devtools/page/1'}]);
  }, {preconnect() {}});
  const targets = await withDevToolsRetry(() => readDevToolsTargets('45678', request));
  expect(attempts).toBe(2);
  expect(targets[0].type).toBe('page');
});

test('target response with invalid JSON fails without retry', async () => {
  let attempts = 0;
  const request = Object.assign(async () => {
    attempts++;
    return new Response('not JSON');
  }, {preconnect() {}});
  await expect(withDevToolsRetry(() => readDevToolsTargets('45678', request))).rejects.toBeInstanceOf(SyntaxError);
  expect(attempts).toBe(1);
});
