'use client';
// Audience > Push notifications: how many readers opted in, the website's
// opt-in prompt, and what was sent.

import { useEffect, useState } from 'react';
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

        <form onSubmit={save} className={`${ui.card} mb-8`}>
          <h2 className="text-xl font-bold">Ask readers on the website</h2>
          <p className={`mt-1 mb-5 text-sm ${ui.muted}`}>
            A small box at the bottom of the page asks first-time readers whether they want notifications, a few seconds after the page loads. &quot;Not now&quot; hides it for a week; after that a small bell button stays in the bottom corner so readers can turn notifications on whenever they like. It never shows at the same time as the newsletter pop-up. New subscribers to the newsletter are also offered alerts.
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
                  <span className={ui.muted}> · {formatWhen(c.createdAt)} · delivered to {c.sent} of {c.recipients}{c.removed ? ` · ${c.removed} turned off` : ''}{c.failed ? ` · ${c.failed} failed` : ''}{c.sentBy ? ` · by ${c.sentBy}` : ''}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </div>
  );
}
