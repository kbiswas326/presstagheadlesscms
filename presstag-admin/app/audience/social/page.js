'use client';
// Audience > Social sharing: connect the site's Facebook Page, X, LinkedIn
// page and Reddit account, and see what was shared.

import { useEffect, useState } from 'react';
import { Save, Loader, CheckCircle2, AlertCircle } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { useUser } from '../../context/UserContext';
import { normalizeRole } from '../../../utils/permissions';
import { socialApi, formatWhen } from '../../../lib/distribution';
import { useAudienceStyles, PageHeader } from '../../../components/AudienceUI';

const FIELDS = {
  facebook: {
    help: 'Posts go to a Facebook Page (Facebook does not allow apps to post on personal profiles). In Meta for Developers, create an app, add the Pages permissions pages_manage_posts and pages_read_engagement, and get a long-lived Page access token for your Page.',
    fields: [
      { key: 'pageId', label: 'Page ID' },
      { key: 'accessToken', label: 'Page access token', secret: true },
    ],
  },
  x: {
    help: 'In the X developer portal, open your app, set its permissions to "Read and write", then generate the access token and secret for the account that should post. A paid X API plan may be needed to post.',
    fields: [
      { key: 'apiKey', label: 'API key (consumer key)', secret: true },
      { key: 'apiSecret', label: 'API key secret', secret: true },
      { key: 'accessToken', label: 'Access token', secret: true },
      { key: 'accessSecret', label: 'Access token secret', secret: true },
    ],
  },
  linkedin: {
    help: 'Posts go to a LinkedIn company page. Create an app in the LinkedIn developer portal, get the Community Management API product, and make an access token with the w_organization_social permission for an admin of the page. Tokens last 60 days. The page ID is the number in the page admin address (linkedin.com/company/12345678/admin).',
    fields: [
      { key: 'author', label: 'Company page ID' },
      { key: 'accessToken', label: 'Access token', secret: true },
      { key: 'version', label: 'API version (optional, YYYYMM)', placeholder: '202609' },
    ],
  },
  reddit: {
    help: 'Posts a link to one subreddit. Reddit now approves each app before it can use the API, so ask Reddit for access first, then create a "script" app at reddit.com/prefs/apps for the account that should post.',
    fields: [
      { key: 'subreddit', label: 'Subreddit', placeholder: 'r/yoursubreddit' },
      { key: 'clientId', label: 'App ID' },
      { key: 'clientSecret', label: 'App secret', secret: true },
      { key: 'username', label: 'Reddit username' },
      { key: 'password', label: 'Reddit password', secret: true },
    ],
  },
};

export default function SocialPage() {
  const ui = useAudienceStyles();
  const { user } = useUser();
  const isAdmin = normalizeRole(user?.role) === 'admin';
  const [channels, setChannels] = useState(null);
  const [history, setHistory] = useState([]);
  const [saving, setSaving] = useState('');

  useEffect(() => {
    Promise.all([socialApi.settings(), socialApi.history()])
      .then(([s, h]) => { setChannels(s.channels || {}); setHistory(h.items || []); })
      .catch((err) => toast.error(err.message));
  }, []);

  const update = (key, field, value) => setChannels((prev) => ({ ...prev, [key]: { ...prev[key], [field]: value } }));

  const save = async (key, extra = {}) => {
    setSaving(key);
    try {
      const { channels: next } = await socialApi.saveSettings({ [key]: { ...channels[key], ...extra } });
      setChannels(next);
      toast.success(`${next[key].label} saved`);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving('');
    }
  };

  return (
    <div className={ui.page}>
      <div className="max-w-5xl mx-auto">
        <PageHeader title="Social sharing">
          Connect the site&apos;s accounts once. Then share any published post from Posts &gt; Published, ⋮ menu, &quot;Push, email &amp; social&quot;. Keys are kept on the server and are never shown again in full.
        </PageHeader>

        {!channels ? <Loader className="animate-spin" /> : (
          <div className="space-y-6 mb-8">
            {Object.entries(FIELDS).map(([key, def]) => {
              const c = channels[key] || {};
              return (
                <form key={key} className={ui.card} onSubmit={(e) => { e.preventDefault(); save(key); }}>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="text-xl font-bold">{c.label || key}</h2>
                    <span className={`inline-flex items-center gap-1 text-sm ${c.ready ? 'text-green-600' : ui.muted}`}>
                      {c.ready ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />} {c.ready ? (c.enabled ? 'Connected and on' : 'Connected, switched off') : 'Not connected'}
                    </span>
                  </div>
                  <p className={`mt-1 mb-5 text-sm ${ui.muted}`}>{def.help}</p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {def.fields.map((f) => (
                      <div key={f.key}>
                        <label className={ui.label} htmlFor={`${key}-${f.key}`}>{f.label}</label>
                        <input
                          id={`${key}-${f.key}`}
                          className={ui.input}
                          type={f.secret ? 'password' : 'text'}
                          autoComplete="off"
                          disabled={!isAdmin}
                          value={c[f.key] || ''}
                          placeholder={f.secret && c[f.key] ? '' : f.placeholder || ''}
                          onFocus={(e) => { if (f.secret && String(c[f.key] || '').startsWith('••••')) { update(key, f.key, ''); e.target.placeholder = 'Leave empty to keep the saved value'; } }}
                          onChange={(e) => update(key, f.key, e.target.value)}
                        />
                      </div>
                    ))}
                  </div>
                  <label className="mt-4 flex items-center gap-2 text-sm">
                    <input type="checkbox" disabled={!isAdmin} checked={Boolean(c.enabled)} onChange={(e) => update(key, 'enabled', e.target.checked)} />
                    Offer this account when sharing
                  </label>
                  {isAdmin ? (
                    <div className="mt-5 flex flex-wrap gap-2">
                      <button type="submit" className={ui.primary} disabled={saving === key}>{saving === key ? <Loader size={16} className="animate-spin" /> : <Save size={16} />} Save</button>
                      {c.ready ? (
                        <button type="button" className={ui.secondary} onClick={() => { if (window.confirm(`Remove the saved ${c.label} keys?`)) save(key, { clear: true }); }}>Remove keys</button>
                      ) : null}
                    </div>
                  ) : <p className={`mt-4 text-sm ${ui.muted}`}>Only admins can change accounts.</p>}
                </form>
              );
            })}
          </div>
        )}

        {history.length ? (
          <div className={ui.card}>
            <h2 className="text-xl font-bold mb-4">Recent shares</h2>
            <ul className="space-y-3 text-sm">
              {history.map((h) => (
                <li key={h._id} className={`border-b pb-2 ${ui.border}`}>
                  <a href={h.url} target="_blank" rel="noreferrer" className={ui.link}>{h.postTitle}</a>
                  <span className={ui.muted}> · {formatWhen(h.createdAt)}{h.sentBy ? ` · by ${h.sentBy}` : ''}</span>
                  <ul className="mt-1">
                    {Object.entries(h.results || {}).map(([k, r]) => (
                      <li key={k} className={r.ok ? 'text-green-700' : 'text-red-600'}>
                        {channels?.[k]?.label || k}: {r.ok ? (r.url ? <a href={r.url} target="_blank" rel="noreferrer" className="underline">posted</a> : 'posted') : r.error}
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </div>
  );
}
