// Chrome can answer before the fixture finishes rendering. Only an explicit
// pass or assertion failure is final; never interpret missing or blank as fail.
type LayoutResult = {status: 'pass'} | {status: 'fail'; detail: string};
export async function waitForLayoutResult(read: () => Promise<unknown>, timeoutMs = 60_000) {
  const deadline = performance.now() + timeoutMs;
  do {
    const result = await read() as LayoutResult | null;
    if (result?.status === 'pass') return;
    if (result?.status === 'fail') throw new Error(result.detail || 'Chrome fixture failed without details');
    const remaining = deadline - performance.now();
    if (remaining <= 0) break;
    await Bun.sleep(Math.min(100, remaining));
  } while (performance.now() < deadline);
  throw new Error(`Chrome fixture did not report a result within ${timeoutMs} ms`);
}
