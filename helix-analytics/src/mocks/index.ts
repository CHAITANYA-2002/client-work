// ─────────────────────────────────────────────────────────────────────────
// Helix demo mode — installs the mock API adapter onto every axios instance
// the app uses, and seeds a demo session so the app opens straight in.
//
// Importing this module (done first in main.tsx) turns the whole app into a
// self-contained demo: no MySQL, no Stripe, no backend.
// ─────────────────────────────────────────────────────────────────────────

import type { AxiosInstance, AxiosRequestConfig } from 'axios';
import MockAdapter from 'axios-mock-adapter';
import { handleRequest } from './handlers';

import sharedApi from '../services/api';
import analyticsApi from '../api/analytics';
import dashboardApi from '../api/dashboard';

function toSearchParams(config: AxiosRequestConfig, urlQuery: URLSearchParams): URLSearchParams {
  const params = new URLSearchParams(urlQuery);
  const p = config.params as unknown;
  if (p instanceof URLSearchParams) p.forEach((v, k) => params.set(k, v));
  else if (p && typeof p === 'object') Object.entries(p as Record<string, unknown>).forEach(([k, v]) => { if (v != null) params.set(k, String(v)); });
  return params;
}

function adapt(config: AxiosRequestConfig): [number, unknown] {
  const method = (config.method || 'get').toString();
  const base = (config.baseURL || '').replace(/\/+$/, '');
  const rawUrl = config.url || '';
  const full = /^https?:\/\//.test(rawUrl) ? rawUrl : `${base}/${rawUrl.replace(/^\/+/, '')}`;
  const u = new URL(full, 'http://helix.local');
  // Normalize: drop a leading "/api" segment so both axios baseURL styles map
  // to the same path space the router expects.
  const path = u.pathname.replace(/^\/api(?=\/|$)/, '') || '/';
  const query = toSearchParams(config, u.searchParams);
  const reply = handleRequest(method, path, query, config.data);
  return [reply.status ?? 200, reply.body];
}

function install(instance: AxiosInstance): void {
  const mock = new MockAdapter(instance, { delayResponse: 120, onNoMatch: 'passthrough' });
  mock.onAny().reply((config) => adapt(config));
}

let installed = false;
export function installHelixMocks(): void {
  if (installed) return;
  installed = true;
  [sharedApi, analyticsApi, dashboardApi].forEach(install);
}

/** Seed a demo super-admin session so the app opens straight onto the dashboard. */
export function seedDemoSession(): void {
  try {
    if (!localStorage.getItem('auth_token')) {
      localStorage.setItem('auth_token', 'demo-token-helix');
      localStorage.setItem('auth_user', JSON.stringify({ id: 1, name: 'Demo Admin', email: 'admin@helixapi.com', role: 'super_admin' }));
    }
  } catch { /* ignore */ }
}
