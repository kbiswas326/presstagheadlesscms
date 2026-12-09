'use client';
// Shared look for the Audience pages (Newsletter, Push notifications, Social sharing).

import { useTheme } from '../app/context/ThemeContext';

export function useAudienceStyles() {
  const { isDark } = useTheme();
  return {
    isDark,
    page: `min-h-screen p-4 sm:p-8 ${isDark ? 'bg-gray-900 text-white' : 'bg-gray-50 text-gray-900'}`,
    card: `p-6 rounded-xl border shadow-sm ${isDark ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'}`,
    input: `w-full px-3 py-2 rounded-lg border text-sm outline-none focus:ring-2 focus:ring-blue-500 ${isDark ? 'bg-gray-700 border-gray-600 text-white' : 'bg-gray-50 border-gray-200 text-gray-900'}`,
    label: `block text-sm font-medium mb-1 ${isDark ? 'text-gray-300' : 'text-gray-700'}`,
    muted: isDark ? 'text-gray-400' : 'text-gray-600',
    border: isDark ? 'border-gray-700' : 'border-gray-200',
    row: isDark ? 'hover:bg-gray-700/40' : 'hover:bg-gray-50',
    primary: 'px-4 py-2 rounded-lg font-medium text-sm text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 inline-flex items-center gap-2',
    secondary: `px-4 py-2 rounded-lg font-medium text-sm border inline-flex items-center gap-2 disabled:opacity-60 ${isDark ? 'border-gray-600 hover:bg-gray-700' : 'border-gray-300 hover:bg-gray-100'}`,
    link: 'text-blue-600 hover:underline',
  };
}

export function PageHeader({ title, children }) {
  const ui = useAudienceStyles();
  return (
    <div className="mb-8">
      <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
      {children ? <p className={`mt-2 ${ui.muted}`}>{children}</p> : null}
    </div>
  );
}

export function Stat({ label, value }) {
  const ui = useAudienceStyles();
  return (
    <div className={ui.card}>
      <p className={`text-sm font-medium ${ui.muted}`}>{label}</p>
      <p className="mt-2 text-3xl font-bold">{value ?? '…'}</p>
    </div>
  );
}
