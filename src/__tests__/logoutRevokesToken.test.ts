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

const mockLocalStorage = new MockStorage();
const mockSessionStorage = new MockStorage();
(globalThis as any).localStorage = mockLocalStorage;
(globalThis as any).sessionStorage = mockSessionStorage;
if (!(globalThis as any).window) {
  (globalThis as any).window = globalThis;
}

import api from '../../api/client';
import { authService } from '../../api/services/authService';
import { AUTH_CONFIG, API_ENDPOINTS } from '../../config/config';

describe('VAPT-005: logout revokes the session token server-side, not just locally', () => {
  beforeEach(() => {
    mockLocalStorage.clear();
    mockSessionStorage.clear();
  });

  afterEach(() => {
    (api.post as any).mockRestore?.();
  });

  it('calls the backend logout endpoint with the current token before clearing local storage', () => {
    mockLocalStorage.setItem(AUTH_CONFIG.TOKEN_KEY, 'captured-token-123');
    const postSpy = spyOn(api, 'post').mockResolvedValue({ data: { message: 'Logged out' } } as any);

    authService.logout();

    expect(postSpy).toHaveBeenCalledTimes(1);
    const [url, , config] = postSpy.mock.calls[0];
    expect(url).toBe(API_ENDPOINTS.ADMIN_LOGOUT);
    expect((config as any).headers[AUTH_CONFIG.TOKEN_HEADER]).toBe('captured-token-123');

    // Local state is cleared regardless of whether the network call has resolved yet.
    expect(mockLocalStorage.getItem(AUTH_CONFIG.TOKEN_KEY)).toBeNull();
  });

  it('does not call the backend when there is no token to revoke', () => {
    const postSpy = spyOn(api, 'post').mockResolvedValue({ data: {} } as any);
    authService.logout();
    expect(postSpy).not.toHaveBeenCalled();
  });

  it('clears local storage even if the backend call fails (best effort, never blocks sign-out)', async () => {
    mockLocalStorage.setItem(AUTH_CONFIG.TOKEN_KEY, 'captured-token-456');
    spyOn(api, 'post').mockRejectedValue(new Error('network down'));

    expect(() => authService.logout()).not.toThrow();
    expect(mockLocalStorage.getItem(AUTH_CONFIG.TOKEN_KEY)).toBeNull();
    // let the rejected promise's .catch settle so it doesn't surface as an unhandled rejection
    await new Promise((r) => setTimeout(r, 0));
  });
});
