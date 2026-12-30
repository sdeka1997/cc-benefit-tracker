import { existsSync, realpathSync } from 'node:fs';
import { delimiter, dirname, join } from 'node:path';
import { createRequire } from 'node:module';

const project = 'cc-benefit-tracker-7019c';
const apply = process.argv.includes('--apply');
const requested = process.argv.slice(2).filter(arg => arg !== '--apply');
const hosts = [...new Set(requested.length ? requested : ['localhost', '127.0.0.1'])];
if (hosts.some(host => host.length > 253 || !/^(localhost|(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)$/.test(host))) {
  throw new Error('Pass exact hostnames only, without a scheme, port, path, or wildcard.');
}

async function accessToken() {
  if (process.env.GOOGLE_ACCESS_TOKEN) return process.env.GOOGLE_ACCESS_TOKEN;
  const executable = (process.env.PATH ?? '').split(delimiter).map(dir => join(dir, 'firebase')).find(existsSync);
  if (!executable) throw new Error('Install firebase-tools and run firebase login, or supply GOOGLE_ACCESS_TOKEN.');
  // Reuse the installed CLI login; credentials stay in memory and are never printed.
  const cliRoot = dirname(dirname(realpathSync(executable)));
  const require = createRequire(import.meta.url);
  const auth = require(join(cliRoot, 'auth.js'));
  const account = auth.getGlobalDefaultAccount();
  if (!account) throw new Error('Run firebase login first.');
  const token = await auth.getAccessToken(account.tokens.refresh_token, ['https://www.googleapis.com/auth/cloud-platform']);
  return token.access_token;
}

try {
  const token = await accessToken();
  const url = `https://identitytoolkit.googleapis.com/admin/v2/projects/${project}/config`;
  async function request(target, body) {
    const response = await fetch(target, {
      method: body ? 'PATCH' : 'GET',
      signal: AbortSignal.timeout(30_000),
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    if (!response.ok) throw new Error(`Firebase configuration request failed (${response.status}). Check project access and the Identity Toolkit API.`);
    return response.json();
  }
  const config = await request(url);
  if (!Array.isArray(config.authorizedDomains)) throw new Error('Firebase did not return an authorized-domain list; refusing to update it.');
  const existing = config.authorizedDomains;
  const additions = hosts.filter(host => !existing.includes(host));
  console.log(`Project: ${project}`);
  console.log(`Authorized domains: ${existing.join(', ')}`);
  if (!additions.length) console.log('All requested hostnames are already authorized.');
  else if (!apply) console.log(`Missing: ${additions.join(', ')}. Run again with --apply to add them.`);
  else {
    const expected = [...existing, ...additions];
    await request(`${url}?updateMask=authorizedDomains`, { authorizedDomains: expected });
    const verified = await request(url);
    if (!expected.every(host => verified.authorizedDomains?.includes(host))) throw new Error('Domain update could not be verified.');
    console.log(`Added and verified: ${additions.join(', ')}. Existing domains preserved.`);
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
