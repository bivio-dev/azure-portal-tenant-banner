import { expect, test } from 'bun:test';
import { submit } from '../scripts/submit-to-store';

const itemId = 'clmgfmijlpccnehlhniccegfoccafbli';
const credentials = { client_id: 'mock id', client_secret: 'mock secret', refresh_token: 'mock refresh' };
const zip = new Blob(['fake ZIP'], { type: 'application/zip' });
const version = '1.0.1';
const status = { itemId };
const goodUpload = { itemId, uploadState: 'SUCCEEDED', crxVersion: version };
const pending = { itemId, state: 'PENDING_REVIEW' };

function fixture(...responses: (object | Response)[]) {
  const calls: { url: string; options: RequestInit }[] = [];
  const mock = (async (url: string, options: RequestInit) => {
    calls.push({ url, options });
    const response = responses.shift();
    if (!response) throw new Error('Unexpected request');
    return response instanceof Response ? response : Response.json(response);
  }) as typeof fetch;
  return { calls, run: () => submit(zip, version, credentials, mock, async () => {}) };
}

test('upload goes to the fixed existing item and submits for normal review', async () => {
  const job = fixture({access_token:'mock access'}, status, goodUpload, pending);
  expect(await job.run()).toStartWith('submitted for review');
  const [token, check, upload, publish] = job.calls;
  const target = 'publishers/42caa41a-04a1-4430-8f31-3459f5793821/items/' + itemId;
  expect(token.url).toBe('https://oauth2.googleapis.com/token');
  expect((token.options.body as URLSearchParams).get('grant_type')).toBe('refresh_token');
  expect(check.url).toBe('https://chromewebstore.googleapis.com/v2/' + target + ':fetchStatus');
  expect(upload.url).toBe('https://chromewebstore.googleapis.com/upload/v2/' + target + ':upload');
  expect(upload.options.body).toBe(zip);
  expect(upload.options.redirect).toBe('error');
  expect(publish.url).toBe('https://chromewebstore.googleapis.com/v2/' + target + ':publish');
  expect(JSON.parse(String(publish.options.body))).toEqual({
    publishType:'DEFAULT_PUBLISH', skipReview:false, blockOnWarnings:true,
  });
});

test('asynchronous upload is polled before submission', async () => {
  const job = fixture({access_token:'mock access'}, status, {itemId, uploadState:'IN_PROGRESS'},
    {itemId, lastAsyncUploadState:'IN_PROGRESS'}, {itemId, lastAsyncUploadState:'SUCCEEDED'}, pending);
  expect(await job.run()).toStartWith('submitted for review');
  expect(job.calls.slice(3).map(call => call.url.split(':').at(-1))).toEqual(['fetchStatus','fetchStatus','publish']);
});

test('wrong versions, failed uploads and an active different review never submit', async () => {
  const auth = {access_token:'mock access'};
  const other = { ...goodUpload, crxVersion:'1.0.2' };
  const failed = {itemId, lastAsyncUploadState:'FAILED'};
  for (const job of [
    fixture(auth, status, other),
    fixture(auth, status, {itemId, uploadState:'IN_PROGRESS'}, failed),
    fixture(auth, {itemId, submittedItemRevisionStatus:{state:'PENDING_REVIEW',
      distributionChannels:[{crxVersion:'1.0.2'}]}}),
  ]) {
    await expect(job.run()).rejects.toThrow();
    expect(job.calls.some(call => call.url.endsWith(':publish'))).toBe(false);
  }
});

test('reruns do not overwrite a version already in review or published', async () => {
  const auth = {access_token:'mock access'};
  const distributionChannels = [{crxVersion:version}];
  for (const [key, state, result] of [
    ['submittedItemRevisionStatus','PENDING_REVIEW','already submitted for review'],
    ['publishedItemRevisionStatus','PUBLISHED','already published'],
  ]) {
    const job = fixture(auth, {itemId, [key]:{state,distributionChannels}});
    expect(await job.run()).toBe(result);
    expect(job.calls).toHaveLength(2);
  }
});

test('API failures do not print the response body', async () => {
  const job = fixture({access_token:'mock access'}, status,
    new Response('provider response containing mock refresh', {status:403}));
  await expect(job.run()).rejects.toThrow(/^Store upload: HTTP 403; check the Store status before retrying\.$/);
});
