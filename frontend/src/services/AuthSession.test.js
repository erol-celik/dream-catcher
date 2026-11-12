import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../api/axios', () => ({
  default: {},
  publicApi: { post: vi.fn() },
  setRefreshHandler: vi.fn(),
}));

import { publicApi } from '../api/axios';
import { AuthSession } from './AuthSession';

const guestResponse = { data: { userId: 7, guestToken: 'guest-abc', token: 'jwt-1', freeTrialAvailable: true } };

beforeEach(() => {
  publicApi.post.mockReset();
});

describe('AuthSession.ensure', () => {
  it('registers a guest with the contract the backend expects', async () => {
    publicApi.post.mockResolvedValue(guestResponse);

    expect(await AuthSession.ensure()).toBe(true);

    const [url, body] = publicApi.post.mock.calls[0];
    expect(url).toBe('/users/guest');
    expect(body.platform).toBe('WEB');
    expect(body.deviceFingerprint).toMatch(/^[0-9a-f-]{36}$/);
    expect(body.appVersion).toEqual(expect.any(String));
    expect(localStorage.getItem('dream_token')).toBe('jwt-1');
    expect(localStorage.getItem('dream_guest_token')).toBe('guest-abc');
    expect(localStorage.getItem('dream_userId')).toBe('7');
    expect(localStorage.getItem('dream_device_id')).toBe(body.deviceFingerprint);
  });

  it('does nothing when a token already exists', async () => {
    localStorage.setItem('dream_token', 'jwt-0');
    expect(await AuthSession.ensure()).toBe(true);
    expect(publicApi.post).not.toHaveBeenCalled();
  });

  it('returns false instead of throwing when offline', async () => {
    publicApi.post.mockRejectedValue(new Error('Network Error'));
    expect(await AuthSession.ensure()).toBe(false);
    expect(AuthSession.hasToken()).toBe(false);
  });

  it('reuses the device fingerprint on a later attempt', async () => {
    publicApi.post.mockRejectedValueOnce(new Error('Network Error')).mockResolvedValueOnce(guestResponse);
    await AuthSession.ensure();
    await AuthSession.ensure();
    expect(publicApi.post.mock.calls[0][1].deviceFingerprint).toBe(publicApi.post.mock.calls[1][1].deviceFingerprint);
  });

  it('shares one registration between concurrent callers', async () => {
    publicApi.post.mockResolvedValue(guestResponse);
    await Promise.all([AuthSession.ensure(), AuthSession.ensure()]);
    expect(publicApi.post).toHaveBeenCalledTimes(1);
  });
});

describe('AuthSession.refresh', () => {
  it('exchanges the guest token for a new JWT', async () => {
    localStorage.setItem('dream_token', 'expired');
    localStorage.setItem('dream_guest_token', 'guest-abc');
    publicApi.post.mockResolvedValue({ data: { token: 'jwt-2', userId: 7 } });

    expect(await AuthSession.refresh()).toBe(true);

    expect(publicApi.post).toHaveBeenCalledWith('/auth/guest-token', { guestToken: 'guest-abc' });
    expect(localStorage.getItem('dream_token')).toBe('jwt-2');
  });

  it('registers again when the server no longer knows the guest', async () => {
    localStorage.setItem('dream_token', 'expired');
    localStorage.setItem('dream_guest_token', 'gone');
    publicApi.post
      .mockRejectedValueOnce({ response: { status: 404 } })
      .mockResolvedValueOnce(guestResponse);

    expect(await AuthSession.refresh()).toBe(true);
    expect(publicApi.post.mock.calls[1][0]).toBe('/users/guest');
    expect(localStorage.getItem('dream_token')).toBe('jwt-1');
  });

  it('keeps the session untouched when the network is down', async () => {
    localStorage.setItem('dream_token', 'expired');
    localStorage.setItem('dream_guest_token', 'guest-abc');
    publicApi.post.mockRejectedValue(new Error('Network Error'));

    expect(await AuthSession.refresh()).toBe(false);
    expect(localStorage.getItem('dream_guest_token')).toBe('guest-abc');
  });
});
