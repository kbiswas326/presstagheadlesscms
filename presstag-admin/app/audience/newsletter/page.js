'use client';
// Audience > Newsletter: everyone who signed up on the website, CSV export,
// what was sent, the Resend sync, the thank-you email and pop-up, and the
// email sending settings.

import { useCallback, useEffect, useState } from 'react';
import { Download, Plus, Search, Trash2, Save, Loader, RefreshCw, Link2 } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { useUser } from '../../context/UserContext';
import { normalizeRole } from '../../../utils/permissions';
import { newsletterApi, formatWhen } from '../../../lib/distribution';
import { useAudienceStyles, PageHeader, Stat } from '../../../components/AudienceUI';

const LIMIT = 50;

const sourceLabel = (src) => {
  const v = String(src || '');
  if (!v) return '—';
  if (v === 'admin') return 'Added in admin';
  if (v === 'resend') return 'Added in Resend';
  const popup = v.startsWith('popup:');
  const path = popup ? v.slice(6) : v;
  const where = path === '/' ? 'Home page' : path;
  return popup ? `Pop-up on ${where}` : where;
};

export default function NewsletterPage() {
  const ui = useAudienceStyles();
  const { user } = useUser();
  const isAdmin = normalizeRole(user?.role) === 'admin';

  const [data, setData] = useState({ items: [], total: 0, counts: {} });
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [campaigns, setCampaigns] = useState([]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [subs, c] = await Promise.all([
        newsletterApi.subscribers({ page, limit: LIMIT, status, search: query }),
        newsletterApi.campaigns(),
      ]);
      setData(subs);
      setCampaigns(c.items || []);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [page, status, query]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const t = setTimeout(() => { setPage(1); setQuery(search.trim()); }, 400);
    return () => clearTimeout(t);
  }, [search]);

  const add = async (e) => {
    e.preventDefault();
    try {
      await newsletterApi.addSubscriber(newEmail);
      toast.success('Subscriber added');
      setNewEmail('');
      load();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const toggle = async (s) => {
    try {
      await newsletterApi.setStatus(s._id, s.status === 'subscribed' ? 'unsubscribed' : 'subscribed');
      load();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const remove = async (s) => {
    if (!window.confirm(`Delete ${s.email} from the list? This can't be undone.`)) return;
    try {
      await newsletterApi.remove(s._id);
      load();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const pages = Math.max(1, Math.ceil((data.total || 0) / LIMIT));

  return (
    <div className={ui.page}>
      <div className="max-w-6xl mx-auto">
        <PageHeader title="Newsletter">
          People who signed up with the newsletter box on the website. To email a story to them, open Posts &gt; Published, click the ⋮ menu of a post and choose &quot;Push, email &amp; social&quot;.
        </PageHeader>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
          <Stat label="Subscribed" value={data.counts?.subscribed} />
          <Stat label="Unsubscribed" value={data.counts?.unsubscribed} />
          <Stat label="Emails sent" value={campaigns.length} />
        </div>

        <div className={`${ui.card} mb-8`}>
          <div className="flex flex-wrap items-center gap-3 mb-4">
            <div className="relative flex-1 min-w-[200px]">
              <Search size={16} className={`absolute left-3 top-1/2 -translate-y-1/2 ${ui.muted}`} />
              <input className={`${ui.input} pl-9`} placeholder="Search email" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <select className={ui.input.replace('w-full ', 'w-auto ')} value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
              <option value="">Everyone</option>
              <option value="subscribed">Subscribed</option>
              <option value="unsubscribed">Unsubscribed</option>
            </select>
            <button type="button" className={ui.secondary} onClick={() => newsletterApi.exportCsv({ status, search: query }).catch((err) => toast.error(err.message))}>
              <Download size={16} /> Export CSV
            </button>
          </div>
          <form onSubmit={add} className="flex flex-wrap gap-2 mb-4">
            <input type="email" required className={`${ui.input} flex-1 min-w-[200px]`} placeholder="Add an email by hand" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} />
            <button type="submit" className={ui.secondary}><Plus size={16} /> Add</button>
          </form>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className={`text-left border-b text-xs uppercase tracking-wide [&_th]:font-semibold ${ui.border} ${ui.muted}`}>
                  <th className="py-2 pr-4 font-medium">Email</th>
                  <th className="py-2 pr-4 font-medium">Status</th>
                  <th className="py-2 pr-4 font-medium">Signed up on</th>
                  <th className="py-2 pr-4 font-medium">Date</th>
                  <th className="py-2 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading && !data.items.length ? (
                  <tr><td colSpan={5} className="py-8 text-center"><Loader className="inline animate-spin" size={18} /></td></tr>
                ) : null}
                {!loading && !data.items.length ? (
                  <tr><td colSpan={5} className={`py-8 text-center ${ui.muted}`}>No subscribers yet.</td></tr>
                ) : null}
                {data.items.map((s) => (
                  <tr key={s._id} className={`border-b ${ui.border} ${ui.row}`}>
                    <td className="py-2 pr-4 break-all">{s.email}</td>
                    <td className="py-2 pr-4">
                      <span className={`px-2 py-0.5 rounded text-xs font-semibold ${s.status === 'subscribed' ? 'bg-green-100 text-green-800' : 'bg-gray-200 text-gray-700'}`}>{s.status}</span>
                    </td>
                    <td className={`py-2 pr-4 ${ui.muted} break-all`}>{sourceLabel(s.source)}</td>
                    <td className={`py-2 pr-4 ${ui.muted} whitespace-nowrap`}>{formatWhen(s.createdAt)}</td>
                    <td className="py-2 text-right whitespace-nowrap">
                      <button type="button" className={`${ui.link} text-xs mr-3`} onClick={() => toggle(s)}>{s.status === 'subscribed' ? 'Unsubscribe' : 'Resubscribe'}</button>
                      <button type="button" className="text-red-600 hover:text-red-700 align-middle" onClick={() => remove(s)} aria-label={`Delete ${s.email}`}><Trash2 size={15} /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {pages > 1 ? (
            <div className="flex items-center gap-2 mt-4 text-sm">
              <button type="button" className={ui.secondary} disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
              <span className={ui.muted}>Page {page} of {pages}</span>
              <button type="button" className={ui.secondary} disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button>
            </div>
          ) : null}
        </div>

        {campaigns.length ? (
          <div className={`${ui.card} mb-8`}>
            <h2 className="text-xl font-bold mb-4">Sent emails</h2>
            <ul className="space-y-2 text-sm">
              {campaigns.map((c) => (
                <li key={c._id} className={`border-b pb-2 ${ui.border}`}>
                  <a href={c.url} target="_blank" rel="noreferrer" className={ui.link}>{c.subject || c.postTitle}</a>
                  <span className={ui.muted}> · {formatWhen(c.createdAt)} · {c.status} · {c.sent} of {c.recipients}{c.failed ? ` · ${c.failed} failed` : ''}{c.sentBy ? ` · by ${c.sentBy}` : ''}</span>
                  {c.lastError ? <p className="text-red-600 text-xs mt-1">{c.lastError}</p> : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <EmailSettings isAdmin={isAdmin} />
      </div>
    </div>
  );
}

function EmailSettings({ isAdmin }) {
  const ui = useAudienceStyles();
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    newsletterApi.settings().then(setForm).catch((err) => toast.error(err.message));
  }, []);

  if (!form) return null;
  return (
    <>
      <ResendSyncCard isAdmin={isAdmin} settings={form} onChange={setForm} />
      <ReaderMessagesCard isAdmin={isAdmin} settings={form} onChange={setForm} />
      <SendingCard isAdmin={isAdmin} form={form} setForm={setForm} saving={saving} setSaving={setSaving} />
    </>
  );
}

function SendingCard({ isAdmin, form, setForm, saving, setSaving }) {
  const ui = useAudienceStyles();
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const next = await newsletterApi.saveSettings({ apiKey: form.apiKey, fromEmail: form.fromEmail, fromName: form.fromName, replyTo: form.replyTo });
      setForm(next);
      toast.success('Email settings saved');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save} className={ui.card}>
      <h2 className="text-xl font-bold">Email sending</h2>
      <p className={`mt-1 mb-5 text-sm ${ui.muted}`}>
        Newsletters go out through Resend from your site&apos;s own address, for example newsletter@sportzpoint.com. Its domain must be verified in Resend (Resend &gt; Domains); until it is, emails go out from {form.platformFromEmail} with your site&apos;s name as the sender.
        {' '}Right now emails are sent from <strong>{form.sendingFrom}</strong>.
        {form.ready ? '' : ' Sending is not ready yet: a Resend API key is missing.'}
      </p>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className={ui.label} htmlFor="em-key">Resend API key</label>
          <input id="em-key" className={ui.input} disabled={!isAdmin} value={form.apiKey || ''} onChange={set('apiKey')} placeholder={form.apiKeySource === 'server' ? 'Using the key set on the server' : 're_…'} autoComplete="off" />
          <p className={`mt-1 text-xs ${ui.muted}`}>{form.apiKeySource === 'server' ? 'The server already has a key (RESEND_API_KEY). Leave this empty to use it.' : form.apiKeySource === 'admin' ? 'Saved. Type a new key to replace it.' : 'No key yet.'}</p>
        </div>
        <div>
          <label className={ui.label} htmlFor="em-from">From address</label>
          <input id="em-from" type="email" className={ui.input} disabled={!isAdmin} value={form.fromEmail || ''} onChange={set('fromEmail')} placeholder="newsletter@yourdomain.com" />
          <p className={`mt-1 text-xs ${form.fromEmailStatus === 'not_verified' ? 'text-amber-600' : ui.muted}`}>
            {!form.fromEmail ? `Not set: using ${form.platformFromEmail}.`
              : form.fromEmailStatus === 'verified' ? 'Domain verified in Resend.'
              : form.fromEmailStatus === 'not_verified' ? `This domain is not verified in Resend yet, so ${form.platformFromEmail} is used until it is.`
              : 'Could not check this domain with Resend.'}
          </p>
        </div>
        <div>
          <label className={ui.label} htmlFor="em-name">From name</label>
          <input id="em-name" className={ui.input} disabled={!isAdmin} value={form.fromName || ''} onChange={set('fromName')} placeholder="Sportz Point" />
        </div>
        <div>
          <label className={ui.label} htmlFor="em-reply">Reply-to address <span className={ui.muted}>(optional)</span></label>
          <input id="em-reply" type="email" className={ui.input} disabled={!isAdmin} value={form.replyTo || ''} onChange={set('replyTo')} />
        </div>
      </div>
      {isAdmin ? (
        <button type="submit" className={`${ui.primary} mt-5`} disabled={saving}>{saving ? <Loader size={16} className="animate-spin" /> : <Save size={16} />} Save</button>
      ) : <p className={`mt-4 text-sm ${ui.muted}`}>Only admins can change these settings.</p>}
    </form>
  );
}

function ResendSyncCard({ isAdmin, settings, onChange }) {
  const ui = useAudienceStyles();
  const [busy, setBusy] = useState('');
  const sync = settings.resendSync || {};

  // While copying runs, refresh now and then so the numbers move.
  useEffect(() => {
    if (!sync.running) return undefined;
    const t = setTimeout(() => { newsletterApi.settings().then(onChange).catch(() => {}); }, 4000);
    return () => clearTimeout(t);
  }, [sync.running, sync.pending, onChange]);

  const run = async (kind) => {
    setBusy(kind);
    try {
      const next = kind === 'connect' ? await newsletterApi.connectResend() : await newsletterApi.syncResend();
      onChange(next);
      toast.success(kind === 'connect' ? 'Connected to Resend. Copying subscribers now.' : 'Sync started');
    } catch (err) {
      toast.error(err.message, { duration: 8000 });
      newsletterApi.settings().then(onChange).catch(() => {});
    } finally {
      setBusy('');
    }
  };

  return (
    <div className={`${ui.card} mb-8`}>
      <h2 className="text-xl font-bold">Sync with Resend</h2>
      <p className={`mt-1 mb-4 text-sm ${ui.muted}`}>
        Every subscriber is copied into a Resend segment for this site the moment they sign up, so you can write your daily emails in Resend &gt; Broadcasts and send them to that segment.
        Readers who unsubscribe, here or from a Broadcast, are taken off on both sides.
      </p>
      {sync.connected ? (
        <div className="text-sm space-y-1">
          <p>
            <span className="text-green-600 font-semibold">Connected.</span>{' '}
            In Resend, send Broadcasts to the segment <strong>{sync.segmentName || 'this site’s newsletter segment'}</strong>
            <span className={ui.muted}> (id {sync.segmentId})</span>.
          </p>
          <p className={ui.muted}>
            {sync.webhook ? 'Unsubscribes in Resend come back here automatically.' : 'Unsubscribes in Resend are not coming back yet: connect again to set that up.'}
            {sync.connectedAt ? ` Connected ${formatWhen(sync.connectedAt)}.` : ''}
          </p>
          <p className={sync.failing ? 'text-amber-600' : ui.muted}>
            {sync.pending
              ? `${sync.pending} subscriber${sync.pending === 1 ? '' : 's'} waiting to be copied${sync.running ? ' (copying now…)' : ''}.${sync.failing ? ` ${sync.failing} failed last time.` : ''}`
              : 'Everyone is copied across.'}
          </p>
          {sync.failing && sync.lastFailure ? <p className="text-xs text-red-600">{sync.lastFailure}</p> : null}
        </div>
      ) : (
        <p className="text-sm">
          Not connected yet.
          {sync.lastError ? <span className="block mt-1 text-red-600">{sync.lastError}</span> : null}
        </p>
      )}
      <div className="flex flex-wrap gap-2 mt-4">
        {isAdmin ? (
          <button type="button" className={sync.connected ? ui.secondary : ui.primary} disabled={!!busy || !settings.ready} onClick={() => run('connect')}>
            {busy === 'connect' ? <Loader size={16} className="animate-spin" /> : <Link2 size={16} />} {sync.connected ? 'Connect again' : 'Connect to Resend'}
          </button>
        ) : null}
        {sync.connected && sync.pending ? (
          <button type="button" className={ui.secondary} disabled={!!busy || sync.running} onClick={() => run('sync')}>
            {busy === 'sync' ? <Loader size={16} className="animate-spin" /> : <RefreshCw size={16} />} Sync now
          </button>
        ) : null}
      </div>
      {!settings.ready ? <p className={`mt-2 text-xs ${ui.muted}`}>Add a Resend API key below first.</p> : null}
    </div>
  );
}

function ReaderMessagesCard({ isAdmin, settings, onChange }) {
  const ui = useAudienceStyles();
  const [form, setForm] = useState(() => ({
    welcomeEnabled: settings.welcomeEnabled,
    welcomeSubject: settings.welcomeSubject || '',
    welcomeMessage: settings.welcomeMessage || '',
    popupEnabled: settings.popupEnabled,
    popupTitle: settings.popupTitle || '',
    popupText: settings.popupText || '',
    emailLogoUrl: settings.emailLogoUrl || '',
  }));
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      onChange(await newsletterApi.saveSettings(form));
      toast.success('Saved');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save} className={`${ui.card} mb-8`}>
      <h2 className="text-xl font-bold">Sign-up pop-up and emails</h2>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-4">
        <div>
          <label className="flex items-center gap-2 font-semibold">
            <input type="checkbox" checked={!!form.popupEnabled} disabled={!isAdmin} onChange={set('popupEnabled')} />
            Invite readers with a pop-up
          </label>
          <p className={`mt-1 mb-3 text-xs ${ui.muted}`}>
            A small box in the corner, shown once a reader is halfway down a page or 25 seconds in. Never to subscribers; after &quot;No thanks&quot; it stays away for a week, then a month. Changes reach the site within 5 minutes.
          </p>
          <label className={ui.label} htmlFor="pp-title">Heading</label>
          <input id="pp-title" className={ui.input} disabled={!isAdmin} value={form.popupTitle} onChange={set('popupTitle')} placeholder={settings.defaultPopupTitle} maxLength={150} />
          <label className={`${ui.label} mt-3`} htmlFor="pp-text">Text</label>
          <textarea id="pp-text" rows={2} className={ui.input} disabled={!isAdmin} value={form.popupText} onChange={set('popupText')} placeholder={settings.defaultPopupText} maxLength={1000} />
        </div>
        <div>
          <label className="flex items-center gap-2 font-semibold">
            <input type="checkbox" checked={!!form.welcomeEnabled} disabled={!isAdmin} onChange={set('welcomeEnabled')} />
            Send a thank-you email to new subscribers
          </label>
          <p className={`mt-1 mb-3 text-xs ${ui.muted}`}>Goes out right after someone signs up on the site, from the address below.</p>
          <label className={ui.label} htmlFor="wl-subject">Subject</label>
          <input id="wl-subject" className={ui.input} disabled={!isAdmin} value={form.welcomeSubject} onChange={set('welcomeSubject')} placeholder={`Welcome to the ${settings.fromName || 'site'} newsletter`} maxLength={150} />
          <label className={`${ui.label} mt-3`} htmlFor="wl-msg">Message</label>
          <textarea id="wl-msg" rows={3} className={ui.input} disabled={!isAdmin} value={form.welcomeMessage} onChange={set('welcomeMessage')} placeholder={settings.defaultWelcomeMessage} maxLength={1000} />
        </div>
      </div>
      <div className="mt-6">
        <p className="font-semibold">Email header</p>
        <p className={`mt-1 mb-3 text-xs ${ui.muted}`}>
          Every email (thank-you and newsletters) starts with your site&apos;s logo on its brand colour, both taken from Customization &gt; Branding.
          To use a different logo in emails only, paste the https:// address of a PNG or JPG below. A light logo works best on the colour band.
        </p>
        <div className="rounded-lg overflow-hidden border max-w-[600px]" style={{ borderColor: 'rgba(0,0,0,0.1)' }}>
          <div style={{ background: settings.primaryColor || '#111', padding: '18px 20px', color: '#fff', fontWeight: 700, fontSize: 20 }}>
            {settings.emailLogoPreview
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={settings.emailLogoPreview} alt={settings.siteName || 'Logo'} style={{ height: 36, width: 'auto', maxWidth: 260, display: 'block' }} />
              : (settings.siteName || 'Your site')}
          </div>
        </div>
        <p className={`mt-1 text-xs ${ui.muted}`}>
          {settings.emailLogoPreview ? (settings.emailLogoFromBranding ? 'Using the logo from Branding.' : 'Using the email logo below.') : 'No logo found in Branding, so the site name is shown.'}
        </p>
        <label className={`${ui.label} mt-3`} htmlFor="em-logo">Email logo address <span className={ui.muted}>(optional)</span></label>
        <input id="em-logo" className={ui.input} disabled={!isAdmin} value={form.emailLogoUrl} onChange={set('emailLogoUrl')} placeholder="Leave empty to use the logo from Branding" />
      </div>
      {isAdmin ? (
        <button type="submit" className={`${ui.primary} mt-5`} disabled={saving}>{saving ? <Loader size={16} className="animate-spin" /> : <Save size={16} />} Save</button>
      ) : null}
    </form>
  );
}
