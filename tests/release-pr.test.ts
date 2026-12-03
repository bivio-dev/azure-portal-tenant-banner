import { expect, test } from 'bun:test';
import { approvedMerge, botPull, isVersionIncrease, nextVersion, previewName } from '../scripts/release-pr';

test('a normal integrated fix produces one patch; infrastructure-only history produces none', () => {
  expect(nextVersion('1.0.0', ['Merge pull request #2', 'fix: support parentheses', 'fix(ui): larger icon', 'ci: checks'])).toBe('1.0.1');
  expect(nextVersion('1.0.0', ['ci: checks', 'docs: notes', 'chore(release): v1.0.0'])).toBeUndefined();
});

test('all accepted commit types aggregate to the highest SemVer level', () => {
  expect(nextVersion('1.4.7', ['fix: one', 'feat: two', 'fix!: three'])).toBe('2.0.0');
  expect(nextVersion('1.4.7', ['feat(scope): two', 'perf: faster'])).toBe('1.5.0');
  expect(nextVersion('1.4.7', ['fix: one\n\nBREAKING CHANGE: new contract'])).toBe('2.0.0');
  expect(nextVersion('1.4.7', ['revert: remove faulty behavior'])).toBe('1.4.8');
  expect(() => nextVersion('1.4.65535', ['fix: one'])).toThrow();
});

test('commit types ignore case, but BREAKING CHANGE remains uppercase', () => {
  expect(nextVersion('1.4.7', ['FIX(ui): larger icon'])).toBe('1.4.8');
  expect(nextVersion('1.4.7', ['FeAt: new panel', 'FIX: adjust button'])).toBe('1.5.0');
  expect(nextVersion('1.4.7', ['REVERT: remove faulty behavior'])).toBe('1.4.8');
  expect(nextVersion('1.4.7', ['FiX: compatible\n\nbreaking change: not a valid footer'])).toBe('1.4.8');
  expect(nextVersion('1.4.7', ['FiX: incompatible\n\nBREAKING CHANGE: new contract'])).toBe('2.0.0');
});

test('reverting an invalid bump is not an approval, including multi-digit versions', () => {
  expect(isVersionIncrease('1.10.0', '1.9.0')).toBe(false);
  expect(isVersionIncrease('1.9.0', '1.10.0')).toBe(true);
  expect(isVersionIncrease('1.9.0', '1.9.0')).toBe(false);
});

const repository = {full_name: 'bivio-dev/azure-portal-tenant-banner'};
const head = 'a'.repeat(40), main = 'b'.repeat(40), tree = 'c'.repeat(40), merged = 'd'.repeat(40);
const pull = {
  number: 42, user: {login: 'github-actions[bot]'},
  base: {ref: 'main', repo: repository},
  head: {ref: 'automation/release', sha: head, repo: repository},
  merged_at: '2026-12-03T00:00:00Z', merge_commit_sha: merged,
};
const commit = {tree:{sha:tree}, parents:[{sha:main}]};

test('release proof binds the genuine merged PR, actual main parent and tested tree', () => {
  expect(approvedMerge(pull, 'main', merged, main, tree, commit)).toBe(true);
  expect(approvedMerge(pull, 'main', merged, main, tree, {...commit, parents:[{sha:head}]})).toBe(false);
  expect(approvedMerge(pull, 'main', merged, main, tree, {...commit, tree:{sha:main}})).toBe(false);
  expect(approvedMerge(pull, 'main', head, main, tree, commit)).toBe(false);
  expect(approvedMerge({...pull, merged_at:undefined}, 'main', merged, main, tree, commit)).toBe(false);
  expect(botPull({...pull, user:{login:'contributor'}}, 'main')).toBe(false);
  expect(botPull({...pull, head:{...pull.head, repo:{full_name:'fork/azure-portal-tenant-banner'}}}, 'main')).toBe(false);
  expect(previewName('1.0.1', tree)).toBe('release-preview-v1.0.1-' + tree + '.zip');
});
