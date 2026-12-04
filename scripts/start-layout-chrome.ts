import { closeSync, mkdtempSync, openSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export async function startLayoutChrome(command: string[], timeoutMs = 15_000) {
  for (let attempt = 1; attempt <= 2; attempt++) {
    const profile = mkdtempSync(join(tmpdir(), 'tenant-banner-test-'));
    const log = join(profile, 'chrome-stderr.log');
    const stderr = () => readFileSync(log, 'utf8').trim().slice(-2000);
    let browser: ReturnType<typeof Bun.spawn> | undefined;
    const close = async () => {
      try {
        if (browser && browser.exitCode === null && browser.signalCode === null) {
          browser.kill();
          await Promise.race([browser.exited, Bun.sleep(1_000)]);
          if (browser.exitCode === null && browser.signalCode === null) browser.kill('SIGKILL');
        }
        if (browser) await browser.exited;
      } finally {
        rmSync(profile, { recursive: true, force: true });
      }
    };
    let ready = false;
    let failure: string;
    let exited = false;
    try {
      const fd = openSync(log, 'w');
      try {
        browser = Bun.spawn([...command, '--headless', '--disable-background-networking', '--no-first-run',
          '--disable-default-apps', '--no-default-browser-check', '--remote-debugging-port=0',
          '--user-data-dir=' + profile, 'about:blank'], { stdout: 'ignore', stderr: fd });
      } finally {
        closeSync(fd);
      }

      // Use elapsed time, not a fixed number of polling iterations.
      const deadline = performance.now() + timeoutMs;
      do {
        if (browser.exitCode !== null || browser.signalCode !== null) {
          exited = true;
          break;
        }
        let port = '';
        try { port = readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0].trim(); }
        catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
        if (/^[1-9]\d{0,4}$/.test(port) && Number(port) <= 65535) {
          ready = true;
          return { port, close, stderr };
        }
        await Promise.race([browser.exited, Bun.sleep(Math.min(100, Math.max(0, deadline - performance.now())))]);
      } while (performance.now() < deadline);
      exited ||= browser.exitCode !== null || browser.signalCode !== null;
      const output = stderr();
      failure = exited
        ? `Chrome exited before DevTools was ready (${browser.exitCode ?? browser.signalCode})`
        : `Chrome DevTools port did not open in ${timeoutMs} ms (attempt ${attempt}/2)`;
      if (output) failure += '\n' + output;
    } finally {
      if (!ready) await close();
    }
    if (exited || attempt === 2) throw new Error(failure);
    console.warn(failure + '\nRetrying Chrome startup once with a fresh temporary profile.');
  }
  throw new Error('Unreachable Chrome startup state');
}

// A fresh browser can recover an interrupted DevTools connection, but must never
// hide a layout assertion failure or a test that did not report a result.
export class DevToolsConnectionError extends Error {}

export async function readDevToolsTargets(port: string, request: typeof fetch = fetch) {
  const response = await request(`http://127.0.0.1:${port}/json/list`, {signal: AbortSignal.timeout(5_000)})
    .catch(error => { throw new DevToolsConnectionError(`Chrome DevTools target discovery failed: ${error.message}`); });
  if (!response.ok) throw new Error(`Chrome DevTools target discovery returned HTTP ${response.status}`);
  // Headers can arrive before a timeout or reset while consuming the body.
  const body = await response.text().catch(error => {
    throw new DevToolsConnectionError(`Chrome DevTools target response interrupted: ${error.message}`);
  });
  // Invalid JSON is a protocol error, not an interrupted connection.
  return JSON.parse(body) as {type: string; webSocketDebuggerUrl: string}[];
}

export async function withDevToolsRetry<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (!(error instanceof DevToolsConnectionError)) throw error;
    console.warn(error.message + '\nRetrying the Chrome fixture once with a fresh browser.');
    return await run();
  }
}
