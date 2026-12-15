// Fills the build-time site settings from wrangler.jsonc when they are not set.
//
// NEXT_PUBLIC_TENANT_ID and NEXT_PUBLIC_API_URL are written into the site's code
// when it is built. The Cloudflare build sets them, but a build on a PC
// (`npm run deploy`) did not, so the site fell back to the "presstag" tenant
// and a localhost API: PressTag branding and no articles (15 Dec 2026).
// wrangler.jsonc already names this Worker's tenant and API, so they are taken
// from there. Values set in the environment or a .env file still win.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

function readWranglerVars() {
  const file = fileURLToPath(new URL('./wrangler.jsonc', import.meta.url));
  const text = readFileSync(file, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')
    .replace(/,(\s*[}\]])/g, '$1');
  return JSON.parse(text).vars || {};
}

export function applySiteBuildEnv() {
  const vars = readWranglerVars();
  const tenant = String(vars.SITE_TENANT_ID || '').trim();
  const api = String(vars.SITE_API_URL || '').trim().replace(/\/+$/, '').replace(/\/api$/, '');

  const fill = (key, value) => {
    if (!String(process.env[key] || '').trim() && value) process.env[key] = value;
  };
  fill('NEXT_PUBLIC_TENANT_ID', tenant);
  fill('NEXT_PUBLIC_API_URL', api);

  const missing = ['NEXT_PUBLIC_TENANT_ID', 'NEXT_PUBLIC_API_URL'].filter(
    (key) => !String(process.env[key] || '').trim()
  );
  if (missing.length) {
    throw new Error(
      `Refusing to build the site without ${missing.join(' and ')}. ` +
        'Set them, or set SITE_TENANT_ID and SITE_API_URL in wrangler.jsonc.'
    );
  }
  if (/localhost|127\.0\.0\.1/.test(process.env.NEXT_PUBLIC_API_URL)) {
    throw new Error(`Refusing to build the site against a local API (${process.env.NEXT_PUBLIC_API_URL}).`);
  }
}