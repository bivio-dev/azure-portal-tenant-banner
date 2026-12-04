import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { tagFor } from './package';

const manifest = 'extension/manifest.json';
const branch = 'automation/release';
const repository = 'bivio-dev/azure-portal-tenant-banner';
const bot = 'github-actions[bot]';
const SHA = /^[0-9a-f]{40}$/;

export function isVersionIncrease(previous: string, current: string): boolean {
  tagFor(previous, undefined);
  tagFor(current, undefined);
  const [before, after] = [previous, current].map(version => version.split('.').map(Number));
  for (let i = 0; i < 3; i++) {
    if (before[i] !== after[i]) return before[i] < after[i];
  }
  return false;
}

export function nextVersion(version: string, messages: string[]): string | undefined {
  let bump = 0;
  for (const msg of messages) {
    const title = msg.split('\n', 1)[0];
    const conventional = /^([a-z][a-z0-9-]*)(?:\([^)]+\))?(!)?: /i.exec(title);
    if (!conventional) continue;
    const type = conventional[1].toLowerCase();
    if (conventional[2] || /^BREAKING[ -]CHANGE:/m.test(msg)) bump = Math.max(bump, 3);
    else if (type === 'feat') bump = Math.max(bump, 2);
    else if (['fix', 'perf', 'revert'].includes(type)) bump = Math.max(bump, 1);
  }
  if (!bump) return;
  const v = version.split('.').map(Number);
  v[3 - bump]++;
  for (let i = 4 - bump; i < 3; i++) v[i] = 0;
  const next = v.join('.');
  tagFor(next, undefined);
  return next;
}

type Pull = {
  number: number;
  user: {login: string};
  base: {ref: string; repo: {full_name: string}};
  head: {ref: string; sha: string; repo: {full_name: string} | null};
  merged_at?: string;
  merge_commit_sha?: string;
};
type GitCommit = {tree: {sha: string}; parents: {sha: string}[]};
export function botPull(p: Pull, base: string): boolean {
  return p.user.login === bot && p.base.ref === base && p.base.repo.full_name === repository &&
    p.head.ref === branch && p.head.repo?.full_name === repository && SHA.test(p.head.sha);
}
export function approvedMerge(p: Pull, base: string, sha: string, parent: string, tree: string, head: GitCommit) {
  return botPull(p, base) && !!p.merged_at && p.merge_commit_sha === sha &&
    head.parents.length === 1 && head.parents[0].sha === parent && head.tree.sha === tree;
}
export function previewName(version: string, tree: string) { return `release-preview-v${version}-${tree}.zip`; }

function command(args: string[], stdin?: string): string {
  const result = Bun.spawnSync(args, { stdin: stdin === undefined ? undefined : Buffer.from(stdin), stderr: 'inherit' });
  if (result.exitCode !== 0) throw new Error(`${args[0]} ${args[1]} failed`);
  return result.stdout.toString().trim();
}
const git = (...args: string[]) => command(['git', ...args]);
const api = <T>(endpoint: string, ...args: string[]): T => JSON.parse(command(['gh', 'api', `repos/${repository}/${endpoint}`, ...args]));
const revision = (ref: string): string => JSON.parse(git('show', `${ref}:${manifest}`)).version;
function latest(ref: string) {
  return git('tag', '--merged', ref, '--sort=-version:refname', '--list', 'v*.*.*')
    .split('\n').find(tag => {
      try { return tag === tagFor(tag.slice(1), undefined); } catch { return false; }
    });
}
function proposal(ref: string, version: string) {
  const tag = latest(ref);
  if (tag !== tagFor(version, undefined)) throw new Error('Manifest version does not match the latest release tag on main.');
  return nextVersion(version, git('log', '--format=%B', '-z', `${tag}..${ref}`, '--', 'src', 'extension', 'LICENSE').split('\0'));
}
const output = (values: Record<string, string>) => appendFileSync(
  process.env.GITHUB_OUTPUT!, Object.entries(values).map(([key, value]) => `${key}=${value}\n`).join(''));

function validatePreview(base: string, sha: string, parent: string, version: string) {
  const [pr, ...other] = api<Pull[]>(`commits/${sha}/pulls`).filter(p => !!p.merged_at && p.merge_commit_sha === sha);
  if (!pr || other.length || !botPull(pr, base)) throw new Error('Version bump was not a merged official release PR.');
  const tree = git('rev-parse', `${sha}^{tree}`);
  const head = api<GitCommit>(`git/commits/${pr.head.sha}`);
  if (!approvedMerge(pr, base, sha, parent, tree, head)) throw new Error('Release PR was stale or its merged tree differs from the tested preview.');
  if (git('diff', '--name-only', parent, sha) !== manifest) throw new Error('Release PR must change only the extension manifest.');
  const changes = JSON.parse(git('show', `${parent}:${manifest}`));
  changes.version = version;
  if (git('show', `${sha}:${manifest}`) !== JSON.stringify(changes, null, 2)) throw new Error('Release PR changed more than the manifest version.');

  const preview = previewName(version, tree);
  const { workflow_runs: runs } = api<{workflow_runs: {id: number; head_sha: string; event: string}[]}>(
    `actions/workflows/package.yml/runs?branch=${encodeURIComponent(base)}&head_sha=${parent}&event=push&status=success&per_page=50`);
  for (const run of runs) {
    if (run.head_sha !== parent || run.event !== 'push') continue;
    const { artifacts } = api<{artifacts: {name: string; expired: boolean}[]}>(`actions/runs/${run.id}/artifacts?name=${preview}`);
    if (artifacts.some(artifact => !artifact.expired && artifact.name === preview)) return;
  }
  throw new Error('No successful, non-expired preview for this exact release tree.');
}

