import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test';

class MockStorage implements Storage {
  private store: Map<string, string> = new Map();
  get length(): number {
    return this.store.size;
  }
  clear(): void {
    this.store.clear();
  }
  getItem(key: string): string | null {
    return this.store.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.store.set(key, String(value));
  }
  removeItem(key: string): void {
    this.store.delete(key);
  }
  key(index: number): string | null {
    return Array.from(this.store.keys())[index] ?? null;
  }
}

const mockSessionStorage = new MockStorage();
(globalThis as any).sessionStorage = mockSessionStorage;
if (!(globalThis as any).window) {
  (globalThis as any).window = globalThis;
}

import api from '../../api/client';
import { API_ENDPOINTS } from '../../config/config';
import { getCampaignRef, trackCampaignPageview, trackCampaignSignup } from '../../api/services/campaignTracking';

// Only the `location` property is stubbed — the rest of `window` (shared with other test
// files via globalThis) is left untouched, so this never clobbers e.g. window.addEventListener.
(globalThis as any).window.location = { search: '' };
const setSearch = (search: string) => {
  (globalThis as any).window.location.search = search;
};

describe('campaign tracking beacons', () => {
  beforeEach(() => {
    mockSessionStorage.clear();
    setSearch('');
  });

  afterEach(() => {
    (api.post as any).mockRestore?.();
  });

  it('reads the campaign ref from the URL', () => {
    setSearch('?ref=product-hunt-launch&utm_source=producthunt');
    expect(getCampaignRef()).toBe('product-hunt-launch');
  });

  it('is null when there is no ref param (direct/organic traffic)', () => {
    setSearch('?foo=bar');
    expect(getCampaignRef()).toBeNull();
  });

  it('fires a pageview beacon with the slug and a session id', () => {
    setSearch('?ref=devhunt-launch');
    const postSpy = spyOn(api, 'post').mockResolvedValue({ data: {} } as any);

    trackCampaignPageview();

    expect(postSpy).toHaveBeenCalledTimes(1);
    const [url, body] = postSpy.mock.calls[0];
    expect(url).toBe(API_ENDPOINTS.TRACK_CAMPAIGN_EVENT);
    expect((body as any).slug).toBe('devhunt-launch');
    expect((body as any).eventType).toBe('pageview');
    expect(typeof (body as any).sessionId).toBe('string');
  });

  it('does not fire a pageview beacon when there is no ref', () => {
    const postSpy = spyOn(api, 'post').mockResolvedValue({ data: {} } as any);
    trackCampaignPageview();
    expect(postSpy).not.toHaveBeenCalled();
  });

  it('fires the pageview beacon at most once per slug per tab session', () => {
    setSearch('?ref=betalist-launch');
    const postSpy = spyOn(api, 'post').mockResolvedValue({ data: {} } as any);

    trackCampaignPageview();
    trackCampaignPageview();
    trackCampaignPageview();

    expect(postSpy).toHaveBeenCalledTimes(1);
  });

  it('fires a signup beacon tagged with the same session id as the pageview', () => {
    setSearch('?ref=fazier-launch');
    const postSpy = spyOn(api, 'post').mockResolvedValue({ data: {} } as any);

    trackCampaignPageview();
    trackCampaignSignup();

    expect(postSpy).toHaveBeenCalledTimes(2);
    const pageviewSessionId = (postSpy.mock.calls[0][1] as any).sessionId;
    const signupCall = postSpy.mock.calls[1];
    expect((signupCall[1] as any).eventType).toBe('signup');
    expect((signupCall[1] as any).sessionId).toBe(pageviewSessionId);
  });

  it('never throws when the backend call fails (best effort)', async () => {
    setSearch('?ref=appsumo-launch');
    spyOn(api, 'post').mockRejectedValue(new Error('network down'));

    expect(() => trackCampaignPageview()).not.toThrow();
    await new Promise((r) => setTimeout(r, 0));
  });

  it('retains campaign attribution in sessionStorage across internal navigation', () => {
    setSearch('?ref=hn-show');
    expect(getCampaignRef()).toBe('hn-show');

    // Simulate navigating to /login or /signup after query string is cleared
    setSearch('');
    expect(getCampaignRef()).toBe('hn-show');
  });
});
