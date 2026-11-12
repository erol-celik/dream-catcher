import { Capacitor } from '@capacitor/core';
import { publicApi, setRefreshHandler } from '../api/axios';

const KEYS = {
  token: 'dream_token',
  userId: 'dream_userId',
  guestToken: 'dream_guest_token',
  deviceId: 'dream_device_id',
};

const APP_VERSION = '1.0.0';

let inFlight = null;

function deviceFingerprint() {
  let id = localStorage.getItem(KEYS.deviceId);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(KEYS.deviceId, id);
  }
  return id;
}

function platform() {
  const name = Capacitor.getPlatform();
  if (name === 'android') return 'ANDROID';
  if (name === 'ios') return 'IOS';
  return 'WEB';
}

async function register() {
  try {
    const { data } = await publicApi.post('/users/guest', {
      deviceFingerprint: deviceFingerprint(),
      platform: platform(),
      appVersion: APP_VERSION,
    });
    localStorage.setItem(KEYS.token, data.token);
    localStorage.setItem(KEYS.guestToken, data.guestToken);
    localStorage.setItem(KEYS.userId, String(data.userId));
    return true;
  } catch {
    return false;
  }
}

async function exchangeGuestToken() {
  const guestToken = localStorage.getItem(KEYS.guestToken);
  if (!guestToken) {
    localStorage.removeItem(KEYS.token);
    return register();
  }
  try {
    const { data } = await publicApi.post('/auth/guest-token', { guestToken });
    localStorage.setItem(KEYS.token, data.token);
    return true;
  } catch (error) {
    if (error.response?.status === 404) {
      // The server no longer knows this guest: start a new session.
      localStorage.removeItem(KEYS.token);
      localStorage.removeItem(KEYS.guestToken);
      localStorage.removeItem(KEYS.userId);
      return register();
    }
    return false;
  }
}

function once(task) {
  if (!inFlight) {
    inFlight = task().finally(() => {
      inFlight = null;
    });
  }
  return inFlight;
}

export const AuthSession = {
  hasToken() {
    return Boolean(localStorage.getItem(KEYS.token));
  },

  /** Makes sure a token exists, registering a guest when needed. Never throws. */
  ensure() {
    if (this.hasToken()) return Promise.resolve(true);
    return once(() => (localStorage.getItem(KEYS.guestToken) ? exchangeGuestToken() : register()));
  },

  /** Replaces an expired token. Never throws. */
  refresh() {
    return once(exchangeGuestToken);
  },
};

setRefreshHandler(() => AuthSession.refresh());
