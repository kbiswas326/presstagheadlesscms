'use client';
// Shared look for the Audience pages (Newsletter, Push notifications, Social sharing).

import { useTheme } from '../app/context/ThemeContext';

export function useAudienceStyles() {
  const { isDark } = useTheme();
  return {
    isDark,
    page: `pt-2 pb-8 ${isDark ? 'text-white' : 'text-gray-900'}`,
    card: `p-5 rounded-xl border shadow-sm ${isDark ? 'bg-gray-900 border-white/10' : 'bg-white border-gray-200'}`,
    input: `w-full px-3 py-2 rounded-lg border text-sm shadow-sm outline-none focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 ${isDark ? 'bg-white/[0.04] border-white/10 text-white placeholder-gray-500' : 'bg-white border-gray-300 text-gray-900 placeholder-gray-400'}`,
    label: `block text-sm font-medium mb-1 ${isDark ? 'text-gray-300' : 'text-gray-700'}`,
    muted: isDark ? 'text-gray-400' : 'text-gray-500',
    border: isDark ? 'border-white/[0.06]' : 'border-gray-100',
    row: isDark ? 'hover:bg-white/[0.03]' : 'hover:bg-gray-50',
    primary: 'px-3.5 py-2 rounded-lg font-semibold text-sm text-white bg-blue-600 hover:bg-blue-700 shadow-sm disabled:opacity-60 inline-flex items-center gap-2 transition-colors',
    secondary: `px-3.5 py-2 rounded-lg font-semibold text-sm border shadow-sm inline-flex items-center gap-2 disabled:opacity-60 transition-colors ${isDark ? 'border-white/10 text-gray-200 hover:bg-white/[0.06]' : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50'}`,
    link: 'text-blue-600 hover:underline',
  };
}

export function PageHeader({ title, children }) {
  const ui = useAudienceStyles();
  return (
    <div className="mb-6">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      {children ? <p className={`mt-1.5 text-sm max-w-3xl ${ui.muted}`}>{children}</p> : null}
    </div>
  );
}

export function Stat({ label, value }) {
  const ui = useAudienceStyles();
  return (
    <div className={ui.card}>
      <p className={`text-sm font-medium ${ui.muted}`}>{label}</p>
      <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">{value ?? '…'}</p>
    </div>
  );
}
