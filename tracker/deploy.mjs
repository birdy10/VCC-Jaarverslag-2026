// Builds the tracker Worker (dash.html inlined) and deploys it to Cloudflare through the API: no wrangler needed.
//   node tracker/deploy.mjs           build to tracker/dist/worker.js and deploy
//   node tracker/deploy.mjs --build   only build
// Needs env CF_API_TOKEN (permissions: Account · Workers Scripts: Edit, Account · D1: Edit) and CF_ACCOUNT_ID.
// Creates the D1 database "vcc-stats" when missing, uploads the Worker "vcc-stats" with it bound as DB,
// turns on its workers.dev address and writes that address into src/v2.js (const TRACK).
// Owner IPs: env OWNER_IPS (comma separated, CIDR allowed) overrides the default in worker.js.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.join(DIR, '..');
const NAME = 'vcc-stats';

export async function build() {
  const [src, dash] = await Promise.all([fs.readFile(path.join(DIR, 'worker.js'), 'utf8'), fs.readFile(path.join(DIR, 'dash.html'), 'utf8')]);
  const out = src.replace("/*__DASH__*/''", () => JSON.stringify(dash));
  if (out === src) throw new Error('DASH placeholder not found in worker.js');
  await fs.mkdir(path.join(DIR, 'dist'), { recursive: true });
  await fs.writeFile(path.join(DIR, 'dist', 'worker.js'), out);
  return out;
}

async function deploy(code) {
  const { CF_API_TOKEN: token, CF_ACCOUNT_ID: acc, OWNER_IPS } = process.env;
  if (!token || !acc) throw new Error('Set CF_API_TOKEN and CF_ACCOUNT_ID');
  const api = async (p, opt = {}) => {
    const r = await fetch(`https://api.cloudflare.com/client/v4${p}`, { ...opt, headers: { authorization: `Bearer ${token}`, ...(opt.json ? { 'content-type': 'application/json' } : {}), ...opt.headers }, body: opt.json ? JSON.stringify(opt.json) : opt.body });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.success === false) throw new Error(`${opt.method || 'GET'} ${p}: ${r.status} ${JSON.stringify(j.errors || j)}`);
    return j.result;
  };
  let db = (await api(`/accounts/${acc}/d1/database?name=${NAME}`)).find(d => d.name === NAME);
  if (!db) { db = await api(`/accounts/${acc}/d1/database`, { method: 'POST', json: { name: NAME } }); console.log('Created D1 database', NAME); }
  const id = db.uuid || db.id;

  const bindings = [{ type: 'd1', name: 'DB', id }];
  if (OWNER_IPS) bindings.push({ type: 'plain_text', name: 'OWNER_IPS', text: OWNER_IPS });
  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify({ main_module: 'worker.js', compatibility_date: '2026-01-01', bindings })], { type: 'application/json' }));
  form.append('worker.js', new Blob([code], { type: 'application/javascript+module' }), 'worker.js');
  await api(`/accounts/${acc}/workers/scripts/${NAME}`, { method: 'PUT', body: form });
  console.log('Uploaded Worker', NAME);

  let sub = await api(`/accounts/${acc}/workers/subdomain`).catch(() => null);
  if (!sub || !sub.subdomain) sub = await api(`/accounts/${acc}/workers/subdomain`, { method: 'PUT', json: { subdomain: `vcc-${Math.random().toString(36).slice(2, 8)}` } });
  await api(`/accounts/${acc}/workers/scripts/${NAME}/subdomain`, { method: 'POST', json: { enabled: true, previews_enabled: false } });
  const base = `https://${NAME}.${sub.subdomain}.workers.dev`;

  const v2 = path.join(ROOT, 'src', 'v2.js'), s = await fs.readFile(v2, 'utf8');
  const s2 = s.replace(/^const TRACK = '[^']*';/m, `const TRACK = '${base}/t';`);
  if (s2 !== s) { await fs.writeFile(v2, s2); console.log('src/v2.js: TRACK set'); }
  console.log(`Collector: ${base}/t\nDashboard: ${base}/dash`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const code = await build();
  console.log(`Built tracker/dist/worker.js (${(code.length / 1024).toFixed(0)} KB)`);
  if (!process.argv.includes('--build')) await deploy(code);
}