function plan(base: string) {
  const head = git('rev-parse', 'HEAD');
  const parent = git('rev-parse', 'HEAD^1');
  const version = revision('HEAD');
  const old = revision(parent);
  if (isVersionIncrease(old, version)) {
    if (proposal(parent, old) !== version) throw new Error('Manifest version is not the expected SemVer increase.');
    validatePreview(base, head, parent, version);
    output({ mode: 'release', version });
  } else {
    // A reverted, untagged bump can resume planning from the last release.
    const next = proposal(head, version);
    if (!next) return;
    const data = JSON.parse(readFileSync(manifest, 'utf8'));
    data.version = next;
    writeFileSync(manifest, JSON.stringify(data, null, 2) + '\n');
    git('add', '--', manifest);
    const tree = git('write-tree');
    output({ mode: 'preview', version: next, tree, preview: previewName(next, tree) });
  }
}

function update(base: string, parent: string, tree: string, version: string, url: string) {
  if (!SHA.test(parent) || !SHA.test(tree)) throw new Error('Invalid preview provenance.');
  if (git('rev-parse', 'HEAD') !== parent ||
      api<{object: {sha: string}}>(`git/ref/heads/${encodeURIComponent(base)}`).object.sha !== parent) {
    console.log('Default branch advanced; its newer run will refresh the release PR.');
    return;
  }
  const open = api<Pull[]>(`pulls?state=open&head=bivio-dev:${encodeURIComponent(branch)}&base=${encodeURIComponent(base)}`);
  if (open.length > 1 || open.some(pr => !botPull(pr, base))) throw new Error('Release branch is not owned by this workflow.');
  const current = open[0];
  const remote = git('ls-remote', 'origin', 'refs/heads/' + branch).split(/\s/)[0];
  if ((remote && !SHA.test(remote)) || (current && current.head.sha !== remote))
    throw new Error('Release branch changed while reconciling the PR.');
  const remoteCommit = remote ? api<GitCommit>(`git/commits/${remote}`) : undefined;
  const matchesPreview = remoteCommit?.tree.sha === tree &&
    remoteCommit.parents.length === 1 && remoteCommit.parents[0].sha === parent;
  if (remote && !current && !matchesPreview) {
    const previous = api<Pull[]>(`pulls?state=closed&head=bivio-dev:${encodeURIComponent(branch)}&base=${encodeURIComponent(base)}`);
    if (!previous.some(pr => botPull(pr, base) && !!pr.merged_at && pr.head.sha === remote)) {
      throw new Error('Release branch does not match a tested preview or a merged workflow PR.');
    }
  }
  if (git('cat-file', '-t', tree) !== 'tree') throw new Error('Expected a tree object.');
  const title = `chore(release): v${version}`;
  const body = `Release **v${version}**. Merge this PR to approve tagging, GitHub Release publication, and Chrome Web Store submission.\n\n` +
    `[Download the tested preview ZIP](${url}). No GitHub Release or Store submission occurred.\n\n` +
    `If main advances, wait for this PR to refresh before merging.\n\nTested base: \`${parent}\`\nTested tree: \`${tree}\`.`;
  if (!matchesPreview) {
    const commit = git('commit-tree', tree, '-p', parent, '-m', title);
    // This dedicated bot-owned ref is regenerated, never any maintainer branch.
    // The exact lease protects concurrent changes instead of overwriting them.
    git('push', `--force-with-lease=refs/heads/${branch}:${remote}`, 'origin', `${commit}:refs/heads/${branch}`);
  }
  if (current) api(`pulls/${current.number}`, '--method', 'PATCH', '-f', `title=${title}`, '-f', `body=${body}`);
  else api('pulls', '--method', 'POST', '-f', `base=${base}`, '-f', `head=${branch}`, '-f', `title=${title}`, '-f', `body=${body}`);
}

if (import.meta.main) {
  if (process.env.GITHUB_REPOSITORY !== repository) throw new Error('Only the upstream repository can manage official releases.');
  const [mode, base, ...args] = process.argv.slice(2);
  if (mode === 'plan') plan(base);
  else if (mode === 'update') {
    const [parent, tree, version, url] = args;
    // Reconstruct the preview tree in this separate write-permission job.
    const data = JSON.parse(readFileSync(manifest, 'utf8'));
    data.version = version;
    writeFileSync(manifest, JSON.stringify(data, null, 2) + '\n');
    git('add', '--', manifest);
    if (git('write-tree') !== tree) throw new Error('Release PR tree differs from the tested preview.');
    update(base, parent, tree, version, url);
  } else throw new Error('Expected plan or update.');
}
