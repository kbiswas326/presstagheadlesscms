'use client';
// The newsletter signup form used by every template. It saves the address
// through the backend (/api/newsletter/subscribe). Look is set by the caller.

import { useState } from 'react';
import { fetchWithTenant } from '../lib/fetchWithTenant';
import { markNewsletterSubscribed } from '../lib/promptGate';

export default function NewsletterForm({
  className = 'mt-3 flex flex-col sm:flex-row gap-2',
  inputClass = '',
  buttonClass = '',
  buttonStyle,
  inputStyle,
  placeholder = 'Your email address',
  buttonLabel = 'Subscribe',
  label = 'Newsletter',
  messageClass = 'text-[13px]',
  source = '',
  autoFocus = false,
  onSuccess,
}) {
  const [email, setEmail] = useState('');
  const [state, setState] = useState('idle'); // idle | busy | done | error
  const [message, setMessage] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    if (state === 'busy') return;
    const form = e.currentTarget;
    setState('busy');
    setMessage('');
    try {
      const res = await fetchWithTenant('/newsletter/subscribe', {
        method: 'POST',
        cache: 'no-store',
        body: JSON.stringify({
          email,
          website: form.elements.website?.value || '',
          source: source || (typeof window !== 'undefined' ? window.location.pathname : ''),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Could not subscribe right now. Please try again.');
      setState('done');
      setMessage(data?.already ? 'You are already subscribed. Thank you!' : 'Thanks for subscribing!');
      setEmail('');
      markNewsletterSubscribed();
      if (onSuccess) onSuccess(data);
    } catch (err) {
      setState('error');
      setMessage(err?.message || 'Could not subscribe right now. Please try again.');
    }
  };

  return (
    <div>
      <form className={className} onSubmit={submit} aria-label={label} noValidate={false}>
        <input
          type="email"
          name="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder={placeholder}
          aria-label={placeholder}
          className={inputClass}
          style={inputStyle}
          disabled={state === 'busy'}
          autoFocus={autoFocus}
        />
        {/* Left empty by people; bots that fill it in are ignored. */}
        <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" defaultValue="" />
        <button type="submit" className={buttonClass} style={buttonStyle} disabled={state === 'busy'}>
          {state === 'busy' ? 'Subscribing…' : buttonLabel}
        </button>
      </form>
      {message ? (
        <p role="status" className={`mt-2 ${messageClass}`}>{message}</p>
      ) : null}
    </div>
  );
}
