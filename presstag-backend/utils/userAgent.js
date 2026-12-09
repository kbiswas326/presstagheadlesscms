// utils/userAgent.js
// Turns a browser's user-agent string into plain words for the admin:
// device type, operating system and browser. Rough on purpose.

const describeUserAgent = (raw) => {
  const ua = String(raw || '');
  let os = 'Other';
  if (/iPhone|iPod/.test(ua)) os = 'iPhone';
  else if (/iPad/.test(ua)) os = 'iPad';
  else if (/Android/.test(ua)) os = 'Android';
  else if (/Windows/.test(ua)) os = 'Windows';
  else if (/Mac OS X|Macintosh/.test(ua)) os = 'Mac';
  else if (/CrOS/.test(ua)) os = 'ChromeOS';
  else if (/Linux/.test(ua)) os = 'Linux';

  let browser = 'Other';
  if (/SamsungBrowser/.test(ua)) browser = 'Samsung Internet';
  else if (/Edg(A|iOS)?\//.test(ua)) browser = 'Edge';
  else if (/OPR\/|Opera/.test(ua)) browser = 'Opera';
  else if (/Firefox|FxiOS/.test(ua)) browser = 'Firefox';
  else if (/Chrome|CriOS/.test(ua)) browser = 'Chrome';
  else if (/Safari/.test(ua)) browser = 'Safari';

  let device = 'Desktop';
  if (os === 'iPad' || (/Android/.test(ua) && !/Mobile/.test(ua))) device = 'Tablet';
  else if (os === 'iPhone' || /Mobile/.test(ua)) device = 'Phone';

  return { device, os, browser };
};

module.exports = { describeUserAgent };
