import { afterEach, describe, expect, it, spyOn } from 'bun:test';
import fs from 'fs';
import path from 'path';
import api from '../../api/client';
import { enrichIP } from '../../services/dns';
import { fetchOtxIndicator } from '../../services/otx';
import { parseUrlHausMirror, fetchUrlHaus } from '../../services/urlhaus';
import { fetchMalwareBazaar } from '../../services/malwarebazaar';
import { DEMO_GUEST_TOKEN } from '../utils/demoMode';

describe('Ticket 1 & Ticket 3: IOC Mirror Fallbacks & Public Demo 401 Suppression', () => {
  const origFetch = globalThis.fetch;
  const origWindow = (globalThis as any).window;
  const origLocalStorage = (globalThis as any).localStorage;
  const origSessionStorage = (globalThis as any).sessionStorage;
  const spies: Array<{ mockRestore: () => void }> = [];

  afterEach(() => {
    while (spies.length) {
      spies.pop()?.mockRestore();
    }
    globalThis.fetch = origFetch;
    if (origWindow === undefined) delete (globalThis as any).window;
    else (globalThis as any).window = origWindow;
    if (origLocalStorage === undefined) delete (globalThis as any).localStorage;
    else (globalThis as any).localStorage = origLocalStorage;
    if (origSessionStorage === undefined) delete (globalThis as any).sessionStorage;
    else (globalThis as any).sessionStorage = origSessionStorage;
  });

  it('parseUrlHausMirror and fetchUrlHaus normalize mirror rules without calling retired 410 endpoints', async () => {
    const mirrorSample = [
      '! Title: Online Malicious URL Blocklist',
      '! Updated: 2026-12-02T00:10:41Z',
      '103.101.85.165',
      '||150.co.il/rustdesk.exe^$all',
      '||web.archive.org/web/2024/http:/154.216.19.139/bins/mirai.x86_64^$all',
    ].join('\n');

    const parsed = parseUrlHausMirror(mirrorSample);
    expect(parsed).toHaveLength(2);
    expect(parsed[0].url).toBe('http://103.101.85.165/');
    expect(parsed[1].url).toBe('http://150.co.il/rustdesk.exe');
    expect(parsed[1].dateadded).toBe('2026-12-02T00:10:41Z');

    globalThis.fetch = (async () => new Response(mirrorSample, { status: 200 })) as typeof fetch;
    const fetched = await fetchUrlHaus();
    expect(fetched).toHaveLength(2);
  });

  it('fetchMalwareBazaar falls back to keyless hash mirror and parses SHA-256 entries', async () => {
    const sha256 = 'b'.repeat(64);
    globalThis.fetch = (async () => new Response(`${sha256}\ninvalid-line\n`, { status: 200 })) as typeof fetch;

    const entries = await fetchMalwareBazaar();
    expect(entries).toHaveLength(1);
    expect(entries[0].sha256_hash).toBe(sha256);
  });

  it('enrichIP and fetchOtxIndicator short-circuit in Public Demo mode without triggering 401 proxy calls', async () => {
    const lsStore: Record<string, string> = { adminToken: DEMO_GUEST_TOKEN };
    (globalThis as any).localStorage = {
      getItem: (k: string) => lsStore[k] ?? null,
      setItem: (k: string, v: string) => {
        lsStore[k] = v;
      },
      removeItem: (k: string) => {
        delete lsStore[k];
      },
    };
    (globalThis as any).sessionStorage = {
      getItem: (k: string) => (k === 'xyberah_demo_mode' ? 'true' : null),
      setItem: () => undefined,
      removeItem: () => undefined,
    };
    (globalThis as any).window = {
      location: { search: '?demo=true', pathname: '/dashboard' },
    };

    const apiGetSpy = spyOn(api, 'get');
    spies.push(apiGetSpy);
    let fetchCalls = 0;
    globalThis.fetch = (async () => {
      fetchCalls++;
      return new Response('{}', { status: 401 });
    }) as typeof fetch;

    const ipResult = await enrichIP('203.0.113.10');
    const otxResult = await fetchOtxIndicator('203.0.113.10');

    expect(ipResult).toBeNull();
    expect(otxResult).toBeNull();
    expect(apiGetSpy).not.toHaveBeenCalled();
    expect(fetchCalls).toBe(0);
  });

  it('App.tsx guards enrichment queues against running in Public Demo mode', () => {
    const appSrc = fs
      .readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf-8')
      .replace(/\r\n/g, '\n');
    expect(appSrc).toContain('if (isPublicDemo()) {\n            enrichmentQueue.current = [];');
    expect(appSrc).toContain('if (isPublicDemo()) {\n            otxQueue.current = [];');
  });
});
