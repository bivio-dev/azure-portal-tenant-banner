import { expect, test } from 'bun:test';
import { tagFor } from '../scripts/package';

test('Chrome version maps to the exact SemVer tag', () => {
  expect(tagFor('0.0.1', undefined)).toBe('v0.0.1');
  expect(tagFor('1.2.3', 'v1.2.3')).toBe('v1.2.3');
  expect(() => tagFor('1.2.3', 'v1.2.4')).toThrow('Git tag must match');
});

test('prerelease, leading zero, all zero and out-of-range components are rejected', () => {
  for (const v of ['0.0.0', '0.0.01', '0.0.1-beta.1', '0.0.1.2', '0.0.65536', 'v0.0.1', null]) {
    expect(() => tagFor(v, undefined)).toThrow('MAJOR.MINOR.PATCH');
  }
});
