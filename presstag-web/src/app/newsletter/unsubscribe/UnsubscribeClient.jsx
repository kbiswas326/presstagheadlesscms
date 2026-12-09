'use client';
// Asks for one click before unsubscribing, so mail scanners that open every
// link don't unsubscribe people by accident.

import { useState } from 'react';
import { fetchWithTenant } from '@/lib/fetchWithTenant';

export default function UnsubscribeClient({ token }) {
  const [state, setState] = useState(token ? 'ask' : 'invalid');
  const [message, setMessage] = useState('');

  const confirm = async () => {
    setState('busy');
    try {
      const res = await fetchWithTenant('/newsletter/unsubscribe', {
        method: 'POST',
        cache: 'no-store',
        body: JSON.stringify({ token }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Could not unsubscribe right now. Please try again.');
      setMessage(data?.email ? `${data.email} will no longer receive our newsletter.` : 'You will no longer receive our newsletter.');
      setState('done');
    } catch (err) {
      setMessage(err?.message || 'Could not unsubscribe right now. Please try again.');
      setState('error');
    }
  };

  if (state === 'invalid') {
    return <p className="text-gray-700">This unsubscribe link is not complete. Please use the link from the bottom of our email.</p>;
  }
  if (state === 'done') {
    return <p role="status" className="text-gray-800">You are unsubscribed. {message}</p>;
  }
  return (
    <div>
      <p className="text-gray-700 mb-5">Do you want to stop receiving our newsletter?</p>
      <button
        type="button"
        onClick={confirm}
        disabled={state === 'busy'}
        className="px-5 py-2.5 rounded-lg text-white font-semibold disabled:opacity-60"
        style={{ backgroundColor: 'var(--primary-color)' }}
      >
        {state === 'busy' ? 'Unsubscribing…' : 'Unsubscribe'}
      </button>
      {state === 'error' ? <p role="alert" className="mt-3 text-red-600 text-sm">{message}</p> : null}
    </div>
  );
}
