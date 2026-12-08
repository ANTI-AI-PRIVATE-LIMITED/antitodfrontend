import { describe, expect, test } from 'bun:test';
import * as fs from 'node:fs';
import * as path from 'node:path';

const ROOT = path.resolve(__dirname, '../..');
const readRel = (relPath: string): string =>
  fs.readFileSync(path.join(ROOT, relPath), 'utf8');

describe('Vertical scrolling inside legacy view containment (.at-legacy-view-wrap)', () => {
  test('SettingsView wraps its content in a flex-1 min-h-0 overflow-y-auto scroll container', () => {
    const src = readRel('components/views/SettingsView.tsx');
    expect(src).toContain('flex-1 min-h-0 w-full overflow-y-auto custom-scrollbar');
    expect(src).toContain('<AccessControlView embedded />');
  });

  test('IntegrationsView and BillingView wrap full-height content in full-width scroll containers', () => {
    const integrationsSrc = readRel('components/views/IntegrationsView.tsx');
    const billingSrc = readRel('components/views/BillingView.tsx');
    const placeholderSrc = readRel('src/pages/PlaceholderPage.tsx');

    expect(integrationsSrc).toContain('flex-1 min-h-0 w-full overflow-y-auto custom-scrollbar');
    expect(billingSrc).toContain('flex-1 min-h-0 w-full overflow-y-auto custom-scrollbar');
    expect(placeholderSrc).toContain('overflow-y-auto custom-scrollbar');
  });

  test('AccessControlView supports embedded rendering inside Settings without fixed viewport clipping', () => {
    const src = readRel('components/views/AccessControlView.tsx');
    expect(src).toContain('embedded = false');
    expect(src).toMatch(/embedded\s*\?\s*'min-h-\[420px\] rounded-xl border border-gray-800\/80'/);
  });
});
