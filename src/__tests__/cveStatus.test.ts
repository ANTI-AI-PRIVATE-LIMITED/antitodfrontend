import { expect, test } from 'bun:test';
import { cveStatus } from '../utils/cveStatus';

test('available exploits alone do not imply observed exploitation', () => {
  expect(cveStatus({ hasExploit: true, isKev: false })).toBe('Exploit available');
  expect(cveStatus({ hasExploit: false, exploitAvailable: true, isKev: false })).toBe('Exploit available');
});

test('known exploitation takes precedence over availability', () => {
  expect(cveStatus({ hasExploit: false, isKev: true })).toBe('Known exploited');
  expect(cveStatus({ hasExploit: true, isKev: true })).toBe('Known exploited');
});

test('no badge without evidence', () => {
  expect(cveStatus({ hasExploit: false, isKev: false })).toBeNull();
});
