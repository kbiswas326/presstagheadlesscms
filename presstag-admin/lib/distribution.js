// lib/distribution.js
// Admin calls for the newsletter, push notifications and social sharing.

import { getTenantId } from './api';

const BASE = '/api/backend';

const headers = (json = true) => {
  const token = typeof window !== 'undefined' ? localStorage.getItem('token') : '';
  return {
    ...(json ? { 'Content-Type': 'application/json' } : {}),
    Authorization: token ? `Bearer ${token}` : '',
    'x-tenant-id': getTenantId(),
  };
};

// Returns the JSON body. Throws an Error with the backend's message, and
// .status / .data so callers can react to 409 "already sent".
const call = async (method, path, body) => {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: headers(body !== undefined),
    body: body !== undefined ? JSON.stringify(body) : undefined,
    cache: 'no-store',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data?.error || data?.message || `Request failed (HTTP ${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
};

const qs = (params) => {
  const p = new URLSearchParams();
  Object.entries(params || {}).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') p.set(k, String(v));
  });
  const s = p.toString();
  return s ? `?${s}` : '';
};

export const newsletterApi = {
  subscribers: (params) => call('GET', `/newsletter/subscribers${qs(params)}`),
  addSubscriber: (email) => call('POST', '/newsletter/subscribers', { email }),
  setStatus: (id, status) => call('PATCH', `/newsletter/subscribers/${id}`, { status }),
  remove: (id) => call('DELETE', `/newsletter/subscribers/${id}`),
  exportCsv: async (params) => {
    const res = await fetch(`${BASE}/newsletter/subscribers/export${qs(params)}`, { headers: headers(false), cache: 'no-store' });
    if (!res.ok) throw new Error(`Export failed (HTTP ${res.status})`);
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `newsletter-subscribers-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
  settings: () => call('GET', '/newsletter/settings'),
  saveSettings: (values) => call('PUT', '/newsletter/settings', values),
  connectResend: () => call('POST', '/newsletter/resend/connect', {}),
  syncResend: () => call('POST', '/newsletter/resend/sync', {}),
  send: (body) => call('POST', '/newsletter/send', body),
  campaigns: (postId) => call('GET', `/newsletter/campaigns${qs({ postId })}`),
};

export const pushApi = {
  stats: () => call('GET', '/push/stats'),
  subscribers: (params) => call('GET', `/push/subscribers${qs(params)}`),
  saveSettings: (values) => call('PUT', '/push/settings', values),
  send: (body) => call('POST', '/push/send', body),
  campaigns: (postId) => call('GET', `/push/campaigns${qs({ postId })}`),
};

export const socialApi = {
  settings: () => call('GET', '/social/settings'),
  saveSettings: (channels) => call('PUT', '/social/settings', { channels }),
  share: (body) => call('POST', '/social/share', body),
  history: (postId) => call('GET', `/social/history${qs({ postId })}`),
};

export const formatWhen = (value) => {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};
