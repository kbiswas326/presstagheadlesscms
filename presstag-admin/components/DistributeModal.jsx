'use client';
// "Distribute" for one published post: send a push notification, send it as
// a newsletter, or share it on the site's social accounts. Every send needs a
// second click to confirm, and the history for the post is shown underneath.

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Bell, Mail, Share2, X as Close, Loader, CheckCircle2, AlertCircle, ExternalLink } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { useTheme } from '../app/context/ThemeContext';
import { useUser } from '../app/context/UserContext';
import { newsletterApi, pushApi, socialApi, formatWhen } from '../lib/distribution';

const TABS = [
  { id: 'push', label: 'Push notification', icon: Bell },
  { id: 'newsletter', label: 'Newsletter', icon: Mail },
  { id: 'social', label: 'Social media', icon: Share2 },
];

export default function DistributeModal({ post, initialTab = 'push', onClose }) {
  const { isDark } = useTheme();
  const [tab, setTab] = useState(initialTab);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose?.(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  if (!post) return null;
  const ui = styles(isDark);

  return (
    <div className="fixed inset-0 z-[100] flex items-start sm:items-center justify-center bg-black/50 p-4 overflow-y-auto" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose?.(); }}>
      <div className={`w-full max-w-2xl rounded-2xl shadow-xl ${ui.panel}`} role="dialog" aria-modal="true" aria-label="Distribute post">
        <div className={`flex items-start justify-between gap-4 px-6 pt-5 pb-4 border-b ${ui.border}`}>
          <div className="min-w-0">
            <p className={`text-xs font-semibold uppercase tracking-wide ${ui.muted}`}>Distribute</p>
            <h2 className="mt-1 text-lg font-bold leading-snug line-clamp-2">{post.title}</h2>
          </div>
          <button type="button" onClick={onClose} className={`p-2 rounded-lg ${ui.hover}`} aria-label="Close"><Close size={18} /></button>
        </div>
        <div className={`flex gap-1 px-4 pt-3 border-b ${ui.border}`}>
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`flex items-center gap-2 px-3 py-2 text-sm font-medium border-b-2 -mb-px ${tab === id ? 'border-blue-600 text-blue-600' : `border-transparent ${ui.muted}`}`}
            >
              <Icon size={16} /> {label}
            </button>
          ))}
        </div>
        <div className="px-6 py-5">
          {tab === 'push' ? <PushTab post={post} ui={ui} /> : null}
          {tab === 'newsletter' ? <NewsletterTab post={post} ui={ui} /> : null}
          {tab === 'social' ? <SocialTab post={post} ui={ui} /> : null}
        </div>
      </div>
    </div>
  );
}

const styles = (isDark) => ({
  panel: isDark ? 'bg-gray-800 text-gray-100' : 'bg-white text-slate-900',
  border: isDark ? 'border-gray-700' : 'border-slate-200',
  muted: isDark ? 'text-gray-400' : 'text-slate-500',
  hover: isDark ? 'hover:bg-gray-700' : 'hover:bg-slate-100',
  input: `w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 ${isDark ? 'bg-gray-900 border-gray-700 text-gray-100' : 'bg-white border-slate-300 text-slate-900'}`,
  label: `block text-sm font-medium mb-1 ${isDark ? 'text-gray-300' : 'text-slate-700'}`,
  box: `rounded-lg border p-3 text-sm ${isDark ? 'border-gray-700 bg-gray-900/40' : 'border-slate-200 bg-slate-50'}`,
  primary: 'inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60',
  secondary: `inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-semibold disabled:opacity-60 ${isDark ? 'border-gray-600 hover:bg-gray-700' : 'border-slate-300 hover:bg-slate-50'}`,
  danger: 'inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60',
});

// Two-step button: first click asks, second click sends.
function ConfirmSend({ ui, label, question, busy, disabled, onConfirm }) {
  const [asking, setAsking] = useState(false);
  if (busy) return <button type="button" className={ui.primary} disabled><Loader size={16} className="animate-spin" /> Sending…</button>;
  if (!asking) return <button type="button" className={ui.primary} disabled={disabled} onClick={() => setAsking(true)}>{label}</button>;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-sm font-medium">{question}</span>
      <button type="button" className={ui.danger} onClick={() => { setAsking(false); onConfirm(); }}>Yes, send</button>
      <button type="button" className={ui.secondary} onClick={() => setAsking(false)}>Cancel</button>
    </div>
  );
}

