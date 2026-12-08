import { describe, expect, test } from 'bun:test';
import { exportAccess } from '../utils/useExportFormats';

describe('export button access', () => {
  test('does not upsell before the plan is known', () => {
    expect(exportAccess(undefined, 'json')).toBe('checking');
  });

  test('locks formats the plan lacks and allows the rest', () => {
    expect(exportAccess(['csv'], 'json')).toBe('locked');
    expect(exportAccess(['csv', 'json'], 'json')).toBe('allowed');
    expect(exportAccess(null, 'stix')).toBe('allowed');
  });
});
