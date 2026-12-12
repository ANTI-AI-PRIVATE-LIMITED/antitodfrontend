import { describe, expect, test } from 'bun:test';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { formatGlobeArcLabel, formatGlobePointLabel } from '../utils/globeLabels';
import { escapeCsv, neutralizeCsvFormula } from '../utils/exportHelpers';
import { escapeHtml, safeExternalHttpUrl } from '../utils/externalLinks';

const readFile = (relFromRepo: string): string =>
  fs.readFileSync(path.resolve(__dirname, '../..', relFromRepo), 'utf8');

describe('VAPT-R-04: ThreeGlobeView HTML tooltip escaping', () => {
  test('escapes XSS payloads in arcLabel and pointLabel HTML tooltips', () => {
    const arcHtml = formatGlobeArcLabel({
      targetLabel: '<img src=x onerror=alert(1)>',
      color: '"><script>alert(1)</script>',
      risk: 'CRITICAL',
      country: '<svg onload=alert(1)>',
      ip: '1.2.3.4',
      signature: '"><script>alert(1)</script>',
    });

    expect(arcHtml).not.toContain('<img ');
    expect(arcHtml).not.toContain('<svg ');
    expect(arcHtml).not.toContain('<script>');
    expect(arcHtml).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(arcHtml).toContain('&lt;svg onload=alert(1)&gt;');
    expect(arcHtml).toContain('&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt;');
    // Invalid color falls back instead of injecting style attribute breakouts
    expect(arcHtml).toContain('#ff3b30');

    const pointHtml = formatGlobePointLabel({
      color: 'javascript:alert(1)',
      label: '<img src=x onerror=alert(1)>',
    });

    expect(pointHtml).not.toContain('<img ');
    expect(pointHtml).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(escapeHtml(`"a"&'b'<c>`)).toBe('&quot;a&quot;&amp;&#39;b&#39;&lt;c&gt;');
  });
});

describe('VAPT-R-05: External URL scheme sanitization across UI links', () => {
  test('safeExternalHttpUrl blocks javascript:, data:, vbscript:, file: and permits http/https', () => {
    expect(safeExternalHttpUrl('javascript:alert(1)')).toBeNull();
    expect(safeExternalHttpUrl('  JaVaScRiPt:alert(1)')).toBeNull();
    expect(safeExternalHttpUrl('data:text/html,<script>alert(1)</script>')).toBeNull();
    expect(safeExternalHttpUrl('vbscript:msgbox(1)')).toBeNull();
    expect(safeExternalHttpUrl('file:///etc/passwd')).toBeNull();
    expect(safeExternalHttpUrl('https://attack.mitre.org/groups/G0007/')).toBe(
      'https://attack.mitre.org/groups/G0007/',
    );
    expect(safeExternalHttpUrl('http://example.com/advisory')).toBe('http://example.com/advisory');
  });

  test('external link sinks route href values through safeExternalHttpUrl', () => {
    const files = [
      'components/widgets/LiveThreatFeed.tsx',
      'components/views/ExploitView.tsx',
      'components/views/IntelSearchView.tsx',
      'components/recon/ReconVulnerabilityList.tsx',
      'components/recon/VulnerabilityDetailModal.tsx',
      'src/pages/CvePage.tsx',
      'components/views/WebCheckView.tsx',
    ];

    for (const file of files) {
      expect(readFile(file)).toContain('safeExternalHttpUrl');
    }
    expect(readFile('components/views/ThreeGlobeView.tsx')).toContain('formatGlobeArcLabel');
    expect(readFile('components/views/ThreeGlobeView.tsx')).toContain('formatGlobePointLabel');
  });
});

describe('H-02: Frontend CSV formula injection neutralization', () => {
  test('prefixes spreadsheet formula trigger characters with single quote', () => {
    expect(neutralizeCsvFormula('=1+1')).toBe("'=1+1");
    expect(neutralizeCsvFormula('=HYPERLINK("http://example.com","x")')).toBe(
      '\'=HYPERLINK("http://example.com","x")',
    );
    expect(escapeCsv('=1+1')).toBe('"\'=1+1"');
    expect(escapeCsv('+1+1')).toBe('"\'+1+1"');
    expect(escapeCsv('-cmd|calc')).toBe('"\'-cmd|calc"');
    expect(escapeCsv('@SUM(1,1)')).toBe('"\'@SUM(1,1)"');
    expect(escapeCsv('\t=1+1')).toBe('"\'\t=1+1"');
    expect(escapeCsv('\r=1+1')).toBe('"\'\r=1+1"');
    expect(escapeCsv('normal-text')).toBe('"normal-text"');
  });

  test('exporter and page CSV exports route cells through shared exportHelpers', () => {
    expect(readFile('services/exporter.ts')).toContain('neutralizeCsvFormula');
    expect(readFile('src/pages/HoneypotLogsPage.tsx')).toContain("from '../utils/exportHelpers'");
    expect(readFile('src/pages/IocPage.tsx')).toContain("from '../utils/exportHelpers'");
    expect(readFile('src/pages/ActorsPage.tsx')).toContain("from '../utils/exportHelpers'");
    expect(readFile('src/pages/CvePage.tsx')).toContain("from '../utils/exportHelpers'");
    expect(readFile('components/views/XyberahReconView.tsx')).toContain('exportHelpers');
  });
});

describe('/threat-actors UI filter dismissal and alignment', () => {
  test('ActorsPage closes filter box on outside mousedown/touchstart and Escape', () => {
    const src = readFile('src/pages/ActorsPage.tsx');
    expect(src).toContain('filterPanelRef');
    expect(src).toContain('filterToggleBtnRef');
    expect(src).toContain('addFilterBtnRef');
    expect(src).toContain("document.addEventListener('mousedown', handlePointerDown)");
    expect(src).toContain("document.addEventListener('touchstart', handlePointerDown)");
    expect(src).toContain("event.key === 'Escape'");
    expect(src).toContain("selected ? 'selected active' : ''");
  });

  test('index.css defines layout alignment rules for Threat Actors summary, query bar, table, and inspector', () => {
    const css = readFile('src/index.css');
    expect(css).toMatch(/\.at-actors-query\s*\{[^}]*flex-direction:\s*column;/);
    expect(css).toContain('.at-actors-actor-icon');
    expect(css).toMatch(/\.at-actors-targets[^{]*\{[^}]*display:\s*flex;/);
    expect(css).toMatch(/\.at-actors-activity\s*\{[^}]*flex-direction:\s*column;/);
    expect(css).toMatch(/\.at-actors-origin\s*\{[^}]*display:\s*inline-flex;/);
    expect(css).toMatch(/\.at-actors-observation\s*\{[^}]*display:\s*grid;/);
    expect(css).toMatch(/\.at-actors-identity\s*>\s*div\s*\{[^}]*flex-direction:\s*column;/);
  });
});
