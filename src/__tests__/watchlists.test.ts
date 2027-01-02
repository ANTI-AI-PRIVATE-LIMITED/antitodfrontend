import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import apiClient from '../../api/client';
import { watchlistService } from '../../api/services/watchlistService';
import { routeForView, viewForPath } from '../data/routes';

describe('03 Threat watchlists', () => {
  const spies: Array<{ mockRestore: () => void }> = [];
  afterEach(() => {
    while (spies.length) spies.pop()?.mockRestore();
  });

  test('the notification link opens the watchlist page', () => {
    expect(routeForView('watchlists')).toBe('/watchlists');
    expect(viewForPath('/watchlists')).toBe('watchlists');
  });

  test('service calls the watchlist endpoints and encodes the item id', async () => {
    const calls: string[] = [];
    for (const method of ['post', 'patch', 'delete'] as const) {
      spies.push(
        spyOn(apiClient, method).mockImplementation((async (url: string) => {
          calls.push(`${method} ${url}`);
          return { data: {} };
        }) as any),
      );
    }
    await watchlistService.add({ type: 'ip', value: '203.0.113.7', triggers: ['new_source'] });
    await watchlistService.updateTriggers('a/b', ['severity_change']);
    await watchlistService.remove('wl_1');
    expect(calls).toEqual([
      'post /AdminRoutes/watchlists',
      'patch /AdminRoutes/watchlists/a%2Fb',
      'delete /AdminRoutes/watchlists/wl_1',
    ]);
  });
});
