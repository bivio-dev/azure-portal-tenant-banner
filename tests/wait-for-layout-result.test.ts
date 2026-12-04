import { expect, test } from 'bun:test';
import { waitForLayoutResult } from '../scripts/wait-for-layout-result';

test('empty, missing, and pending results wait for explicit success', async () => {
  const reads = ['', undefined, {status: 'pending'}, {status: 'pass'}];
  await waitForLayoutResult(async () => reads.shift());
  expect(reads).toHaveLength(0);
});

test('an explicit fixture failure is reported immediately without retrying', async () => {
  let reads = 0;
  await expect(waitForLayoutResult(async () => {
    reads++;
    return {status: 'fail', detail: 'native header is covered'};
  })).rejects.toThrow('native header is covered');
  expect(reads).toBe(1);
});

test('an indefinitely blank result fails with a timeout, not a false pass', async () => {
  await expect(waitForLayoutResult(async () => '', 10)).rejects.toThrow('did not report a result');
});
