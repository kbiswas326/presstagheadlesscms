self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    try {
      data = { title: 'New update', body: event.data ? event.data.text() : '' };
    } catch {
      data = { title: 'New update', body: '' };
    }
  }

  const title = data.title || 'New update';
  const options = {
    body: data.body || '',
    icon: data.icon || data.image || '/favicon.ico',
    badge: data.badge || '/favicon.ico',
    image: data.image || undefined,
    data: {
      url: data.url || '/',
      postId: data.postId || '',
      type: data.type || '',
      campaignId: data.campaignId || '',
      clickUrl: data.clickUrl || '',
    },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification?.data || {};
  const url = data.url || '/';
  // Count the click for the editors' stats (which notification was opened).
  const report = (async () => {
    if (!data.clickUrl || !data.campaignId) return;
    try {
      const sub = await self.registration.pushManager.getSubscription();
      await fetch(data.clickUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ campaignId: data.campaignId, endpoint: sub ? sub.endpoint : '' }),
        keepalive: true,
      });
    } catch {}
  })();
  event.waitUntil(report);
  event.waitUntil((async () => {
    const allClients = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    const existing = allClients.find((c) => c.url && c.url.includes(self.location.origin));
    if (existing) {
      try {
        await existing.focus();
        existing.navigate(url);
        return;
      } catch {}
    }
    await clients.openWindow(url);
  })());
});
