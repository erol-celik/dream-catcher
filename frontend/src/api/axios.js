import axios from 'axios';

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8080/api/v1';

const defaults = {
  baseURL: API_BASE_URL,
  headers: { 'Content-Type': 'application/json' },
};

/** Client without auth handling, for endpoints that issue tokens. */
export const publicApi = axios.create(defaults);

const api = axios.create(defaults);

let refreshHandler = null;

/** Registers the function used to obtain a fresh token after a 401. */
export function setRefreshHandler(handler) {
  refreshHandler = handler;
}

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('dream_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;
    if (error.response?.status === 401 && original && !original._retried && refreshHandler) {
      original._retried = true;
      if (await refreshHandler()) {
        return api(original);
      }
    }
    return Promise.reject(error);
  }
);

export default api;