function History({ ui, title, items, render }) {
  if (!items?.length) return null;
  return (
    <div className="mt-6">
      <h3 className={`text-xs font-semibold uppercase tracking-wide mb-2 ${ui.muted}`}>{title}</h3>
      <ul className="space-y-2">
        {items.map((item) => <li key={String(item._id || item.createdAt)} className={ui.box}>{render(item)}</li>)}
      </ul>
    </div>
  );
}

/* ---------- push ---------- */

function PushTab({ post, ui }) {
  const [stats, setStats] = useState(null);
  const [history, setHistory] = useState([]);
  const [title, setTitle] = useState(post.title || '');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const [s, h] = await Promise.all([pushApi.stats(), pushApi.campaigns(post._id)]);
      setStats(s);
      setHistory(h.items || []);
    } catch (err) {
      setError(err.message);
    }
  }, [post._id]);

  useEffect(() => { load(); }, [load]);

  const send = async () => {
    setBusy(true);
    setError('');
    try {
      const { campaign } = await pushApi.send({ postId: post._id, title, body, force: history.length > 0 });
      toast.success(`Notification sent to ${campaign.sent} of ${campaign.recipients} subscribers`);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const count = stats?.subscribers ?? null;
  return (
    <div>
      <p className={`text-sm mb-4 ${ui.muted}`}>
        {count === null ? 'Loading subscribers…' : count === 1 ? '1 reader has turned on notifications.' : `${count} readers have turned on notifications.`}
        {' '}Tapping the notification opens this article.
      </p>
      <label className={ui.label} htmlFor="push-title">Title</label>
      <input id="push-title" className={ui.input} value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />
      <label className={`${ui.label} mt-3`} htmlFor="push-body">Text <span className={ui.muted}>(optional, the article summary is used when empty)</span></label>
      <textarea id="push-body" className={ui.input} rows={3} maxLength={200} value={body} onChange={(e) => setBody(e.target.value)} />
      {error ? <p className="mt-3 text-sm text-red-600 flex items-center gap-1"><AlertCircle size={14} /> {error}</p> : null}
      <div className="mt-4">
        <ConfirmSend
          ui={ui}
          busy={busy}
          disabled={!count || !title.trim()}
          label={history.length ? 'Send again' : 'Send notification'}
          question={history.length ? `Already sent ${history.length}×. Send again to ${count}?` : `Send to ${count} ${count === 1 ? 'reader' : 'readers'}?`}
          onConfirm={send}
        />
      </div>
      <History
        ui={ui}
        title="Sent for this post"
        items={history}
        render={(c) => (
          <span>{formatWhen(c.createdAt)} · delivered to {c.sent} of {c.recipients}{c.removed ? ` · ${c.removed} turned off and removed` : ''}{c.failed ? ` · ${c.failed} failed` : ''}{c.sentBy ? ` · by ${c.sentBy}` : ''}</span>
        )}
      />
    </div>
  );
}

/* ---------- newsletter ---------- */

function NewsletterTab({ post, ui }) {
  const { user } = useUser();
  const [settings, setSettings] = useState(null);
  const [count, setCount] = useState(null);
  const [history, setHistory] = useState([]);
  const [subject, setSubject] = useState(post.title || '');
  const [intro, setIntro] = useState('');
  const [testEmail, setTestEmail] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  useEffect(() => { if (user?.email && !testEmail) setTestEmail(user.email); }, [user?.email]); // eslint-disable-line react-hooks/exhaustive-deps

  const load = useCallback(async () => {
    try {
      const [s, subs, h] = await Promise.all([
        newsletterApi.settings(),
        newsletterApi.subscribers({ status: 'subscribed', limit: 1 }),
        newsletterApi.campaigns(post._id),
      ]);
      setSettings(s);
      setCount(subs.counts?.subscribed ?? 0);
      setHistory(h.items || []);
    } catch (err) {
      setError(err.message);
    }
  }, [post._id]);

  useEffect(() => { load(); }, [load]);

  // While a send is running, refresh its numbers every few seconds.
  useEffect(() => {
    if (!history.some((c) => c.status === 'sending')) return undefined;
    const t = setTimeout(load, 3000);
    return () => clearTimeout(t);
  }, [history, load]);

  const sendTest = async () => {
    setBusy('test');
    setError('');
    try {
      await newsletterApi.send({ postId: post._id, subject, intro, testEmail });
      toast.success(`Test email sent to ${testEmail}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy('');
    }
  };

  const sendAll = async () => {
    setBusy('all');
    setError('');
    try {
      await newsletterApi.send({ postId: post._id, subject, intro, force: history.length > 0 });
      toast.success('Sending started');
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy('');
    }
  };

  if (settings && !settings.ready) {
    return (
      <div className={ui.box}>
        Email sending isn&apos;t set up yet: add the Resend API key in{' '}
        <Link href="/audience/newsletter" className="text-blue-600 underline">Newsletter settings</Link>.
      </div>
    );
  }

  return (
    <div>
      <p className={`text-sm mb-4 ${ui.muted}`}>
        {count === null ? 'Loading subscribers…' : `${count} ${count === 1 ? 'subscriber' : 'subscribers'}.`}
        {settings?.sendingFrom ? ` Sent from ${settings.sendingFrom}.` : ''}
      </p>
      <label className={ui.label} htmlFor="nl-subject">Subject</label>
      <input id="nl-subject" className={ui.input} value={subject} maxLength={200} onChange={(e) => setSubject(e.target.value)} />
      <label className={`${ui.label} mt-3`} htmlFor="nl-intro">Intro <span className={ui.muted}>(optional, shown above the article)</span></label>
      <textarea id="nl-intro" className={ui.input} rows={3} maxLength={2000} value={intro} onChange={(e) => setIntro(e.target.value)} />

      <div className="mt-4 flex flex-wrap items-end gap-2">
        <div className="flex-1 min-w-[200px]">
          <label className={ui.label} htmlFor="nl-test">Send a test to</label>
          <input id="nl-test" type="email" className={ui.input} value={testEmail} onChange={(e) => setTestEmail(e.target.value)} />
        </div>
        <button type="button" className={ui.secondary} disabled={!!busy || !testEmail || !subject.trim()} onClick={sendTest}>
          {busy === 'test' ? <Loader size={16} className="animate-spin" /> : null} Send test
        </button>
      </div>

      {error ? <p className="mt-3 text-sm text-red-600 flex items-center gap-1"><AlertCircle size={14} /> {error}</p> : null}
      <div className="mt-4">
        <ConfirmSend
          ui={ui}
          busy={busy === 'all'}
          disabled={!count || !subject.trim() || !!busy}
          label={history.length ? 'Send again to subscribers' : 'Send to subscribers'}
          question={history.length ? `Already sent. Email all ${count} again?` : `Email ${count} ${count === 1 ? 'subscriber' : 'subscribers'} now?`}
          onConfirm={sendAll}
        />
      </div>
      <History
        ui={ui}
        title="Sent for this post"
        items={history}
        render={(c) => (
          <span className="flex items-center gap-2">
            {c.status === 'sending' ? <Loader size={14} className="animate-spin" /> : c.status === 'sent' ? <CheckCircle2 size={14} className="text-green-600" /> : <AlertCircle size={14} className="text-red-600" />}
            {formatWhen(c.createdAt)} · {c.status === 'sending' ? 'sending' : 'sent'} {c.sent} of {c.recipients}{c.failed ? ` · ${c.failed} failed` : ''}{c.lastError ? ` (${c.lastError})` : ''}{c.sentBy ? ` · by ${c.sentBy}` : ''}
          </span>
        )}
      />
    </div>
  );
}

/* ---------- social ---------- */

function SocialTab({ post, ui }) {
  const [channels, setChannels] = useState(null);
  const [chosen, setChosen] = useState([]);
  const [message, setMessage] = useState(post.title || '');
  const [history, setHistory] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [last, setLast] = useState(null);

  const load = useCallback(async () => {
    try {
      const [s, h] = await Promise.all([socialApi.settings(), socialApi.history(post._id)]);
      setChannels(s.channels || {});
      setHistory(h.items || []);
      setChosen((prev) => (prev.length ? prev : Object.entries(s.channels || {}).filter(([, c]) => c.enabled && c.ready).map(([k]) => k)));
    } catch (err) {
      setError(err.message);
    }
  }, [post._id]);

  useEffect(() => { load(); }, [load]);

  const usable = Object.entries(channels || {}).filter(([, c]) => c.enabled && c.ready);

  const share = async () => {
    setBusy(true);
    setError('');
    setLast(null);
    try {
      const { share: record } = await socialApi.share({ postId: post._id, channels: chosen, message });
      setLast(record);
      const ok = Object.values(record.results).filter((r) => r.ok).length;
      const total = Object.keys(record.results).length;
      if (ok === total) toast.success('Shared'); else toast.error(`${total - ok} of ${total} channels failed`);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (channels && !usable.length) {
    return (
      <div className={ui.box}>
        No social accounts are connected yet. Connect Facebook, X, LinkedIn or Reddit in{' '}
        <Link href="/audience/social" className="text-blue-600 underline">Social sharing settings</Link>.
      </div>
    );
  }

  const Results = ({ results }) => (
    <ul className="mt-1 space-y-1">
      {Object.entries(results || {}).map(([k, r]) => (
        <li key={k} className="flex items-start gap-2">
          {r.ok ? <CheckCircle2 size={14} className="mt-0.5 text-green-600 shrink-0" /> : <AlertCircle size={14} className="mt-0.5 text-red-600 shrink-0" />}
          <span><strong>{channels?.[k]?.label || k}</strong>{r.ok ? (r.url ? <> · <a href={r.url} target="_blank" rel="noreferrer" className="text-blue-600 underline inline-flex items-center gap-1">view post <ExternalLink size={12} /></a></> : ' · posted') : ` · ${r.error}`}</span>
        </li>
      ))}
    </ul>
  );

  return (
    <div>
      <p className={ui.label}>Share to</p>
      <div className="flex flex-wrap gap-3 mb-4">
        {usable.map(([key, c]) => (
          <label key={key} className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm cursor-pointer ${ui.border}`}>
            <input type="checkbox" checked={chosen.includes(key)} onChange={(e) => setChosen((prev) => (e.target.checked ? [...prev, key] : prev.filter((x) => x !== key)))} />
            {c.label}{key === 'reddit' && c.subreddit ? ` (r/${c.subreddit.replace(/^\/?r\//i, '')})` : ''}
          </label>
        ))}
      </div>
      <label className={ui.label} htmlFor="social-msg">Post text</label>
      <textarea id="social-msg" className={ui.input} rows={4} maxLength={2000} value={message} onChange={(e) => setMessage(e.target.value)} />
      <p className={`mt-1 text-xs ${ui.muted}`}>The article link is added automatically. X shortens the text to fit 280 characters. Reddit uses the article title.</p>
      {error ? <p className="mt-3 text-sm text-red-600 flex items-center gap-1"><AlertCircle size={14} /> {error}</p> : null}
      <div className="mt-4">
        <ConfirmSend
          ui={ui}
          busy={busy}
          disabled={!chosen.length || !message.trim()}
          label="Share now"
          question={`Post to ${chosen.map((k) => channels?.[k]?.label || k).join(', ')}?`}
          onConfirm={share}
        />
      </div>
      {last ? <div className={`mt-4 ${ui.box}`}><Results results={last.results} /></div> : null}
      <History
        ui={ui}
        title="Shared from this post"
        items={history}
        render={(h) => (<div><span className={ui.muted}>{formatWhen(h.createdAt)}{h.sentBy ? ` · by ${h.sentBy}` : ''}</span><Results results={h.results} /></div>)}
      />
    </div>
  );
}
