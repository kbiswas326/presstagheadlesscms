// Addresses with broken percent-encoding ("/cricket/abc%", "/a%ZZb") can't be
// decoded, and the app answered them with a server error (500). worker.js
// answers them "not found" (404) before the app sees them.
export function hasBadPercentEncoding(pathname) {
  try {
    decodeURIComponent(String(pathname || ''));
    return false;
  } catch {
    return true;
  }
}
