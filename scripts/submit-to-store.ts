import { tagFor } from './package';

const publisher = '42caa41a-04a1-4430-8f31-3459f5793821';
const item = 'clmgfmijlpccnehlhniccegfoccafbli';
const path = `publishers/${publisher}/items/${item}`;
const store = 'https://chromewebstore.googleapis.com';

type Credentials = { client_id: string; client_secret: string; refresh_token: string };
type Revision = { state?: string; distributionChannels?: { crxVersion?: string }[] };
type Status = {
  itemId?: string;
  publishedItemRevisionStatus?: Revision;
  submittedItemRevisionStatus?: Revision;
  lastAsyncUploadState?: string;
};
type Upload = { itemId?: string; crxVersion?: string; uploadState?: string };
const isVersion = (revision: Revision | undefined, version: string) =>
  revision?.distributionChannels?.some(channel => channel.crxVersion === version);

export async function submit(
  zip: Blob, version: string, credentials: Credentials,
  request: typeof fetch = fetch, wait: (ms: number) => Promise<unknown> = Bun.sleep,
) {
  tagFor(version, undefined);
  if (!credentials.client_id || !credentials.client_secret || !credentials.refresh_token)
    throw new Error('Set CWS_CLIENT_ID, CWS_CLIENT_SECRET, and CWS_REFRESH_TOKEN in chrome-web-store environment secrets.');

  async function call<T>(label: string, url: string, options: RequestInit = {}): Promise<T> {
    // Never surface response bodies or network error details in a public action log.
    let response: Response;
    try {
      response = await request(url, { ...options, redirect: 'error', signal: AbortSignal.timeout(45_000) });
    } catch {
      throw new Error(`${label}: request failed; check the Store status before retrying.`);
    }
    if (!response.ok) throw new Error(`${label}: HTTP ${response.status}; check the Store status before retrying.`);
    try { return await response.json() as T; }
    catch { throw new Error(`${label}: invalid JSON response.`); }
  }

  const token = await call<{ access_token?: string }>('Google OAuth', 'https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({ ...credentials, grant_type: 'refresh_token' }),
  });
  if (!token.access_token) throw new Error('Google OAuth did not return an access token.');
  const headers = { Authorization: `Bearer ${token.access_token}` };
  const status = async () => {
    const result = await call<Status>('Store status', `${store}/v2/${path}:fetchStatus`, { headers });
    if (result.itemId !== item) throw new Error('Store status did not match the expected extension.');
    return result;
  };
  const before = await status();
  if (isVersion(before.publishedItemRevisionStatus, version)) return 'already published';
  const revision = before.submittedItemRevisionStatus;
  if (revision?.state === 'PENDING_REVIEW' && isVersion(revision, version)) return 'already submitted for review';
  if ((revision && revision.state !== 'CANCELLED' && revision.state !== 'REJECTED') ||
      before.lastAsyncUploadState === 'IN_PROGRESS') {
    throw new Error('Another Store revision or upload is active. Resolve it in the Developer Dashboard before retrying.');
  }

  const upload = await call<Upload>('Store upload', `${store}/upload/v2/${path}:upload`, {
    method: 'POST', headers: { ...headers, 'Content-Type': 'application/zip' }, body: zip,
  });
  if (upload.itemId !== item || (upload.crxVersion && upload.crxVersion !== version) ||
      (upload.uploadState === 'SUCCEEDED' && upload.crxVersion !== version))
    throw new Error('Uploaded package did not match the expected item and version.');
  let state = upload.uploadState;
  for (let i = 0; state === 'IN_PROGRESS' && i < 20; i++) {
    await wait(5_000);
    state = (await status()).lastAsyncUploadState;
  }
  if (state !== 'SUCCEEDED') throw new Error('Upload was not confirmed; nothing was submitted for review.');

  const submitted = await call<{ itemId?: string; state?: string }>('Store submit', `${store}/v2/${path}:publish`, {
    method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ publishType: 'DEFAULT_PUBLISH', skipReview: false, blockOnWarnings: true }),
  });
  if (submitted.itemId !== item) throw new Error('Store submission did not match the expected extension.');
  if (submitted.state === 'PENDING_REVIEW') return 'submitted for review (publishes after approval)';
  if (submitted.state === 'PUBLISHED') return 'published';
  throw new Error('Store did not confirm review submission or publication; check the Developer Dashboard.');
}

if (import.meta.main) {
  const [file, tag] = process.argv.slice(2);
  try {
    if (!file || !tag) throw new Error('Provide the packaged ZIP and its SemVer tag.');
    const manifest = Bun.spawnSync(['unzip', '-p', file, 'manifest.json'], { stderr: 'ignore' });
    if (manifest.exitCode !== 0) throw new Error('Could not read the ZIP manifest.');
    const { version } = JSON.parse(manifest.stdout.toString());
    tagFor(version, tag);
    console.log(`${tag}: ${await submit(Bun.file(file), version, {
      client_id: process.env.CWS_CLIENT_ID ?? '',
      client_secret: process.env.CWS_CLIENT_SECRET ?? '',
      refresh_token: process.env.CWS_REFRESH_TOKEN ?? '',
    })}`);
  } catch (cause) {
    console.error(cause instanceof Error ? cause.message : 'Store submission failed.');
    process.exitCode = 1;
  }
}
