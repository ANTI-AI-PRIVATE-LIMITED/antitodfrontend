import { describe, expect, test } from 'bun:test';
import * as fs from 'node:fs';
import * as path from 'node:path';

const ROOT = path.resolve(__dirname, '../..');
const readRel = (relPath: string): string =>
  fs.readFileSync(path.join(ROOT, relPath), 'utf8');

describe('Pre-mount boot splash and login code splitting', () => {
  test('AppRouter lazy-loads App and secondary auth routes behind Suspense', () => {
    const src = readRel('src/AppRouter.tsx');
    expect(src).not.toMatch(/import\s*\{\s*App\s*\}\s*from\s*['"]\.\/App['"]/);
    expect(src).toContain("import('./App')");
    expect(src).toContain('Suspense');
    expect(src).toContain('BootScreen');
  });

  test('index.html ships a pre-mount boot screen, the ANTITODE favicons and logo, and non-blocking fonts link', () => {
    const html = readRel('index.html');
    expect(html).toContain('rel="icon"');
    expect(html).toContain('href="/favicon.ico"');
    expect(html).toContain('href="/favicon-32.png"');
    expect(html).toContain('rel="apple-touch-icon"');
    expect(html).toContain('src="/logo-mark.png"');
    for (const asset of ['favicon.ico', 'favicon-32.png', 'favicon-192.png', 'apple-touch-icon.png', 'logo-mark.png', 'logo-full.png', 'og-image.png']) {
      expect(fs.existsSync(path.join(ROOT, "public", asset))).toBe(true);
    }
    expect(html).toContain('class="at-boot-screen"');

    const headSection = html.split('</head>')[0] ?? '';
    expect(headSection).not.toContain('fonts.googleapis.com/css2');
    expect(html).toContain('fonts.googleapis.com/css2');
  });

  test('main.tsx wraps root providers in fullScreen ErrorBoundary and AuthContext guards storage', () => {
    const mainSrc = readRel('src/main.tsx');
    const errSrc = readRel('src/components/ErrorBoundary.tsx');
    const authSrc = readRel('contexts/AuthContext.tsx');

    expect(mainSrc).toContain('<ErrorBoundary fullScreen>');
    expect(errSrc).toContain('Reload Page');
    expect(authSrc).toContain('safeGetStorage');
    expect(authSrc).toContain('safeSetStorage');
    expect(authSrc).toContain('safeRemoveStorage');
    expect(authSrc.match(/\blocalStorage\./g)?.length).toBe(3);
  });

  test('vite.config.ts routes React and polyfill shims to vendor so charts/globe stay split', () => {
    const viteSrc = readRel('vite.config.ts');
    expect(viteSrc).toContain('manualChunks(id)');
    expect(viteSrc).toContain('/node_modules/vite-plugin-node-polyfills/');
    expect(viteSrc).toContain("return 'globe'");
    expect(viteSrc).toContain("return 'charts'");
  });
});
