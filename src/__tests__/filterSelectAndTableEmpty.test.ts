import { describe, expect, test } from 'bun:test';
import * as fs from 'node:fs';
import * as path from 'node:path';

const readSrc = (relPath: string): string =>
  fs.readFileSync(path.resolve(__dirname, '../', relPath), 'utf8');

describe('Dark filter select theming and centered table empty states', () => {
  test('index.css enforces dark color-scheme and dark option colors for native selects', () => {
    const css = readSrc('index.css');

    expect(css).toMatch(/:where\(html\)\s*\{[^}]*color-scheme:\s*dark;/);
    expect(css).toMatch(/:where\(select\)\s*\{[^}]*color-scheme:\s*dark;[^}]*background-color:\s*#111111;[^}]*color:\s*#e5e5e5;/);
    expect(css).toMatch(/select option,\s*select optgroup\s*\{[^}]*background-color:\s*#141414;[^}]*color:\s*#e5e5e5;/);

    expect(css).toMatch(/\.at-analysis-select-wrap select,\s*\.at-honeypot-select-wrap select\s*\{[^}]*background:\s*var\(--at-surface\);[^}]*color:\s*var\(--at-text\);[^}]*color-scheme:\s*dark;/);
    expect(css).toMatch(/\.at-analysis-select-wrap select option,\s*\.at-honeypot-select-wrap select option\s*\{[^}]*background:\s*#141414;[^}]*color:\s*#e5e5e5;/);

    expect(css).toMatch(/\.at-hp-filter select option\s*\{[^}]*background:\s*#131313;[^}]*color:\s*#e5e5e5;/);
    expect(css).toMatch(/\.at-investigation-filter-strip select option\s*\{[^}]*background:\s*#131313;[^}]*color:\s*#e5e5e5;/);
    expect(css).toMatch(/\.at-mitre-filterbar select option\s*\{[^}]*background:\s*#141414;[^}]*color:\s*#e5e5e5;/);
    expect(css).toMatch(/\.at-ioc-filter-control select option\s*\{[^}]*background:\s*#141414;[^}]*color:\s*#e5e5e5;/);
    expect(css).toMatch(/\.cyberchef-field select option\s*\{[^}]*background:\s*#141414;[^}]*color:\s*#e5e5e5;/);
  });

  test('table empty-state td classes do not apply display: flex (preserving colSpan)', () => {
    const css = readSrc('index.css');

    const tableEmptySelectors = [
      '.at-analysis-empty',
      '.at-actors-empty',
      '.at-hp-empty',
      '.at-honeypot-empty',
      '.at-ioc-empty',
      '.at-news-empty',
      '.at-intel-empty',
    ];

    for (const sel of tableEmptySelectors) {
      const ruleRegex = new RegExp(`(^|[,\\s])${sel.replace('.', '\\.')}(?![\\w-])[^{]*\\{[^}]*display:\\s*flex`, 'gm');
      expect(css).not.toMatch(ruleRegex);
    }

    expect(css).toMatch(/\.at-analysis-empty\s*\{[^}]*text-align:\s*center;[^}]*vertical-align:\s*middle;/);
    expect(css).toMatch(/\.at-analysis-empty\s*>\s*\*\s*\{[^}]*display:\s*block;[^}]*margin-right:\s*auto;[^}]*margin-left:\s*auto;/);
    expect(css).toMatch(/\.at-actors-empty\s*>\s*\*[\s\S]*?\{[^}]*display:\s*block;[^}]*margin-right:\s*auto;[^}]*margin-left:\s*auto;/);
  });

  test('AnalysisPage, ActorsPage, and HoneypotLogsPage use table-cell empty states with colSpan', () => {
    const analysisSrc = readSrc('pages/AnalysisPage.tsx');
    const actorsSrc = readSrc('pages/ActorsPage.tsx');
    const honeypotSrc = readSrc('pages/HoneypotLogsPage.tsx');

    expect(analysisSrc).toContain('className="at-analysis-select-wrap"');
    expect(analysisSrc).toMatch(/colSpan=\{9\}\s+className="at-analysis-empty"/);
    expect(actorsSrc).toMatch(/colSpan=\{7\}\s+className="at-actors-empty"/);
    expect(honeypotSrc).toMatch(/colSpan=\{8\}\s+className="at-hp-empty"/);
  });
});
