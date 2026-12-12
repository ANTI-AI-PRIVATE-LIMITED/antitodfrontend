import { describe, expect, test } from 'bun:test';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { escapeHtml } from '../../utils/escapeHtml';

/**
 * VAPT-R-04: arcLabel/pointLabel in ThreeGlobeView.tsx return raw HTML strings that
 * react-globe.gl sets via innerHTML for the hover tooltip on the 3D Globe / Attack Map. The
 * interpolated values (target label, country, ip, signature, point label) all come from
 * honeypot telemetry an attacker controls, so an unescaped value ran as script when the
 * tooltip was shown. Every other view (Honeypot Logs, SOC Wall, IOC Manager) renders this same
 * data through normal React JSX and escapes it correctly; this was the one place that did not.
 */

const SRC_PATH = path.resolve(__dirname, '../../components/views/ThreeGlobeView.tsx');
const LABELS_PATH = path.resolve(__dirname, '../utils/globeLabels.ts');
const src = fs.readFileSync(SRC_PATH, 'utf8');
const labelsSrc = fs.readFileSync(LABELS_PATH, 'utf8');

describe('ThreeGlobeView tooltip XSS (VAPT-R-04)', () => {
  test('delegates globe tooltips to formatGlobeArcLabel / formatGlobePointLabel using escapeHtml', () => {
    expect(src).toContain('formatGlobeArcLabel');
    expect(src).toContain('formatGlobePointLabel');
    expect(labelsSrc).toMatch(/import\s*\{\s*escapeHtml\s*\}\s*from\s*['"]\.\/externalLinks['"]/);
  });

  test('every attacker-controlled field in formatGlobeArcLabel is passed through escapeHtml', () => {
    for (const field of ['arc.risk', 'arc.targetLabel', 'arc.country', 'arc.ip', 'arc.signature']) {
      expect(labelsSrc).toContain(`escapeHtml(${field}`);
    }
    for (const field of ['${arc.risk}', '${arc.targetLabel', '${arc.country', '${arc.ip', '${arc.signature']) {
      expect(labelsSrc).not.toContain(field);
    }
  });

  test('formatGlobePointLabel escapes pt.label before interpolating it', () => {
    expect(labelsSrc).toContain('escapeHtml(pt.label)');
    expect(labelsSrc).not.toContain('${pt.label}');
  });

  test('escapeHtml neutralizes script tags, event handlers and quotes', () => {
    expect(escapeHtml('<script>alert(1)</script>')).toBe(
      '&lt;script&gt;alert(1)&lt;/script&gt;',
    );
    expect(escapeHtml('"><img src=x onerror=alert(1)>')).not.toContain('<img');
    expect(escapeHtml(`'; alert(1); '`)).not.toContain(`'`);
    expect(escapeHtml(null)).toBe('');
    expect(escapeHtml(undefined)).toBe('');
    expect(escapeHtml('plain text')).toBe('plain text');
  });
});
