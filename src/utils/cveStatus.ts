import type { CveEntry } from '../../types';

type Signals = Pick<CveEntry, 'exploitAvailable' | 'hasExploit' | 'isKev'>;

// Availability alone is insufficient evidence of exploitation in the wild.
export function cveStatus(cve: Signals) {
  if (cve.isKev) return 'Known exploited';
  if (cve.exploitAvailable || cve.hasExploit) return 'Exploit available';
  return null;
}
