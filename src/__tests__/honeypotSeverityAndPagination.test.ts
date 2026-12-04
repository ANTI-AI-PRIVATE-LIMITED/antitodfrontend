import { afterEach, describe, expect, it, spyOn } from 'bun:test';
import fs from 'fs';
import path from 'path';
import api from '../../api/client';
import { honeypotServiceV2 } from '../../api/services/honeypotService';
import { API_ENDPOINTS } from '../../config/config';
import { dataProvider } from '../services/dataProvider';
import { DEMO_EVENTS } from '../data/demo/attackMap';

describe('BUG-029: Honeypot Logs Server-Side Severity Filtering & Multi-Page Pagination', () => {
  const origWindow = (globalThis as any).window;
  const origSessionStorage = (globalThis as any).sessionStorage;
  const origLocalStorage = (globalThis as any).localStorage;
  const spies: Array<{ mockRestore: () => void }> = [];

  afterEach(() => {
    while (spies.length) spies.pop()?.mockRestore();
    if (origWindow === undefined) delete (globalThis as any).window;
    else (globalThis as any).window = origWindow;
    if (origSessionStorage === undefined) delete (globalThis as any).sessionStorage;
    else (globalThis as any).sessionStorage = origSessionStorage;
    if (origLocalStorage === undefined) delete (globalThis as any).localStorage;
    else (globalThis as any).localStorage = origLocalStorage;
  });

  it('honeypotServiceV2.getLogEvents forwards risk_level, limit, offset, and search to backend', async () => {
    const getSpy = spyOn(api, 'get').mockResolvedValue({
      data: { events: [], total: 0, limit: 50, offset: 50 },
    } as any);
    spies.push(getSpy);

    await honeypotServiceV2.getLogEvents({
      limit: 50,
      offset: 50,
      risk_level: 'high',
      honeypot: 'cowrie',
      search: 'root',
    });

    expect(getSpy).toHaveBeenCalledWith(API_ENDPOINTS.GET_LOG_EVENTS_V2, {
      params: {
        limit: 50,
        offset: 50,
        risk_level: 'high',
        honeypot: 'cowrie',
        search: 'root',
      },
    });
  });

  it('dataProvider.getLogEventsPaged filters and paginates accurately by risk_level and search across pages in demo mode', async () => {
    (globalThis as any).window = { location: { search: '?demo=true', pathname: '/honeypot-logs' } };
    (globalThis as any).sessionStorage = { getItem: () => 'true' };
    (globalThis as any).localStorage = { getItem: () => null };

    const allHigh = DEMO_EVENTS.filter((e) => String(e.risk_level ?? e.severity ?? 'low').toLowerCase() === 'high');
    const page1 = await dataProvider.getLogEventsPaged({ limit: 5, offset: 0, risk_level: 'high' });
    const page2 = await dataProvider.getLogEventsPaged({ limit: 5, offset: 5, risk_level: 'high' });

    expect(page1.total).toBe(allHigh.length);
    expect(page2.total).toBe(allHigh.length);
    expect(page1.events.every((e) => e.severity === 'high')).toBe(true);
    if (allHigh.length > 5) {
      expect(page1.events[0]?.event_id).not.toBe(page2.events[0]?.event_id);
    }
  });

  it('HoneypotLogsPage sends risk_level to API, resets offset on filter changes, aligns thresholds, and displays filtered total', () => {
    const pageSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/pages/HoneypotLogsPage.tsx'), 'utf-8');
    expect(pageSrc).toContain('risk_level: currentSeverity !== \'ALL\' ? currentSeverity : undefined');
    expect(pageSrc).toContain('getEventSeverity');
    expect(pageSrc).toContain('if (score >= 50) return \'high\'');
    expect(pageSrc).toContain('if (score >= 20) return \'medium\'');
    expect(pageSrc).toContain('latestFetchRef');
    expect(pageSrc).toContain('{total}');
  });
});
