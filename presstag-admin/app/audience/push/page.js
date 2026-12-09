'use client';
// Audience > Push notifications: who opted in (device, browser, when), the
// website's opt-in prompt, and what was sent and opened.

import { useCallback, useEffect, useState } from 'react';
import { Save, Loader } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { useUser } from '../../context/UserContext';
import { normalizeRole } from '../../../utils/permissions';
import { pushApi, formatWhen } from '../../../lib/distribution';
import { useAudienceStyles, PageHeader, Stat } from '../../../components/AudienceUI';

export default function PushPage() {
  const ui = useAudienceStyles();
  const { user } = useUser();
  const isAdmin = normalizeRole(user?.role) === 'admin';
  const [stats, setStats] = useState(null);
  const [campaigns, setCampaigns] = useState([]);
  const [promptEnabled, setPromptEnabled] = useState(true);
  const [promptText, setPromptText] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    Promise.all([pushApi.stats(), pushApi.campaigns()])
      .then(([s, c]) => {
        setStats(s);
        setPromptEnabled(s.promptEnabled !== false);
        setPromptText(s.promptText || '');
        setCampaigns(c.items || []);
      })
      .catch((err) => toast.error(err.message));
  }, []);

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await pushApi.saveSettings({ promptEnabled, promptText });
      toast.success('Saved');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={ui.page}>
      <div className="max-w-5xl mx-auto">
        <PageHeader title="Push notifications">
          Readers who allow notifications on the website get one when you send a story. To send, open Posts &gt; Published, click the ⋮ menu of a post and choose &quot;Push, email &amp; social&quot;.
        </PageHeader>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-8">
          <Stat label="Readers with notifications on" value={stats?.subscribers} />
          <Stat label="Notifications sent" value={stats ? campaigns.length : null} />
        </div>

        <PushReaders />

        <form onSubmit={save} className={`${ui.card} mb-8`}>
          <h2 className="text-xl font-bold">Ask readers on the website</h2>
          <p className={`mt-1 mb-5 text-sm ${ui.muted}`}>
            On iPhone and iPad, sites can only send notifications after the reader adds them to the Home Screen, so Safari readers get a short card showing how. Everyone else gets a small box at the bottom of the page. It asks first-time readers whether they want notifications, a few seconds after the page loads. &quot;Not now&quot; hides it for a week; after that a small bell button stays in the bottom corner so readers can turn notifications on whenever they like. It never shows at the same time as the newsletter pop-up. New subscribers to the newsletter are also offered alerts.
          </p>
          <label className="flex items-center gap-2 text-sm mb-4">
            <input type="checkbox" checked={promptEnabled} disabled={!isAdmin} onChange={(e) => setPromptEnabled(e.target.checked)} />
            Show the box and the bell
          </label>
          <label className={ui.label} htmlFor="push-text">Text in the box</label>
          <input id="push-text" className={ui.input} maxLength={200} disabled={!isAdmin} value={promptText} onChange={(e) => setPromptText(e.target.value)} placeholder="Get a notification when we publish big stories." />
          {isAdmin ? (
            <button type="submit" className={`${ui.primary} mt-5`} disabled={saving}>{saving ? <Loader size={16} className="animate-spin" /> : <Save size={16} />} Save</button>
          ) : <p className={`mt-4 text-sm ${ui.muted}`}>Only admins can change this.</p>}
        </form>

        {campaigns.length ? (
          <div className={ui.card}>
            <h2 className="text-xl font-bold mb-4">Sent notifications</h2>
            <ul className="space-y-2 text-sm">
              {campaigns.map((c) => (
                <li key={c._id} className={`border-b pb-2 ${ui.border}`}>
                  <a href={c.url} target="_blank" rel="noreferrer" className={ui.link}>{c.title}</a>
                  <span className={ui.muted}> · {formatWhen(c.createdAt)} · delivered to {c.sent} of {c.recipients}{typeof c.clicks === 'number' ? ` · ${c.clicks} opened` : ''}{c.removed ? ` · ${c.removed} turned off` : ''}{c.failed ? ` · ${c.failed} failed` : ''}{c.sentBy ? ` · by ${c.sentBy}` : ''}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </div>
  );
}

const FILTERS = [
  { id: 'on', label: 'Notifications on' },
  { id: 'off', label: 'Turned off' },
  { id: 'all', label: 'Everyone' },
];

function PushReaders() {
  const ui = useAudienceStyles();
  const [status, setStatus] = useState('on');
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);

  const load = useCallback(() => {
    pushApi.subscribers({ status, page, limit: 50 }).then(setData).catch((err) => toast.error(err.message));
  }, [status, page]);
  useEffect(() => { load(); }, [load]);

  const pages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;
  const chips = (list) => (list || []).map((x) => `${x.name} ${x.count}`).join(' · ') || '—';

  return (
    <div className={`${ui.card} mb-8`}>
      <h2 className="text-xl font-bold">Readers</h2>
      <p className={`mt-1 mb-4 text-sm ${ui.muted}`}>
        Everyone who allowed notifications on the website. Readers who later turn them off, or whose browser drops them, stay in the list as &quot;Turned off&quot;.
      </p>
      {data ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-4 text-sm">
          <div><span className={ui.muted}>Devices: </span>{chips(data.byDevice)}</div>
          <div><span className={ui.muted}>Systems: </span>{chips(data.byOs)}</div>
          <div><span className={ui.muted}>Browsers: </span>{chips(data.byBrowser)}</div>
        </div>
      ) : null}
      <div className="flex flex-wrap gap-2 mb-4">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            className={status === f.id ? ui.primary : ui.secondary}
            onClick={() => { setStatus(f.id); setPage(1); }}
          >
            {f.label}{data?.counts && f.id !== 'all' ? ` (${data.counts[f.id]})` : ''}
          </button>
        ))}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className={`text-left border-b text-xs uppercase tracking-wide [&_th]:font-semibold ${ui.border} ${ui.muted}`}>
              <th className="py-2 pr-4">Device</th>
              <th className="py-2 pr-4">Browser</th>
              <th className="py-2 pr-4">Turned on</th>
              <th className="py-2 pr-4">Where</th>
              <th className="py-2 pr-4">Last notification</th>
              <th className="py-2 pr-4">Opened</th>
              <th className="py-2">Status</th>
            </tr>
          </thead>
          <tbody>
            {!data ? (
              <tr><td colSpan={7} className={`py-4 ${ui.muted}`}>Loading…</td></tr>
            ) : !data.items.length ? (
              <tr><td colSpan={7} className={`py-4 ${ui.muted}`}>Nobody here yet.</td></tr>
            ) : data.items.map((r) => (
              <tr key={r._id} className={`border-b ${ui.border}`}>
                <td className="py-2 pr-4 whitespace-nowrap">{r.device} · {r.os}{r.installed ? ' (Home Screen)' : ''}</td>
                <td className="py-2 pr-4 whitespace-nowrap">{r.browser}</td>
                <td className={`py-2 pr-4 whitespace-nowrap ${ui.muted}`}>{formatWhen(r.createdAt)}</td>
                <td className={`py-2 pr-4 break-all ${ui.muted}`}>{r.page ? (r.page === '/' ? 'Home page' : r.page) : '—'}</td>
                <td className={`py-2 pr-4 whitespace-nowrap ${ui.muted}`}>{r.lastSentAt ? formatWhen(r.lastSentAt) : '—'}{r.received ? ` (${r.received} in all)` : ''}</td>
                <td className={`py-2 pr-4 ${ui.muted}`}>{r.clicks || 0}</td>
                <td className="py-2 whitespace-nowrap">
                  {r.allowed === false
                    ? <span className="text-amber-600">Off{r.removedAt ? ` since ${formatWhen(r.removedAt)}` : ''}</span>
                    : <span className="text-green-600">On</span>}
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
  );
}
